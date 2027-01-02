import { html, css, LitElement } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { consume } from '@lit/context';
import { composeContext, ComposeStore } from '../store/compose-store';
import { i18nContext, I18nStore } from '../store/i18n-store';
import { renderIcon } from '../utils/ui';
import { takeLoginNotice, type LoginNotice } from '../utils/login-notice';
import { invalidLoginName, trimLoginName } from '../utils/login-name';

import '../components/alps-auth-card';
import '../components/alps-banner';
import '../components/alps-input';
import '../components/alps-button';
import '../components/alps-loader';
import '../components/alps-icon-btn';
import { motionStyles } from '../utils/motion';
import { secondFactorPage } from '../utils/second-factor';
import { fieldStyles } from '../utils/field-styles';
import { checkboxStyles } from '../utils/checkbox-styles';

@customElement('login-page')
export class LoginPage extends LitElement {
  @consume({ context: i18nContext })
  i18nStore!: I18nStore;

  static styles = [motionStyles, checkboxStyles, fieldStyles, css`
    .form-group {
      margin-bottom: 16px;
      position: relative;
    }

    .input-wrapper {
      position: relative;
      display: flex;
      align-items: center;
      width: 100%;
    }

    /* Native, for the browser and the password managers that fill a form's
       own fields; drawn as alps-input's field is, from fieldStyles. */
    .native-input {
      width: 100%;
      height: 36px;
      padding: 0 12px;
    }

    .has-left-icon .native-input {
      padding-left: 36px;
    }

    /* The address and the password are written left to right in every
       language, but the icon follows the interface: in a right-to-left one it
       sits on the right, and the room for it moves there with it. Physical
       sides, because the input's own direction is not the interface's. */
    :host(:dir(rtl)) .has-left-icon .native-input {
      padding-left: 12px;
      padding-right: 36px;
    }

    :host(:dir(rtl)) .native-input:placeholder-shown {
      text-align: right;
    }

    .icon-left {
      position: absolute;
      inset-inline-start: 10px;
      display: flex;
      align-items: center;
      justify-content: center;
      width: 16px;
      height: 16px;
      color: var(--text-muted, #9ca3af);
      pointer-events: none;
    }

    .icon-left svg {
      width: 100%;
      height: 100%;
      fill: currentColor;
    }

    .checkbox-group {
      display: flex;
      align-items: center;
      margin-bottom: 20px;
    }

    /* The label wraps on a phone in most languages ("Stay signed in after
       closing the browser"), so the box sits on the FIRST line rather than
       centred on the block, and never shrinks to make room for the text. */
    .checkbox-group label {
      display: flex;
      align-items: flex-start;
      cursor: pointer;
      font-size: 14px;
      line-height: 20px;
      color: var(--text-secondary, #4b5563);
      user-select: none;
    }

    .checkbox-group input[type="checkbox"] {
      flex-shrink: 0;
      width: 16px;
      height: 16px;
      margin: 0;
      margin-top: 2px;
      margin-inline-end: 8px;
      cursor: pointer;
      accent-color: var(--accent-color, #2563eb);
    }

    alps-banner {
      margin-bottom: 24px;
    }

    .error-container {
      animation: shake 0.5s cubic-bezier(.36,.07,.19,.97) both;
    }

    /* Centred, as the card is. */
    .error-text,
    .notice-text {
      flex: 1;
      margin: 0;
      text-align: center;
    }

    @keyframes shake {
      10%, 90% { transform: translate3d(-1px, 0, 0); }
      20%, 80% { transform: translate3d(2px, 0, 0); }
      30%, 50%, 70% { transform: translate3d(-4px, 0, 0); }
      40%, 60% { transform: translate3d(4px, 0, 0); }
    }

    .submit-btn {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 100%;
      height: 36px;
      margin-top: 4px;
      gap: 8px;
      background-color: var(--accent-fill, #3b82f6);
      color: #ffffff;
      border: var(--btn-border-width, 1px) solid var(--accent-fill-border, transparent);
      border-radius: var(--btn-radius, 4px);
      corner-shape: var(--btn-corner-shape, round);
      box-shadow: var(--btn-shadow, none);
      font-family: inherit;
      font-size: var(--btn-font-size, 14px);
      font-weight: 500;
      cursor: pointer;
      transition: all 0.2s ease;
      box-sizing: border-box;
      outline: none;
    }

    .submit-btn alps-loader {
      --loader-size: 16px;
    }

    .submit-btn:focus-visible {
      outline: 2px solid var(--accent-color, #005A9E);
      outline-offset: 2px;
    }

    .submit-btn:hover:not(:disabled) {
      background-color: var(--accent-fill-hover, #2563eb);
    }

    .submit-btn:disabled {
      opacity: 0.5;
      cursor: not-allowed;
      box-shadow: none;
    }

    .submit-btn:active:not(:disabled) {
      transform: var(--btn-pressed, scale(0.98));
      box-shadow: none;
    }
  `];

