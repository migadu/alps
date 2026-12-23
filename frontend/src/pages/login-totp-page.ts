import { LitElement, html, css, nothing } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { consume } from '@lit/context';
import { i18nContext, I18nStore } from '../store/i18n-store';
import { isWebAuthnSupported } from '../utils/webauthn-utils';
import { KEY_PAGE, completeSignIn, forgetPendingSignIn, isOutage, post } from '../utils/second-factor';
import { motionStyles } from '../utils/motion';
import { fieldStyles } from '../utils/field-styles';

import '../components/alps-auth-card';
import '../components/alps-banner';
import '../components/alps-button';
import '../components/alps-code-cells';

/** What the code typed is: the authenticator app's, or a recovery code. */
type Mode = 'app' | 'recovery';

function isAppCode(code: string) {
  return /^\d{6}$/.test(code.replace(/\s/g, ''));
}

/** What each kind of code is told when it is missing or refused. */
const WORDS: Record<Mode, { required: string; wrong: string }> = {
  app: { required: 'webauthn.totp.code_required', wrong: 'webauthn.totp.wrong_code' },
  recovery: { required: 'webauthn.recovery.code_required', wrong: 'webauthn.recovery.wrong_code' },
};

/**
 * The page a sign-in waits on for a code: the six digits of the account's
 * authenticator app, or a recovery code in their place.
 *
 * The password page does not ask for the code. It leads here, or to the
 * security key's page, which leads here for an account that has an app and
 * no key, and offers it for one that has both.
 */
@customElement('login-totp-page')
export class LoginTotpPage extends LitElement {
  static styles = [motionStyles, fieldStyles, css`
    alps-auth-card {
      --auth-card-icon-color: var(--accent-color, #2563eb);
      --auth-card-icon-size: 64px;
    }

    /* As tall as the sign-in page's button, the page this one follows. */
    alps-button {
      height: 36px;
      margin-top: 8px;
    }
    alps-button.code-submit {
      margin-top: 16px;
    }

    .status {
      margin-bottom: 24px;
    }

    /* Centred, as the card is. */
    .status span {
      flex: 1;
      text-align: center;
    }

    .code-label {
      display: block;
      margin-bottom: 8px;
      font-size: 14px;
      font-weight: 500;
      color: var(--text-primary, #111827);
    }

    /* Drawn as the login form's fields are, from fieldStyles. A code is
       written left to right in every language. */
    .code-input {
      width: 100%;
      height: 36px;
      padding: 0 12px;
      font-family: var(--font-mono, ui-monospace, monospace);
    }

    /* The app's six digits have a box each: see alps-code-cells, which lays
       this input over its boxes. */
    alps-code-cells {
      margin-block: 4px;
    }

    .code-label.centred {
      text-align: center;
    }
  `];

  @consume({ context: i18nContext })
  private i18nStore!: I18nStore;

  @state()
  private mode: Mode = 'app';

  @state()
  private statusMessage = '';

  @state()
  private statusType: 'error' | 'info' | 'success' = 'info';

  @state()
  private code = '';

  @state()
  private codeBusy = false;

  @state()
  private isSuccess = false;

  /** What else the sign-in can be answered with, as the server says. Until
   * it has, only the app's code is offered, which is why the page is here. */
  @state()
  private appAvailable = true;

  @state()
  private keyAvailable = false;

  @state()
  private recoveryCodesAvailable = false;

  @state()
  private optionsLoaded = false;

  private optionsFailed = false;

  private _completeLogin: ReturnType<typeof setTimeout> | undefined;
  private _options: AbortController | null = null;

  private _handleI18nChange = () => {
    this.requestUpdate();
  };

  connectedCallback() {
    super.connectedCallback();
    this.updateComplete.then(() => {
      if (!this.isConnected) return;
      this.i18nStore?.addEventListener('change', this._handleI18nChange);
      this._focusCode();
    });
    this._learnOptions();
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    clearTimeout(this._completeLogin);
    this._options?.abort();
    this._options = null;
    this.i18nStore?.removeEventListener('change', this._handleI18nChange);
  }

  private _focusCode() {
    this.updateComplete.then(() => this.renderRoot.querySelector<HTMLInputElement>('#second-factor-code')?.focus());
  }

