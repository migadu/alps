import { LitElement, html, css } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { consume } from '@lit/context';
import { i18nContext, I18nStore } from '../store/i18n-store';
import { linkedAccountsContext, LinkedAccountsStore } from '../store/linked-accounts-store';
import './alps-setting-group';
import './alps-icon-btn';
import './alps-avatar';
import { motionStyles } from '../utils/motion';
import { fieldStyles } from '../utils/field-styles';
import { renderIcon } from '../utils/ui';
import { invalidLoginName } from '../utils/login-name';
import './alps-button';
import './alps-banner';
import './alps-loader';

@customElement('settings-accounts')
export class SettingsAccounts extends LitElement {
    @consume({ context: i18nContext })
    i18nStore!: I18nStore;

    @consume({ context: linkedAccountsContext })
    linkedAccountsStore!: LinkedAccountsStore;

    @state() private showPassword = false;
    @state() private showCurrentPassword = false;
    @state() private isSubmitting = false;
    @state() private error = '';
    @state() private showAddForm = false;

    static styles = [motionStyles, fieldStyles, css`
        :host {
            display: block;
        }
            
        .setting-row {
            display: flex;
            justify-content: space-between;
            align-items: center;
            padding: 8px 16px;
            background: var(--bg-secondary);
            border-radius: var(--radius-lg, 8px);
            margin-bottom: 8px;
        }

        /* A row's name and icon at the start, its date and actions at the end. */
        .row-main {
            display: flex;
            align-items: center;
            gap: 8px;
        }
        .row-names {
            display: flex;
            flex-direction: column;
            gap: 2px;
        }
        .row-sub {
            font-size: 13px;
            color: var(--text-secondary);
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

        .add-form {
            display: flex;
            flex-direction: column;
            gap: 16px;
        }

        .form-actions {
            display: flex;
            gap: 8px;
            margin-top: 8px;
        }

        .field-group {
            display: flex;
            flex-direction: column;
            gap: 4px;
        }
        .field-label {
            font-size: 13px;
            font-weight: 500;
            color: var(--text-primary);
        }
        .form-row {
            display: flex;
            position: relative;
            align-items: center;
        }
        .field {
            width: 100%;
            height: 36px;
            padding: 0 36px;
        }
        .field:user-invalid {
            border-color: var(--error, #ef4444);
        }
        .form-row > svg {
            position: absolute;
            inset-inline-start: 10px;
            width: 16px;
            height: 16px;
            fill: var(--text-muted);
            pointer-events: none;
        }
        .form-row alps-icon-btn {
            position: absolute;
            inset-inline-end: 4px;
        }

        .error-message {
            color: var(--danger-color, #dc2626);
            font-size: 13px;
            margin-top: 8px;
        }

        .empty-state {
            color: var(--text-muted);
            font-style: italic;
            padding: 16px 0;
            text-align: start;
        }
    `];

    private _handleStoreChange = () => {
        this.requestUpdate();
    };

    connectedCallback() {
        super.connectedCallback();
        this.updateComplete.then(() => {
            if (!this.isConnected) return;
            this.i18nStore?.addEventListener('change', this._handleStoreChange);
            this.linkedAccountsStore?.addEventListener('change', this._handleStoreChange);
            // The session may just have completed setup in the 2FA pane.
            if (this.linkedAccountsStore && (!this.linkedAccountsStore.isInitialized() || this.linkedAccountsStore.linkRequires2FA)) {
                this.linkedAccountsStore.fetchAccounts();
            }
        });
    }

    disconnectedCallback() {
        super.disconnectedCallback();
        this.i18nStore?.removeEventListener('change', this._handleStoreChange);
        this.linkedAccountsStore?.removeEventListener('change', this._handleStoreChange);
    }

    private openForm() {
        this.showAddForm = true;
        void this.updateComplete.then(() => {
            this.renderRoot.querySelector<HTMLElement>('#link-account-username, a[href="#/settings/webauthn"]')?.focus();
        });
    }

    private closeForm() {
        this.showAddForm = false;
        this.showPassword = false;
        this.showCurrentPassword = false;
        this.error = '';
    }

    private syncFieldValidity(e: Event) {
        const input = e.currentTarget as HTMLInputElement;
        if (input.name === 'username' && input.value.length > 0 && input.value.trim() === '') {
            // Convert whitespace-only input to empty so native `required` reports
            // a localized missing-value message instead of a generic pattern error.
            input.value = '';
        }
        if (e.type === 'invalid') {
            input.setAttribute('aria-invalid', 'true');
            return;
        }
        if (e.type === 'input') {
            if (input.getAttribute('aria-invalid') === 'true' && input.validity.valid) {
                input.setAttribute('aria-invalid', 'false');
            }
            return;
        }
        let userInvalid = false;
        try {
            userInvalid = input.matches(':user-invalid');
        } catch {
            userInvalid = !input.validity.valid && input.value.length > 0;
        }
        input.setAttribute('aria-invalid', userInvalid ? 'true' : 'false');
    }