  @state() private notice: LoginNotice | null = null;
  @state() private username = '';
  /** The name was refused for what it holds (see {@link refuseName}), and has
   * not been typed again since. */
  @state() private nameRefused = false;
  @state() private password = '';
  /**
   * "Stay signed in after closing the browser". Ticked, the session's cookies
   * carry an expiry; unticked, the browser drops them when it closes. Off
   * unless the user ticks it.
   *
   * The label names the browser because the bare "Keep me signed in" read as
   * a promise against Settings' auto-logout, which still signs out an idle
   * tab whatever this box says.
   */
  @state() private rememberMe = false;
  @state() private error = '';
  @state() private isSubmitting = false;
  @state() private retryAfter = 0; // Seconds until retry allowed
  @state() private isRateLimited = false;

  private retryCountdownInterval?: ReturnType<typeof setInterval>;

  @consume({ context: composeContext, subscribe: true })
  composeStore!: ComposeStore;

  private _handleI18nChange = () => {
    this.requestUpdate();
  };

  connectedCallback() {
    super.connectedCallback();
    this.notice = takeLoginNotice();
    this.updateComplete.then(() => {
      this.i18nStore?.addEventListener('change', this._handleI18nChange);
    });
    if (this.composeStore) {
      this.composeStore.clearAllComposers();
    }
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.i18nStore?.removeEventListener('change', this._handleI18nChange);
    if (this.retryCountdownInterval) {
      clearInterval(this.retryCountdownInterval);
    }
  }

  // The page otherwise settles with nothing focused, so the first keystrokes
  // belong to whatever else is listening — a keyboard-driven browser reads
  // them as its own commands instead of as an address.
  //
  // The input is slotted into alps-auth-card, which renders after this does:
  // until it has, there is no slot, the input has no box, and focus() is a
  // silent no-op. So wait for the card first.
  async firstUpdated() {
    const card = this.renderRoot.querySelector<LitElement>('alps-auth-card');
    await card?.updateComplete;
    this.renderRoot.querySelector<HTMLInputElement>('#username')?.focus();
  }

  private startRetryCountdown(seconds: number) {
    this.retryAfter = seconds;
    this.isRateLimited = true;

    // Clear any existing countdown
    if (this.retryCountdownInterval) {
      clearInterval(this.retryCountdownInterval);
    }

    // Update countdown every second
    this.retryCountdownInterval = setInterval(() => {
      this.retryAfter--;
      if (this.retryAfter <= 0) {
        this.isRateLimited = false;
        if (this.retryCountdownInterval) {
          clearInterval(this.retryCountdownInterval);
          this.retryCountdownInterval = undefined;
        }
      }
    }, 1000);
  }

  private formatRetryTime(seconds: number): string {
    const minutes = seconds >= 60;
    return new Intl.NumberFormat(this.i18nStore?.getIntlLanguage?.(), {
      style: 'unit', unit: minutes ? 'minute' : 'second', unitDisplay: 'long',
    }).format(minutes ? Math.ceil(seconds / 60) : seconds);
  }

  /** Says that the name holds whitespace, and marks its field. */
  private refuseName() {
    this.error = this.i18nStore?.t('login.addressHasSpaces');
    this.nameRefused = true;
  }

  private handleNameInput(e: Event) {
    this.username = (e.target as HTMLInputElement).value;
    this.nameRefused = false;
  }