  private _backToLogin() {
    clearTimeout(this._completeLogin);
    window.location.hash = '#/login';
  }

  private _backToPassword() {
    forgetPendingSignIn();
    this._backToLogin();
  }

  /**
   * Asks the server what the sign-in can be answered with: whether the app's
   * code is taken, and whether there is a key or a recovery code beside it.
   * The answer also says when there is no sign-in waiting at all.
   *
   * An app whose code is not taken, as after the server's key changed, leaves
   * the other ways in: the key's own page when there is a key, a recovery
   * code when available.
   */
  private async _learnOptions() {
    const asking = new AbortController();
    this._options = asking;
    const begin = await post('/webauthn/verify/begin', { signal: asking.signal });
    if (!this.isConnected || this.isSuccess || this._options !== asking || asking.signal.aborted) return;
    if (begin === null || isOutage(begin)) {
      this.optionsFailed = true;
      return;
    }
    if (begin.status === 401) return this._backToPassword();
    if (!begin.ok) return this._backToLogin();

    this.keyAvailable = !!begin.body?.publicKey && isWebAuthnSupported();
    this.recoveryCodesAvailable = begin.body?.recoveryCodesAvailable !== false;
    this.optionsLoaded = true;
    this.optionsFailed = false;
    if (!this.appAvailable || begin.body?.totpAvailable !== true) this._appNotUsable();
  }

  /** The app's code is not taken here: on to what is. */
  private _appNotUsable() {
    this.appAvailable = false;
    if (!this.optionsLoaded) {
      if (this.optionsFailed) {
        this.optionsFailed = false;
        this._say('login.serviceUnavailable');
        void this._learnOptions();
      }
      return;
    }
    if (this.keyAvailable) return this._useKey();
    this.code = '';
    if (!this.recoveryCodesAvailable) return;
    this._switchTo('recovery');
    this._say('webauthn.totp.not_usable');
  }

  private _useKey() {
    clearTimeout(this._completeLogin);
    window.location.hash = KEY_PAGE;
  }

  private _switchTo(mode: Mode) {
    this.mode = mode;
    this.code = '';
    this.statusMessage = '';
    this._focusCode();
  }

  private _say(key: string, type: 'error' | 'info' | 'success' = 'error') {
    this.statusMessage = this.i18nStore?.t(key);
    this.statusType = type;
  }

  private _handleInput(e: Event) {
    this.code = (e.target as HTMLInputElement).value;
    // The app's code is complete at six digits, typed or filled in by the
    // browser: it is given without a further click.
    if (this.mode === 'app' && isAppCode(this.code)) {
      this._submitCode();
    }
  }

