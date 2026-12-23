import { LitElement, html, css, svg, nothing } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { live } from 'lit/directives/live.js';
import { consume } from '@lit/context';
import { i18nContext, I18nStore } from '../store/i18n-store';
import { registerCredential } from '../utils/webauthn-utils';
import { renderIcon } from '../utils/ui';
import { fetchWithTimeout } from '../utils/fetch-utils';

import './alps-setting-group';
import './alps-icon-btn';
import './alps-button';
import './ui-prompt';
import './ui-modal';
import './alps-loader';
import './alps-input';
import './alps-banner';
import './alps-code-cells';
import { checkboxStyles } from '../utils/checkbox-styles';
import { fieldStyles } from '../utils/field-styles';
import { motionStyles } from '../utils/motion';

interface CredentialDisplay {
    ID: string;
    Name: string;
    AddedAt: string;
}

interface WebAuthnSettingsData {
    credentialCount: number;
    credentials: CredentialDisplay[];
    isSecuritySettings: boolean;
    trustLinkedAccounts: boolean;
    recoveryCodesLeft?: number;
    recoveryCodesAvailable?: boolean;
    /** The authenticator app: whether the account has one, since when,
     * whether this installation takes one, and whether the one it has can
     * still be used. */
    totpEnabled?: boolean;
    totpAddedAt?: string;
    totpAvailable?: boolean;
    totpUnreadable?: boolean;
}

/** An authenticator app being added: what the app needs, before any of it is
 * saved. `qr` is the code's dark squares as one path, in a square of `size`. */
interface TotpSetup {
    secret: string;
    uri: string;
    qr: { size: number; path: string } | null;
}

/** The secret in groups of four, as apps show it and as it is typed. */
const grouped = (secret: string) => secret.replace(/(.{4})(?=.)/g, '$1 ');

@customElement('alps-webauthn-settings')
export class AlpsWebauthnSettings extends LitElement {
    @consume({ context: i18nContext })
    i18nStore!: I18nStore;

    @state() private data: WebAuthnSettingsData | null = null;
    @state() private error = '';
    @state() private loading = true;
    @state() private adding = false;
    @state() private showNamePrompt = false;
    @state() private pendingCredential: any = null;
    @state() private pendingDeleteId: string | null = null;
    @state() private showTrustPrompt = false;
    @state() private trustBusy = false;
    @state() private removeBusy = false;
    /**
     * The removal prompt's field errors. Assigned only when a refusal arrives,
     * never rebuilt on render: ui-prompt takes its errors again whenever this
     * object changes, and a fresh one would bring back an error the user had
     * already typed past.
     */
    @state() private removeErrors: Record<string, string> = {};
    /**
     * Recovery codes just made, which the server shows this once: with the
     * first key, or when new ones are asked for. Shown until the user is done
     * with them.
     */
    @state() private shownCodes: string[] | null = null;
    @state() private showCodesPrompt = false;
    @state() private codesBusy = false;
    /** The new-codes prompt's field errors, assigned as removeErrors is. */
    @state() private codesErrors: Record<string, string> = {};
    /** The authenticator app being added, while its dialog is open. */
    @state() private totpSetup: TotpSetup | null = null;
    @state() private totpStarting = false;
    @state() private totpCode = '';
    @state() private totpCodeError = '';
    @state() private totpBusy = false;
    @state() private showTotpRemove = false;
    @state() private totpRemoveBusy = false;
    /** The app's removal prompt's field errors, assigned as removeErrors is. */
    @state() private totpRemoveErrors: Record<string, string> = {};