  private async handleSubmit(e: Event) {
    e.preventDefault();
    if (this.isSubmitting) return;

    // Whitespace around the name is dropped, in the field too, so that what
    // is sent is what the user sees. Before the form is validated: a name of
    // nothing else is a missing one.
    this.username = trimLoginName(this.username);
    const nameField = this.shadowRoot?.querySelector<HTMLInputElement>('#username');
    if (nameField) nameField.value = this.username;

    // Validate native inputs
    const form = this.shadowRoot?.querySelector('form');
    if (form && !form.checkValidity()) {
      form.reportValidity();
      return;
    }

    // No account signs in with whitespace inside its name, and the server
    // refuses one. Said here, with nothing sent, so the user corrects it in
    // the field.
    if (invalidLoginName(this.username)) {
      this.refuseName();
      return;
    }

    this.error = '';
    this.isSubmitting = true;

    try {
      // Small artificial delay to show off the premium animation
      await new Promise(resolve => setTimeout(resolve, 600));

      const payload = {
        username: this.username,
        password: this.password,
        "remember-me": this.rememberMe ? "on" : ""
      };

      const response = await fetch('/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      // Guarded. A reverse proxy's HTML 502, a WAF's plain-text 429, or an
      // empty body all throw here, and the bare `await response.json()` sent
      // that straight to the catch below — which reports a NETWORK error for a
      // request that completed, and in the 429 case loses `retry_after` and the
      // rate-limit message with it.
      let data: any = {};
      try {
        data = (await response.json()) ?? {};
      } catch {
        data = {};
      }

      if (response.ok) {
        if (data.requires_2fa) {
          try {
            sessionStorage.setItem('pending_2fa_username', this.username);
          } catch {}
          window.location.hash = secondFactorPage(data);
          this.isSubmitting = false;
        } else {
          window.dispatchEvent(new CustomEvent('user-logged-in', {
            detail: { username: this.username }
          }));
          window.location.hash = '/mailbox/INBOX';
        }
      } else {
        // Check if this is a rate limiting error (HTTP 429)
        if (response.status === 429) {
          // The server's reason is English. The global limit refuses
          // everyone at once, so it is the service being busy, not too many
          // attempts from this user.
          this.error = data.code === 'server_busy'
            ? this.i18nStore?.t('login.serviceUnavailable')
            : this.i18nStore?.t('login.tooManyAttempts');
          // A 429 without a parsable `retry_after` is still a 429. Falling
          // through to the generic branch showed "login failed", which reads as
          // "wrong password" and invites the retry the server just refused.
          const retryAfter = Number(data.retry_after)
            || Number(response.headers.get('Retry-After'))
            || 60;
          this.startRetryCountdown(retryAfter);
        } else if (data.error === 'connection_limit') {
          // The password was right, but the account holds as many connections
          // as the mail server allows. "Check your credentials" sent the user
          // to retype one that works.
          this.error = this.i18nStore?.t('login.tooManyConnections');
          this.isRateLimited = false;
        } else if (data.code === 'invalid_login_name') {
          // The server draws the same line as the check above. Should it ever
          // refuse a name this page let through, that is still no wrong
          // password, and "check your credentials" would not say what to fix.
          this.refuseName();
          this.isRateLimited = false;
        } else if (response.status >= 500) {
          // The server could not answer, or a proxy before it could not
          // reach it. The password was never looked at: the server's own
          // English words, or for a proxy's HTML page "check your
          // credentials", sent the user to retype one that may well be
          // right. A wait the answer names holds Sign in as the throttle's
          // does.
          this.error = this.i18nStore?.t('login.serviceUnavailable');
          const retryAfter = Number(response.headers.get('Retry-After'));
          if (retryAfter > 0) {
            this.startRetryCountdown(retryAfter);
          } else {
            this.isRateLimited = false;
          }
        } else {
          // Not the server's "Failed to login": that is English whatever
          // language the page is in.
          this.error = this.i18nStore?.t('login.loginFailed');
          this.isRateLimited = false;
        }
        this.isSubmitting = false;
      }
    } catch (err) {
      this.error = this.i18nStore?.t('login.networkError');
      this.isSubmitting = false;
      this.isRateLimited = false;
    }
  }

  render() {
    return html`
      <alps-auth-card
        branded
        subtitle="${this.i18nStore?.t('login.subtitle')}">

        ${this.notice && !this.error ? html`
          <alps-banner boxed>
            <p class="notice-text">${this.i18nStore?.t(`login.${this.notice}`)}</p>
          </alps-banner>
        ` : ''}

        ${this.error ? html`
          <alps-banner boxed variant="error" class="error-container">
            <p class="error-text">
              ${this.error}
              ${this.isRateLimited && this.retryAfter > 0 ? html`
                <br><strong>${this.i18nStore?.t('login.pleaseWait')} ${this.formatRetryTime(this.retryAfter)}</strong>
              ` : ''}
            </p>
          </alps-banner>
        ` : ''}

        <!-- Native fields, not alps-input: a browser or a password manager
             fills and saves the fields that belong to a form, and the input
             inside an alps-input is in a shadow root of its own, outside this
             one. -->
        <form @submit=${this.handleSubmit}>
          <div class="form-group">
            <div class="input-wrapper has-left-icon">
              <span class="icon-left">${renderIcon('at')}</span>
              <input 
                type="text" 
                dir="ltr"
                id="username" 
                name="username"
                class="native-input field"
                placeholder="${this.i18nStore?.t('login.emailPlaceholder')}"
                .value=${this.username}
                @input=${this.handleNameInput}
                aria-invalid=${this.nameRefused ? 'true' : 'false'}
                required
                autocomplete="username"
              />
            </div>
          </div>
          <div class="form-group">
            <div class="input-wrapper has-left-icon">
              <span class="icon-left">${renderIcon('key')}</span>
              <input 
                type="password" 
                dir="ltr"
                id="password" 
                name="password"
                class="native-input field"
                placeholder="${this.i18nStore?.t('login.passwordPlaceholder')}"
                .value=${this.password}
                @input=${(e: Event) => this.password = (e.target as HTMLInputElement).value}
                required
                autocomplete="current-password"
              />
            </div>
          </div>
          <div class="checkbox-group">
            <label>
              <input 
                type="checkbox" 
                .checked=${this.rememberMe}
                @change=${(e: Event) => this.rememberMe = (e.target as HTMLInputElement).checked}
              />
              ${this.i18nStore?.t('login.keepMeSignedIn')}
            </label>
          </div>
          <button 
            type="submit" 
            class="submit-btn"
            ?disabled=${this.isSubmitting || this.isRateLimited}>
            ${this.isSubmitting ? html`<alps-loader></alps-loader>` : ''}
            <span>${this.isRateLimited ? `${this.i18nStore?.t('login.wait')} ${this.formatRetryTime(this.retryAfter)}` : this.i18nStore?.t('login.signIn')}</span>
          </button>
        </form>
      </alps-auth-card>
    `;
  }
}