  /**
   * Gives the code typed. The server reads it as written, with spaces, and
   * takes it once. A refusal is said here, where another code can be typed:
   * a wrong or used code as one, a throttle and an outage in their own words.
   */
  private async _submitCode(e?: Event) {
    e?.preventDefault();
    if (this.codeBusy || this.isSuccess) return;
    const mode = this.mode;
    const words = WORDS[mode];
    const code = this.code.trim();
    if (!code) return this._say(words.required);
    if (mode === 'app' && !isAppCode(code)) return this._say('webauthn.totp.instruction');

    this.codeBusy = true;
    this._say('webauthn.verifying', 'info');
    try {
      const answer = await post(mode === 'app' ? '/webauthn/verify/totp' : '/webauthn/verify/recovery', {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code })
      });
      if (!this.isConnected || this.mode !== mode) return;
      if (answer === null) return this._say('login.networkError');
      if (answer.status === 401) return this._backToPassword();
      if (answer.status === 429) return this._say('webauthn.errors.rate_limited');
      const refusal = answer.body?.error;
      if (refusal === 'totp_unreadable' || refusal === 'totp_unavailable' || refusal === 'no_totp') return this._appNotUsable();
      if (refusal === 'recovery_unavailable') {
        this.recoveryCodesAvailable = false;
        if (this.appAvailable) return this._switchTo('app');
        return this._appNotUsable();
      }
      if (isOutage(answer)) return this._say('login.serviceUnavailable');
      if (answer.ok && answer.body?.success) {
        this._say('webauthn.success', 'success');
        this.isSuccess = true;
        this._completeLogin = completeSignIn(answer.body, () => this.isConnected);
        return;
      }
      this._say(refusal === 'code_required' ? words.required : words.wrong);
      // A code that was refused is no use typed again: the field is ready
      // for the next one, unless the user already edited it.
      if (this.code.trim() === code) this.code = '';
      this._focusCode();
    } finally {
      this.codeBusy = false;
    }
  }

  render() {
    const app = this.mode === 'app';
    const t = (key: string) => this.i18nStore?.t(key);
    const back = html`
      <alps-button variant="text" full-width @click=${this._backToLogin}>
        ← ${t('webauthn.back_to_login')}
      </alps-button>
    `;
    if (this.optionsLoaded && !this.appAvailable && !this.recoveryCodesAvailable && !this.keyAvailable) {
      return html`
        <alps-auth-card icon="password" title="${t('login.signIn')}">
          <alps-banner boxed class="status" variant="error" role="alert">
            <span>${t('webauthn.totp.no_method')}</span>
          </alps-banner>
          ${back}
        </alps-auth-card>
      `;
    }
    const statusRole = this.statusType === 'error' ? 'alert' : this.statusType === 'success' ? 'status' : nothing;
    const hasError = this.statusType === 'error' && !!this.statusMessage;
    // One input either way. For the app's code it is laid over six boxes,
    // which are a drawing of what it holds.
    const field = html`
      <input
        id="second-factor-code"
        name="code"
        class="code-input ${app ? '' : 'field'}"
        type="text"
        dir="ltr"
        inputmode=${app ? 'numeric' : 'text'}
        autocomplete=${app ? 'one-time-code' : 'off'}
        autocorrect="off"
        autocapitalize="none"
        spellcheck="false"
        enterkeyhint="done"
        aria-invalid=${hasError ? 'true' : nothing}
        aria-describedby=${hasError ? 'code-status' : nothing}
        .value=${this.code}
        ?readonly=${this.codeBusy}
        ?disabled=${this.isSuccess}
        @input=${this._handleInput}
      />
    `;
    return html`
      <alps-auth-card
        icon="password"
        title="${t(app ? 'webauthn.totp.title' : 'webauthn.recovery.title')}"
        subtitle="${t(app ? 'webauthn.totp.instruction' : 'webauthn.recovery.instruction')}"
      >
        ${this.statusMessage ? html`
          <alps-banner id="code-status" boxed class="status" variant=${this.statusType} role=${statusRole}>
            <span>${this.statusMessage}</span>
          </alps-banner>
        ` : ''}

        <!-- A native input, as the sign-in page's are: the browser offers a
             code it has received to a field of a form, and the input inside
             an alps-input is in a shadow root of its own, outside this one. -->
        <form @submit=${this._submitCode}>
          <label class="code-label ${app ? 'centred' : ''}" for="second-factor-code">${t(app ? 'webauthn.totp.code_label' : 'webauthn.recovery.code_label')}</label>
          ${app ? html`
            <alps-code-cells .value=${this.code} ?invalid=${hasError} ?disabled=${this.isSuccess}>${field}</alps-code-cells>
          ` : field}
          <alps-button
            type="submit"
            variant="primary"
            full-width
            class="code-submit"
            ?disabled=${this.codeBusy || this.isSuccess}
            ?spinning=${this.codeBusy}
          >
            ${t('login.signIn')}
          </alps-button>
        </form>

        ${!app && this.appAvailable ? html`
          <alps-button variant="text" full-width @click=${() => this._switchTo('app')} ?disabled=${this.codeBusy || this.isSuccess}>
            ${t('webauthn.totp.use_app')}
          </alps-button>
        ` : ''}
        ${this.keyAvailable ? html`
          <alps-button variant="text" full-width @click=${this._useKey} ?disabled=${this.codeBusy || this.isSuccess}>
            ${t('webauthn.totp.use_key')}
          </alps-button>
        ` : ''}
        ${app && this.recoveryCodesAvailable ? html`
          <alps-button variant="text" full-width @click=${() => this._switchTo('recovery')} ?disabled=${this.codeBusy || this.isSuccess}>
            ${t('webauthn.use_recovery_code')}
          </alps-button>
        ` : ''}

        ${back}
      </alps-auth-card>
    `;
  }
}