    static styles = [motionStyles, checkboxStyles, fieldStyles, css`
        :host { display: block; }
        .setting-row {
            display: flex;
            justify-content: space-between;
            align-items: center;
            padding: 8px 16px;
            background: var(--bg-secondary);
            border-radius: var(--radius-lg, 8px);
            margin-bottom: 8px;
        }
        .icon-container {
            display: flex;
            align-items: center;
            color: var(--text-secondary);
        }
        .icon-container svg {
            width: 16px;
            height: 16px;
            fill: currentColor;
        }
        /* A row's name and icon at the start, its date and remove button at the end. */
        .row-main {
            display: flex;
            align-items: center;
            gap: 8px;
        }
        .row-end {
            display: flex;
            align-items: center;
            gap: 16px;
        }
        .row-meta {
            font-size: 13px;
            color: var(--text-muted);
        }
        .cred-list > alps-button { margin-top: 12px; }
        .new-codes { margin-top: 4px; }
        .check-label {
            display: flex;
            align-items: center;
            gap: 8px;
            cursor: pointer;
            font-size: 14px;
        }
        .codes {
            margin: 16px 0 0;
            padding: 0;
            list-style: none;
            display: grid;
            grid-template-columns: repeat(2, max-content);
            gap: 8px 32px;
            font-family: var(--font-mono, ui-monospace, monospace);
            font-size: 15px;
        }
        .totp-notice { margin-bottom: 8px; }
        .setup-intro { margin: 0 0 16px; }
        /* Dark on light whatever the theme: a camera reads it, not a person. */
        .qr {
            display: flex;
            justify-content: center;
            margin-bottom: 16px;
        }
        .qr svg {
            width: 184px;
            height: 184px;
            padding: 0;
            box-sizing: border-box;
            border-radius: var(--radius-lg, 8px);
            background: var(--qr-light, #fff);
            fill: var(--qr-dark, #000);
            forced-color-adjust: none;
        }
        .setup-key {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
            margin-bottom: 16px;
            padding: 8px 12px;
            background: var(--bg-secondary);
            border-radius: var(--radius-lg, 8px);
        }
        .setup-key code {
            display: block;
            font-family: var(--font-mono, ui-monospace, monospace);
            font-size: 14px;
            overflow-wrap: anywhere;
            user-select: all;
        }
        .field-label {
            display: block;
            margin-bottom: 8px;
            font-size: 14px;
            font-weight: 500;
        }
        /* The code's six boxes are centred, and what is said of the code
           with them. */
        .totp-setup-code .field-label,
        .totp-setup-code .field-error {
            text-align: center;
        }
        .totp-setup-code .field-error {
            margin-block-start: 8px;
        }
        .empty-state {
            color: var(--text-muted);
            font-style: italic;
            padding: 16px 0;
            text-align: start;
        }
    `];

    connectedCallback() {
        super.connectedCallback();
        this.fetchData();
    }

    async fetchData() {
        try {
            this.loading = true;
            const res = await fetch('/settings/2fa');
            if (!res.ok) throw new Error('Failed to fetch settings');
            this.data = await res.json();
        } catch (e: any) {
            // Said in the user's language. The error's own words, the
            // browser's or the line above's, are English, and for the console.
            console.error('Failed to read the security key settings', e);
            this.error = this.i18nStore?.t('webauthn.errors.load_failed') ?? 'webauthn.errors.load_failed';
        } finally {
            this.loading = false;
        }
    }



    /**
     * The box shows what the server holds, never what was clicked: it is put
     * back at once, and changes only once the server has agreed and the
     * settings are read again. Turning trust on waives this account's second
     * factor for its linked accounts, so it takes the password, asked for
     * first; turning it off takes nothing.
     */
    async handleTrustToggle(e: Event) {
        const target = e.target as HTMLInputElement;
        const wanted = target.checked;
        target.checked = !!this.data?.trustLinkedAccounts;
        if (this.trustBusy) return;
        if (wanted) {
            this.showTrustPrompt = true;
            return;
        }
        await this.sendTrust({ trust: false });
    }

    private async _handleTrustPromptSubmit(e: CustomEvent) {
        const password = typeof e.detail?.password === 'string' ? e.detail.password : '';
        this.showTrustPrompt = false;
        if (!password) {
            this.showTrustError('webauthn.errors.password_required');
            return;
        }
        await this.sendTrust({ trust: true, current_password: password });
    }