    private async handleAdd(e: SubmitEvent) {
        e.preventDefault();
        if (this.isSubmitting) return;

        // Fill tools can set a field without sending an input event. Read
        // the form itself, including a password replaced after typing.
        const data = new FormData(e.currentTarget as HTMLFormElement);
        const username = String(data.get('username') ?? '');
        const password = String(data.get('password') ?? '');
        const currentPassword = String(data.get('current_password') ?? '');
        if (!username || !password || !currentPassword) return;
        // No account signs in with whitespace in its name, and the server
        // refuses one. The name used to be trimmed here and linked as what
        // was left; it is now said, with nothing sent, as on the sign-in page.
        if (invalidLoginName(username)) {
            this.error = this.i18nStore.t('login.addressHasSpaces');
            return;
        }
        this.isSubmitting = true;
        this.error = '';

        try {
            await this.linkedAccountsStore.addAccount(username, password, currentPassword, String(data.get('display_name') ?? ''));
            this.closeForm();
            window.dispatchEvent(new CustomEvent('show-toast', { detail: { message: this.i18nStore?.t('linkedAccounts.addedSuccess') } }));
        } catch (err: any) {
            const code = err.message;
            if (code === 'two_factor_required') {
                this.error = '';
            } else if (code === 'linked_account_requires_2fa') {
                this.error = this.i18nStore.t('linkedAccounts.requiresSecondFactor');
            } else if (code === 'invalid_login_name') {
                this.error = this.i18nStore.t('login.addressHasSpaces');
            } else if (['wrong_password', 'password_required', 'rate_limited'].includes(code)) {
                this.error = this.i18nStore.t(`webauthn.errors.${code}`);
            } else {
                this.error = code || this.i18nStore?.t('linkedAccounts.addError');
            }
        } finally {
            this.isSubmitting = false;
        }
    }

    private async handleRemove(username: string) {
        if (!confirm(this.i18nStore?.t('linkedAccounts.removeConfirm'))) {
            return;
        }

        try {
            await this.linkedAccountsStore.removeAccount(username);
            window.dispatchEvent(new CustomEvent('show-toast', { detail: { message: this.i18nStore?.t('linkedAccounts.removedSuccess') } }));
        } catch (err: any) {
            window.dispatchEvent(new CustomEvent('show-toast', { detail: { message: err.message || this.i18nStore?.t('linkedAccounts.removeError'), type: 'error' } }));
        }
    }