    private async sendTrust(body: { trust: boolean; current_password?: string }) {
        this.trustBusy = true;
        this.error = '';
        try {
            const res = await fetchWithTimeout('/settings/2fa/trust-linked-accounts', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body)
            });
            // An ended session is handled by fetchWithTimeout, which sends the
            // user to the login screen with a notice saying why.
            if (res.status === 401) return;
            if (!res.ok) {
                const code = await res.json().then((b) => b?.error, () => undefined);
                this.showTrustError(this.trustRefusal(res.status, code));
            }
        } catch {
            this.showTrustError('webauthn.errors.trust_failed');
        } finally {
            this.trustBusy = false;
        }
        await this.fetchData();
    }

    /** The message for a refused change of trust, by the server's stable code. */
    private trustRefusal(status: number, code: unknown): string {
        if (status === 503) return 'webauthn.errors.load_failed';
        switch (code) {
            case 'keys_unavailable': return 'webauthn.errors.load_failed';
            case 'wrong_password': return 'webauthn.errors.wrong_password';
            case 'password_required': return 'webauthn.errors.password_required';
            case 'two_factor_required': return 'webauthn.errors.two_factor_required';
            case 'no_security_key': return 'webauthn.errors.no_security_key';
        }
        if (status === 429) return 'webauthn.errors.rate_limited';
        return 'webauthn.errors.trust_failed';
    }

    private showTrustError(key: string) {
        this.error = this.i18nStore?.t(key) ?? key;
    }

    async addCredential() {
        this.adding = true;
        this.error = '';
        try {
            const res = await fetch('/settings/2fa/begin', { method: 'POST' });
            if (res.status === 503) {
                this.error = this.i18nStore?.t('webauthn.errors.load_failed') ?? 'webauthn.errors.load_failed';
                this.adding = false;
                return;
            }
            if (!res.ok) throw new Error(await res.text());
            const options = await res.json();

            const credential = await registerCredential(options);

            // Show prompt to name the key before finishing
            this.pendingCredential = credential;
            this.showNamePrompt = true;
            this.adding = false;
        } catch (e: any) {
            if (e.name === 'NotAllowedError' || (e.message && e.message.includes('not allowed'))) {
                // User cancelled or key is already registered. Swallow the error.
                this.error = '';
            } else {
                this.error = this.i18nStore?.t('webauthn.errors.register_failed') || 'There was an error registering your security key. Please try again.';
            }
            this.adding = false;
        }
    }

    private async _handlePromptSubmit(e: CustomEvent) {
        const keyName = e.detail.keyName || 'Security Key';
        this.showNamePrompt = false;

        const payload = {
            ...this.pendingCredential,
            name: keyName
        };

        this.adding = true;
        this.error = '';

        try {
            const finishRes = await fetch('/settings/2fa/finish', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            if (finishRes.status === 503) {
                this.error = this.i18nStore?.t('webauthn.errors.load_failed') ?? 'webauthn.errors.load_failed';
                return;
            }
            if (!finishRes.ok) throw new Error(await finishRes.text());
            // The first key comes with the recovery codes, in this answer alone.
            const finished = await finishRes.json().catch(() => ({}));
            if (Array.isArray(finished?.recovery_codes) && finished.recovery_codes.length) this.shownCodes = finished.recovery_codes;

            this.fetchData();
        } catch (err: any) {
            this.error = this.i18nStore?.t('webauthn.errors.register_failed') || 'There was an error registering your security key. Please try again.';
        } finally {
            this.adding = false;
            this.pendingCredential = null;
        }
    }

    private _handlePromptCancel() {
        this.showNamePrompt = false;
        this.pendingCredential = null;
    }

    removeCredential(id: string) {
        this.error = '';
        this.removeErrors = {};
        this.pendingDeleteId = id;
    }

    private t(key: string): string {
        return this.i18nStore?.t(key) ?? key;
    }

    /** The account has a second factor, a key or an authenticator app: what
     * the recovery codes and the trust in linked accounts stand beside. */
    private get hasFactor(): boolean {
        return (this.data?.credentialCount ?? 0) > 0 || !!this.data?.totpEnabled;
    }

    /**
     * Removing a key takes the account's password, which the server checks: a
     * browser left signed in must not be enough to strip the second factor.
     * A refusal stays in the prompt, under the field, so the password can be
     * typed again; only success closes it.
     */
    async executeRemoveCredential(e: CustomEvent) {
        const id = this.pendingDeleteId;
        if (!id || this.removeBusy) return;
        const password = typeof e.detail?.password === 'string' ? e.detail.password : '';
        // The prompt's own check catches this first. Kept so that an empty
        // password is never sent, whatever route the submit took.
        if (!password) {
            this.removeErrors = { password: this.t('webauthn.errors.password_required') };
            return;
        }
        this.removeBusy = true;
        try {
            const res = await fetchWithTimeout(`/settings/2fa/credential/${encodeURIComponent(id)}/delete`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ current_password: password }),
            });
            // A key already gone, removed from another tab, is what was asked.
            if (res.ok || res.status === 404) {
                this.pendingDeleteId = null;
                this.fetchData();
                return;
            }
            // An ended session is handled by fetchWithTimeout, which sends the
            // user to the login screen with a notice saying why.
            if (res.status === 401) {
                this.pendingDeleteId = null;
                return;
            }
            const code = await res.json().then((body) => body?.error, () => undefined);
            this.removeErrors = { password: this.removeRefusal(res.status, code) };
        } catch {
            // The server was not reached, so nothing was decided.
            this.removeErrors = { password: this.t('webauthn.errors.remove_unavailable') };
        } finally {
            this.removeBusy = false;
        }
    }

    /** The words for a refused removal, by the server's stable code. */
    private removeRefusal(status: number, code: unknown): string {
        if (code === 'wrong_password') return this.t('webauthn.errors.wrong_password');
        if (code === 'password_required') return this.t('webauthn.errors.password_required');
        // A session that has not given the second factor: no password helps,
        // so it is not told to type one again.
        if (code === 'two_factor_required') return this.t('webauthn.errors.two_factor_required');
        if (status === 429) return this.t('webauthn.errors.rate_limited');
        // Not "wrong password": the password may well be right, and saying
        // otherwise sends the user to retype one that works.
        if (status >= 500) return this.t('webauthn.errors.remove_unavailable');
        return this.t('webauthn.errors.remove_failed');
    }

    /** The words for a refused change to the authenticator app, by the
     * server's stable code. `fallback` names what was being done. */
    private totpRefusal(status: number, code: unknown, fallback: string): string {
        switch (code) {
            case 'wrong_password': return this.t('webauthn.errors.wrong_password');
            case 'password_required': return this.t('webauthn.errors.password_required');
            case 'two_factor_required': return this.t('webauthn.errors.two_factor_required');
            case 'totp_exists': return this.t('webauthn.totp.exists');
            case 'totp_unavailable': return this.t('webauthn.totp.unavailable');
            case 'no_setup': return this.t('webauthn.totp.setup_expired');
            case 'wrong_code': return this.t('webauthn.totp.wrong_code');
            case 'code_required': return this.t('webauthn.totp.code_required');
        }
        if (status === 429) return this.t('webauthn.errors.rate_limited');
        return this.t(fallback);
    }

    /**
     * Begins an authenticator app: the server makes the secret and keeps it
     * with the session, and the dialog shows it, as a QR code and as written.
     * Nothing is saved until the app's code is given (see saveTotp).
     *
     * The QR code is drawn here from the address the server gave. Its
     * library is fetched when the dialog is first opened, and a dialog
     * without it still shows the key to type.
     */
    private async startTotp() {
        if (this.totpStarting) return;
        this.totpStarting = true;
        this.error = '';
        try {
            const res = await fetchWithTimeout('/settings/2fa/totp/begin', { method: 'POST' });
            if (!this.isConnected || res.status === 401) return;
            const body = await res.json().catch(() => null);
            if (!this.isConnected) return;
            if (!res.ok || typeof body?.secret !== 'string' || typeof body?.uri !== 'string') {
                this.error = this.totpRefusal(res.status, body?.error, 'webauthn.totp.add_failed');
                if (body?.error === 'totp_exists') this.fetchData();
                return;
            }
            let qr: TotpSetup['qr'] = null;
            try {
                const { encode } = await import('uqr');
                const { size, data } = encode(body.uri, { ecc: 'M', border: 4 });
                let path = '';
                data.forEach((row, y) => row.forEach((dark, x) => {
                    if (dark) path += `M${x} ${y}h1v1h-1z`;
                }));
                qr = { size, path };
            } catch (e) {
                console.error('The QR code could not be drawn', e);
            }
            if (!this.isConnected) return;
            this.totpCode = '';
            this.totpCodeError = '';
            this.totpSetup = { secret: body.secret, uri: body.uri, qr };
        } catch {
            this.error = this.t('webauthn.totp.add_failed');
        } finally {
            this.totpStarting = false;
        }
    }

    private cancelTotp() {
        if (this.totpBusy) return;
        this.totpSetup = null;
        this.totpCode = '';
        this.totpCodeError = '';
    }

    private _focusTotpCode() {
        void this.updateComplete.then(() => {
            if (!this.isConnected) return;
            this.renderRoot.querySelector<HTMLInputElement>('input.totp-code')?.focus();
        });
    }

    /**
     * Saves the authenticator app, with the code it shows: the server adds
     * the app only once that code is right. A wrong code stays in the dialog,
     * under the field. A first second factor comes with the recovery codes,
     * in this answer alone.
     */
    private async saveTotp() {
        if (!this.totpSetup || this.totpBusy) return;
        const code = this.totpCode.trim();
        if (!code) {
            this.totpCodeError = this.t('webauthn.totp.code_required');
            this._focusTotpCode();
            return;
        }
        if (!/^\d{6}$/.test(code.replace(/\s/g, ''))) {
            this.totpCodeError = this.t('webauthn.totp.instruction');
            this._focusTotpCode();
            return;
        }
        this.totpBusy = true;
        this.totpCodeError = '';
        try {
            const res = await fetchWithTimeout('/settings/2fa/totp/finish', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ code }),
            });
            if (!this.isConnected) return;
            if (res.status === 401) {
                this.totpSetup = null;
                return;
            }
            const body = await res.json().catch(() => null);
            if (!this.isConnected) return;
            if (res.ok && body?.success) {
                this.totpSetup = null;
                this.totpCode = '';
                if (Array.isArray(body.recovery_codes) && body.recovery_codes.length) this.shownCodes = body.recovery_codes;
                this.fetchData();
                return;
            }
            const refusal = this.totpRefusal(res.status, body?.error, 'webauthn.totp.add_failed');
            if (body?.error === 'wrong_code' || body?.error === 'code_required') {
                this.totpCodeError = refusal;
                if (body?.error === 'wrong_code') this.totpCode = '';
                this._focusTotpCode();
                return;
            }
            // Nothing a new code would mend: the dialog closes on what is said.
            this.totpSetup = null;
            this.error = refusal;
            if (body?.error === 'totp_exists') this.fetchData();
        } catch {
            if (!this.isConnected) return;
            this.totpCodeError = this.t('webauthn.totp.add_failed');
        } finally {
            this.totpBusy = false;
        }
    }

    private async copyTotpKey() {
        try {
            await navigator.clipboard.writeText(this.totpSetup?.secret ?? '');
            window.dispatchEvent(new CustomEvent('show-toast', { detail: { message: this.t('originalMessage.copied'), duration: 3000 } }));
        } catch {
            window.dispatchEvent(new CustomEvent('show-toast', { detail: { message: this.t('originalMessage.copyFailed'), type: 'error', duration: 3000 } }));
        }
    }

    private askToRemoveTotp() {
        this.error = '';
        this.totpRemoveErrors = {};
        this.showTotpRemove = true;
    }

    /**
     * Removing the app takes the account's password, as removing a key does.
     * A refusal stays in the prompt, under the field; only success closes it.
     */
    private async removeTotp(e: CustomEvent) {
        if (this.totpRemoveBusy) return;
        const password = typeof e.detail?.password === 'string' ? e.detail.password : '';
        if (!password) {
            this.totpRemoveErrors = { password: this.t('webauthn.errors.password_required') };
            return;
        }
        this.totpRemoveBusy = true;
        try {
            const res = await fetchWithTimeout('/settings/2fa/totp/delete', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ current_password: password }),
            });
            // An app already gone, removed from another tab, is what was asked.
            if (res.ok || res.status === 404) {
                this.showTotpRemove = false;
                this.fetchData();
                return;
            }
            if (res.status === 401) {
                this.showTotpRemove = false;
                return;
            }
            const code = await res.json().then((body) => body?.error, () => undefined);
            this.totpRemoveErrors = { password: this.totpRefusal(res.status, code, 'webauthn.totp.remove_failed') };
        } catch {
            this.totpRemoveErrors = { password: this.t('webauthn.totp.remove_failed') };
        } finally {
            this.totpRemoveBusy = false;
        }
    }

    /**
     * The dialog that adds the app. Save and Cancel are its only ways out
     * while a code is being checked; Cancel saves nothing.
     */
    private renderTotpSetup() {
        const setup = this.totpSetup!;
        return html`
            <ui-modal
                heading=${this.t('webauthn.totp.add')}
                .dismissible=${!this.totpBusy}
                @cancel=${this.cancelTotp}>
                <p class="setup-intro">${this.t('webauthn.totp.setup_intro')}</p>
                ${setup.qr ? html`
                    <div class="qr" role="img" aria-label=${this.t('webauthn.totp.qr_label')}>
                        <svg viewBox="0 0 ${setup.qr.size} ${setup.qr.size}" shape-rendering="crispEdges" aria-hidden="true">
                            ${svg`<path d=${setup.qr.path}></path>`}
                        </svg>
                    </div>
                ` : ''}
                <div class="setup-key">
                    <div>
                        <div class="row-meta">${this.t('webauthn.totp.setup_key_label')}</div>
                        <code dir="ltr">${grouped(setup.secret)}</code>
                    </div>
                    <alps-icon-btn icon="copy" @click=${this.copyTotpKey} title=${this.t('originalMessage.copyClipboard')}></alps-icon-btn>
                </div>
                <!-- A form, so that Enter in the field saves: alps-code-cells
                     submits the form its input is in, and leaves an input
                     method its own Enter. The field is one input, laid over
                     six boxes. -->
                <form id="totp-setup-form" class="totp-setup-code" @submit=${(e: Event) => { e.preventDefault(); this.saveTotp(); }}>
                    <label class="field-label" for="totp-code">${this.t('webauthn.totp.code_label')}</label>
                    <alps-code-cells .value=${this.totpCode} ?invalid=${!!this.totpCodeError} ?disabled=${this.totpBusy}>
                        <input
                            id="totp-code"
                            class="totp-code"
                            name="code"
                            type="text"
                            dir="ltr"
                            inputmode="numeric"
                            enterkeyhint="done"
                            autocomplete="one-time-code"
                            autocorrect="off"
                            autocapitalize="none"
                            spellcheck="false"
                            autofocus
                            aria-invalid=${this.totpCodeError ? 'true' : nothing}
                            aria-describedby=${this.totpCodeError ? 'totp-code-error' : nothing}
                            ?disabled=${this.totpBusy}
                            .value=${live(this.totpCode)}
                            @input=${(e: Event) => {
                                const input = e.target as HTMLInputElement;
                                // Keep at most six non-whitespace characters so an
                                // extra digit never hides behind the six boxes.
                                let count = 0;
                                let next = '';
                                for (const ch of input.value) {
                                    if (!/\s/.test(ch)) {
                                        if (count >= 6) break;
                                        count++;
                                    }
                                    next += ch;
                                }
                                if (next !== input.value) input.value = next;
                                this.totpCode = next;
                                this.totpCodeError = '';
                            }}
                        />
                    </alps-code-cells>
                    ${this.totpCodeError ? html`<p id="totp-code-error" class="field-error" role="alert">${this.totpCodeError}</p>` : nothing}
                </form>
                <div slot="actions">
                    <alps-button variant="text" ?disabled=${this.totpBusy} @click=${this.cancelTotp}>${this.t('general.cancel')}</alps-button>
                    <alps-button variant="normal" type="submit" form="totp-setup-form" ?disabled=${this.totpBusy} ?spinning=${this.totpBusy}>${this.t('general.save')}</alps-button>
                </div>
            </ui-modal>
        `;
    }

    /** The authenticator app's group: the app the account has, or the way to
     * add one, or a word on why there is none to add. */
    private renderTotp() {
        const data = this.data;
        return html`
            <alps-setting-group label=${this.t('webauthn.totp.settings_title')} description=${this.t('webauthn.totp.settings_desc')}>
                ${data?.totpEnabled ? html`
                    ${data.totpAvailable === false || data.totpUnreadable ? html`
                        <alps-banner boxed class="totp-notice" variant="warning">
                            ${this.t(data.totpAvailable === false ? 'webauthn.totp.cannot_replace' : 'webauthn.totp.needs_readding')}
                        </alps-banner>
                    ` : ''}
                    <div class="setting-row totp-row">
                        <div class="row-main">
                            <div class="icon-container">${renderIcon('password')}</div>
                            <strong>${this.t('webauthn.totp.settings_title')}</strong>
                        </div>
                        <div class="row-end">
                            ${data.totpAddedAt ? html`<div class="row-meta">${this.t('webauthn.settings.added')} ${new Date(data.totpAddedAt).toLocaleString()}</div>` : ''}
                            <alps-icon-btn icon="trash" @click=${this.askToRemoveTotp} title=${this.t('webauthn.settings.remove_btn')}></alps-icon-btn>
                        </div>
                    </div>
                ` : data?.totpAvailable === false ? html`<p>${this.t('webauthn.totp.unavailable')}</p>` : html`
                    <div class="empty-state">${this.t('webauthn.totp.none')}</div>
                    <alps-button class="add-totp" variant="normal" @click=${this.startTotp} ?disabled=${this.totpStarting} ?spinning=${this.totpStarting}>
                        ${this.t('webauthn.totp.add')}
                    </alps-button>
                `}
            </alps-setting-group>
        `;
    }

    private askForNewCodes() {
        this.error = '';
        this.codesErrors = {};
        this.showCodesPrompt = true;
    }

    /**
     * New codes replace the old ones, so they take the account's password, as
     * removing a key does. A refusal stays in the prompt; success shows them.
     */
    private async createCodes(e: CustomEvent) {
        if (this.codesBusy) return;
        const password = typeof e.detail?.password === 'string' ? e.detail.password : '';
        if (!password) {
            this.codesErrors = { password: this.t('webauthn.errors.password_required') };
            return;
        }
        this.codesBusy = true;
        try {
            const res = await fetchWithTimeout('/settings/2fa/recovery-codes', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ current_password: password }),
            });
            // An ended session is handled by fetchWithTimeout, which sends the
            // user to the login screen with a notice saying why.
            if (res.status === 401) {
                this.showCodesPrompt = false;
                return;
            }
            const body = await res.json().catch(() => ({}));
            if (res.ok && Array.isArray(body?.recovery_codes)) {
                this.showCodesPrompt = false;
                this.shownCodes = body.recovery_codes;
                this.fetchData();
                return;
            }
            this.codesErrors = { password: this.codesRefusal(res.status, body?.error) };
        } catch {
            this.codesErrors = { password: this.t('webauthn.recovery.create_failed') };
        } finally {
            this.codesBusy = false;
        }
    }

    /** The words for refused new codes, by the server's stable code. */
    private codesRefusal(status: number, code: unknown): string {
        switch (code) {
            case 'wrong_password': return this.t('webauthn.errors.wrong_password');
            case 'password_required': return this.t('webauthn.errors.password_required');
            case 'two_factor_required': return this.t('webauthn.errors.two_factor_required');
            case 'no_security_key': return this.t('webauthn.errors.no_security_key');
        }
        if (code === 'recovery_unavailable') return this.t('webauthn.recovery.unavailable');
        if (status === 429) return this.t('webauthn.errors.rate_limited');
        return this.t('webauthn.recovery.create_failed');
    }

    private async copyCodes() {
        try {
            await navigator.clipboard.writeText((this.shownCodes ?? []).join('\n'));
            window.dispatchEvent(new CustomEvent('show-toast', { detail: { message: this.t('originalMessage.copied'), duration: 3000 } }));
        } catch {
            window.dispatchEvent(new CustomEvent('show-toast', { detail: { message: this.t('originalMessage.copyFailed'), type: 'error', duration: 3000 } }));
        }
    }

    private downloadCodes() {
        const blob = new Blob([(this.shownCodes ?? []).join('\n') + '\n'], { type: 'text/plain' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = 'recovery-codes.txt';
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 0);
    }

    /**
     * The codes, shown once. Only Done closes the dialog, not Escape or a
     * click beside it, which would lose them by accident.
     */
    private renderCodes() {
        return html`
            <ui-modal heading=${this.t('webauthn.recovery.codes_title')} .bodyDescribes=${true}>
                <div>${this.t('webauthn.recovery.codes_intro')}</div>
                <ol class="codes" dir="ltr">
                    ${this.shownCodes!.map((code) => html`<li>${code}</li>`)}
                </ol>
                <div slot="actions">
                    <alps-button variant="text" @click=${this.copyCodes}>${this.t('originalMessage.copyClipboard')}</alps-button>
                    <alps-button variant="text" @click=${this.downloadCodes}>${this.t('attachment.download')}</alps-button>
                    <alps-button variant="normal" @click=${() => this.shownCodes = null}>${this.t('webauthn.recovery.done')}</alps-button>
                </div>
            </ui-modal>
        `;
    }

    render() {
        // Keep the one-time codes visible throughout the settings refresh.
        if (this.loading && !this.shownCodes) return html`<alps-loader full-height .text=${this.i18nStore?.t('settings.loading') ?? ''}></alps-loader>`;

        return html`
            ${this.showNamePrompt ? html`
                <!-- Said here, where the key is kept or dropped: Cancel
                     saves nothing. -->
                <ui-prompt
                    heading=${this.i18nStore?.t('webauthn.name_key_title')}
                    .message=${this.i18nStore?.t('webauthn.name_key_notice') ?? ''}
                    confirmText=${this.i18nStore?.t('general.save')}
                    cancelText=${this.i18nStore?.t('general.cancel')}
                    .fields=${[
                    {
                        id: 'keyName',
                        label: this.i18nStore?.t('webauthn.name_key_label'),
                        placeholder: this.i18nStore?.t('webauthn.key_name_placeholder'),
                        autofocus: true
                    }
                ]}
                    @submit=${this._handlePromptSubmit}
                    @cancel=${this._handlePromptCancel}
                ></ui-prompt>
            ` : ''}

            ${this.showTrustPrompt ? html`
                <ui-prompt
                    heading=${this.i18nStore?.t('webauthn.trust_linked_checkbox')}
                    confirmText=${this.i18nStore?.t('general.save')}
                    cancelText=${this.i18nStore?.t('general.cancel')}
                    .fields=${[
                    {
                        id: 'password',
                        type: 'password',
                        label: this.i18nStore?.t('webauthn.trust_password_label'),
                        autofocus: true
                    }
                ]}
                    @submit=${this._handleTrustPromptSubmit}
                    @cancel=${() => this.showTrustPrompt = false}
                ></ui-prompt>
            ` : ''}

            ${this.error && !this.shownCodes ? html`
                <ui-modal 
                    heading="${this.i18nStore?.t('general.error') || 'Error'}" 
                    .isDanger=${true} 
                    .dismissible=${true}
                    @cancel=${() => this.error = ''}>
                    <div>${this.error}</div>
                    <div slot="actions">
                        <!-- Close: an error has nothing to cancel. -->
                        <alps-button variant="normal" @click=${() => this.error = ''}>
                            ${this.i18nStore?.t('attachment.close') || 'Close'}
                        </alps-button>
                    </div>
                </ui-modal>
            ` : ''}

            ${this.pendingDeleteId ? html`
                <ui-prompt
                    heading="${this.t('webauthn.confirm_remove')}"
                    confirmText="${this.t('webauthn.settings.remove_btn')}"
                    cancelText="${this.t('general.cancel')}"
                    .isDanger=${true}
                    .busy=${this.removeBusy}
                    .errors=${this.removeErrors}
                    .fields=${[
                    {
                        id: 'password',
                        type: 'password',
                        label: this.t('webauthn.remove_password_label'),
                        autocomplete: 'current-password',
                        autofocus: true,
                        validate: (value: string) => (value ? null : this.t('webauthn.errors.password_required')),
                    }
                ]}
                    @submit=${this.executeRemoveCredential}
                    @cancel=${() => { if (!this.removeBusy) this.pendingDeleteId = null; }}
                ></ui-prompt>
            ` : ''}

            ${this.shownCodes ? this.renderCodes() : ''}

            ${this.totpSetup ? this.renderTotpSetup() : ''}

            ${this.showTotpRemove ? html`
                <ui-prompt
                    heading="${this.t('webauthn.totp.confirm_remove')}"
                    confirmText="${this.t('webauthn.settings.remove_btn')}"
                    cancelText="${this.t('general.cancel')}"
                    .isDanger=${true}
                    .busy=${this.totpRemoveBusy}
                    .errors=${this.totpRemoveErrors}
                    .fields=${[
                    {
                        id: 'password',
                        type: 'password',
                        label: this.t('webauthn.totp.remove_password_label'),
                        autocomplete: 'current-password',
                        autofocus: true,
                        validate: (value: string) => (value ? null : this.t('webauthn.errors.password_required')),
                    }
                ]}
                    @submit=${this.removeTotp}
                    @cancel=${() => { if (!this.totpRemoveBusy) this.showTotpRemove = false; }}
                ></ui-prompt>
            ` : ''}

            ${this.showCodesPrompt ? html`
                <ui-prompt
                    heading="${this.t('webauthn.recovery.create')}"
                    .message=${this.t('webauthn.recovery.create_notice')}
                    confirmText="${this.t('webauthn.recovery.create')}"
                    cancelText="${this.t('general.cancel')}"
                    .busy=${this.codesBusy}
                    .errors=${this.codesErrors}
                    .fields=${[
                    {
                        id: 'password',
                        type: 'password',
                        label: this.t('webauthn.recovery.password_label'),
                        autocomplete: 'current-password',
                        autofocus: true,
                        validate: (value: string) => (value ? null : this.t('webauthn.errors.password_required')),
                    }
                ]}
                    @submit=${this.createCodes}
                    @cancel=${() => { if (!this.codesBusy) this.showCodesPrompt = false; }}
                ></ui-prompt>
            ` : ''}

            <alps-setting-group 
                label="${this.i18nStore?.t('webauthn.settings.keys_title')}" 
                description="${this.i18nStore?.t('webauthn.settings.group_desc')}">

                <div class="cred-list">
                    ${this.data?.credentialCount && this.data.credentialCount > 0 ? html`
                        ${this.data?.credentials.map(c => html`
                            <div class="setting-row">
                                <div class="row-main">
                                    <div class="icon-container">${renderIcon('fingerprint')}</div>
                                    <strong>${c.Name || this.i18nStore?.t('webauthn.settings.unnamed_key')}</strong>
                                </div>
                                <div class="row-end">
                                    <div class="row-meta">${this.i18nStore?.t('webauthn.settings.added')} ${new Date(c.AddedAt).toLocaleString()}</div>
                                    <alps-icon-btn icon="trash" @click=${() => this.removeCredential(c.ID)} title=${this.i18nStore?.t('webauthn.settings.remove_btn') || 'Remove'}></alps-icon-btn>
                                </div>
                            </div>
                        `)}
                    ` : html`<div class="empty-state">${this.i18nStore?.t('webauthn.settings.noKeys')}</div>`}
                    <alps-button variant="normal" @click=${this.addCredential} ?disabled=${this.adding} ?spinning=${this.adding}>
                        ${this.i18nStore?.t('webauthn.add_key')}
                    </alps-button>
                </div>
            </alps-setting-group>

            ${this.renderTotp()}

            ${this.hasFactor ? html`
                <alps-setting-group label="${this.t('webauthn.recovery.title')}" description="${this.t('webauthn.recovery.desc')}">
                    ${this.data?.recoveryCodesAvailable === false ? html`<p>${this.t('webauthn.recovery.unavailable')}</p>` : html`
                    <div class="setting-row">
                        <div class="row-main">
                            <div class="icon-container">${renderIcon('key')}</div>
                            <span>${(this.data?.recoveryCodesLeft ?? 0) > 0
                                ? this.i18nStore?.t('webauthn.recovery.left', { count: this.data!.recoveryCodesLeft })
                                : this.t('webauthn.recovery.none')}</span>
                        </div>
                    </div>
                    <alps-button class="new-codes" variant="normal" @click=${this.askForNewCodes}>
                        ${this.t('webauthn.recovery.create')}
                    </alps-button>
                    `}
                </alps-setting-group>
            ` : ''}

            ${this.hasFactor ? html`
                <alps-setting-group label="${this.i18nStore?.t('webauthn.trust_linked')}" description="${this.i18nStore?.t('webauthn.trust_linked_desc')}">
                    <label class="check-label">
                        <input type="checkbox" .checked=${live(!!this.data?.trustLinkedAccounts)} ?disabled=${this.trustBusy} @change=${this.handleTrustToggle}>
                        ${this.i18nStore?.t('webauthn.trust_linked_checkbox')}
                    </label>
                </alps-setting-group>
            ` : ''}
        `;
    }
}