    render() {
        const accounts = this.linkedAccountsStore?.getAccounts() || [];
        const isLoading = this.linkedAccountsStore?.isLoading();

        return html`
            <alps-setting-group 
                label="${this.i18nStore?.t('settings.categories.accounts')}"
                description="${this.i18nStore?.t('settings.categories.accountsDesc')}">
                
                <div class="account-list">
                    ${isLoading && !this.linkedAccountsStore.isInitialized() ? html`<alps-loader .text=${this.i18nStore?.t('settings.loading') ?? ''}></alps-loader>` :
                accounts.length === 0 ? html`<div class="empty-state">${this.i18nStore?.t('linkedAccounts.noAccounts')}</div>` :
                    accounts.map(account => html`
                        <div class="setting-row">
                            <div class="row-main">
                                <alps-avatar .name=${account.display_name || account.username} .accountUsername=${account.username} .size=${24}></alps-avatar>
                                <div class="row-names">
                                    <strong><bdi>${account.display_name || account.username}</bdi></strong>
                                    ${account.display_name ? html`<div class="row-sub"><bdi dir="ltr">${account.username}</bdi></div>` : ''}
                                </div>
                            </div>
                            <div class="row-end">
                                ${account.added_at && new Date(account.added_at).getFullYear() > 1970 ? html`
                                    <div class="row-meta">
                                        ${this.i18nStore?.t('webauthn.settings.added')} ${new Date(account.added_at).toLocaleString()}
                                    </div>
                                ` : ''}
                                <alps-icon-btn icon="trash" @click=${() => this.handleRemove(account.username)} title="${this.i18nStore?.t('linkedAccounts.remove')}"></alps-icon-btn>
                            </div>
                        </div>
                    `)}
                </div>

                ${!this.showAddForm ? html`
                    <alps-button variant="normal" ?disabled=${isLoading} @click=${this.openForm}>
                        ${this.i18nStore?.t('linkedAccounts.addTitle')}
                    </alps-button>
                ` : ''}
            </alps-setting-group>

            ${this.showAddForm && this.linkedAccountsStore.linkRequires2FA ? html`
                <alps-banner boxed icon="lock">
                    <span>${this.i18nStore.t('linkedAccounts.verifyBeforeLinking')}
                        <a href="#/settings/webauthn">${this.i18nStore.t('settings.categories.webauthn')}</a>
                    </span>
                </alps-banner>
            ` : this.showAddForm ? html`
            <alps-setting-group 
                label="${this.i18nStore?.t('linkedAccounts.addTitle')}"
                description="${this.i18nStore?.t('linkedAccounts.description')}">
                <form class="add-form" method="post" @submit=${this.handleAdd}>
                    <div class="field-group">
                        <label class="field-label" for="link-account-username">${this.i18nStore?.t('login.emailPlaceholder')}</label>
                        <div class="form-row">
                            ${renderIcon('at')}
                            <input id="link-account-username" class="field" dir="ltr" name="username" inputmode="email"
                                autocomplete="username" autocorrect="off" autocapitalize="none" spellcheck="false"
                                enterkeyhint="next" required pattern=".*\\S.*" aria-invalid="false"
                                placeholder=${this.i18nStore?.t('login.emailPlaceholder')}
                                @invalid=${this.syncFieldValidity} @blur=${this.syncFieldValidity} @input=${this.syncFieldValidity}>
                        </div>
                    </div>
                    <div class="field-group">
                        <label class="field-label" for="link-account-password">${this.i18nStore?.t('login.passwordPlaceholder')}</label>
                        <div class="form-row">
                            ${renderIcon('key')}
                            <input id="link-account-password" class="field" dir="ltr" name="password"
                                autocomplete="current-password" type=${this.showPassword ? 'text' : 'password'}
                                required spellcheck="false" autocapitalize="none" enterkeyhint="next" aria-invalid="false"
                                placeholder=${this.i18nStore?.t('login.passwordPlaceholder')}
                                @invalid=${this.syncFieldValidity} @blur=${this.syncFieldValidity} @input=${this.syncFieldValidity}>
                            <alps-icon-btn icon=${this.showPassword ? 'eyeSlash' : 'eye'}
                                ?disabled=${this.isSubmitting}
                                title=${this.i18nStore?.t(this.showPassword ? 'general.hidePassword' : 'general.showPassword')}
                                @click=${() => this.showPassword = !this.showPassword}></alps-icon-btn>
                        </div>
                    </div>
                    <div class="field-group">
                        <label class="field-label" for="link-account-current-password">${this.i18nStore.t('linkedAccounts.currentPassword')}</label>
                        <div class="form-row">
                            ${renderIcon('key')}
                            <input id="link-account-current-password" class="field" dir="ltr" name="current_password"
                                autocomplete="section-owner current-password" type=${this.showCurrentPassword ? 'text' : 'password'}
                                required autocorrect="off" spellcheck="false" autocapitalize="none" enterkeyhint="next" aria-invalid="false"
                                @invalid=${this.syncFieldValidity} @blur=${this.syncFieldValidity} @input=${this.syncFieldValidity}>
                            <alps-icon-btn icon=${this.showCurrentPassword ? 'eyeSlash' : 'eye'}
                                ?disabled=${this.isSubmitting}
                                title=${this.i18nStore?.t(this.showCurrentPassword ? 'general.hidePassword' : 'general.showPassword')}
                                @click=${() => this.showCurrentPassword = !this.showCurrentPassword}></alps-icon-btn>
                        </div>
                    </div>
                    <div class="field-group">
                        <label class="field-label" for="link-account-display-name">${this.i18nStore?.t('settings.identity.displayName')} (${this.i18nStore?.t('general.optional')})</label>
                        <div class="form-row">
                            ${renderIcon('user')}
                            <input id="link-account-display-name" class="field" name="display_name" dir="auto"
                                autocomplete="off" enterkeyhint="done"
                                placeholder="${this.i18nStore?.t('settings.identity.displayName')} (${this.i18nStore?.t('general.optional')})">
                        </div>
                    </div>

                    ${this.error ? html`<div role="alert" class="error-message">${this.error}</div>` : ''}

                    <!-- The visible button lives in a shadow root. Enter needs a submitter in this form. -->
                    <button type="submit" hidden></button>
                    <div class="form-actions">
                        <alps-button type="submit" variant="primary" ?busy=${this.isSubmitting}>
                            ${this.i18nStore?.t('linkedAccounts.linkAccount')}
                        </alps-button>
                        <alps-button variant="text" ?disabled=${this.isSubmitting} @click=${this.closeForm}>
                            ${this.i18nStore?.t('general.cancel')}
                        </alps-button>
                    </div>
                </form>
            </alps-setting-group>
            ` : ''}
        `;
    }
}
