import { LitElement, html, css } from 'lit';
import { keyed } from 'lit/directives/keyed.js';
import { customElement, state } from 'lit/decorators.js';
import { fetchWithTimeout } from '../../../frontend/src/utils/fetch-utils';
import { consume } from '@lit/context';
import { i18nContext, type I18nStore } from '../../../frontend/src/store/i18n-store';
import '../../../frontend/src/components/alps-button';
import '../../../frontend/src/components/alps-input';
import '../../../frontend/src/components/alps-textarea';
import '../../../frontend/src/components/alps-loader';
import '../../../frontend/src/components/alps-public-key';
import '../../../frontend/src/components/alps-setting-group';
import '../../../frontend/src/components/ui-prompt';
import '../../../frontend/src/components/ui-confirm';
import '../../../frontend/src/components/ui-modal';
import { clearCachedPrivateKey } from './gpg-crypto';
import { ownAddress, readUserSettings } from '../../../frontend/src/store/settings-store';

@customElement('alps-gpg-settings')
export class AlpsGpgSettings extends LitElement {
    @consume({ context: i18nContext, subscribe: true })
    i18nStore?: I18nStore;

    @state() private loading = true;
    /**
     * The keypair could not be read. Generate and Import are not offered
     * then: either one saves over the keypair stored, and a page that showed
     * "No key present" after a failed read replaced the one the user had.
     */
    @state() private loadFailed = false;
    @state() private generating = false;
    @state() private importing = false;
    @state() private importError = '';
    @state() private keyring: any = null;
    @state() private pubKeyInput = '';
    @state() private privKeyInput = '';

    @state() private viewState: 'default' | 'import' = 'default';
    @state() private showPassphrasePrompt = false;
    @state() private passphrasePromptMode: 'lock' | 'confirm' | 'unlock' = 'lock';
    @state() private showPurgeConfirm = false;
    private resolvePassphrase: ((pass: string | null) => void) | null = null;
    @state() private passphrasePromptId = 0;
    @state() private passphrasePromptMessage = '';

    static styles = css`
        :host {
            display: block;
        }
        .form-group {
            display: flex;
            flex-direction: column;
            gap: 8px;
            margin-bottom: 16px;
        }
        label {
            font-size: 14px;
            font-weight: 500;
        }
        alps-textarea {
            --textarea-min-height: 150px;
        }
        /* The import form's note and key boxes, spaced inside their group. */
        .import-part {
            margin-bottom: 24px;
        }
        .import-error {
            padding: 16px;
            white-space: pre-wrap;
            font-family: monospace;
            font-size: 13px;
        }
        .actions {
            display: flex;
            gap: 12px;
        }
        .key-info {
            background: var(--bg-secondary);
            padding: 12px 16px;
            border-radius: var(--radius-sm, 4px);
            font-size: 14px;
        }
        .key-label {
            color: var(--text-muted);
            font-size: 13px;
        }
        .load-error {
            display: flex;
            flex-direction: column;
            align-items: flex-start;
            gap: 12px;
            color: var(--text-secondary);
            line-height: 1.4;
        }
        .empty-state {
            color: var(--text-muted);
            font-style: italic;
            padding: 16px 0;
            text-align: start;
        }
    `;

    async connectedCallback() {
        super.connectedCallback();
        await this.fetchKeys();
    }

    async fetchKeys() {
        this.loading = true;
        this.loadFailed = false;
        try {
            const res = await fetchWithTimeout('/gpg/keys');
            if (!res.ok) throw new Error(`${res.status} ${res.statusText}`.trim());
            const data = await res.json();
            if (data.public_key) {
                this.keyring = data;
            } else {
                this.keyring = null;
            }
        } catch (e) {
            console.error(e);
            this.loadFailed = true;
        } finally {
            this.loading = false;
        }
    }

    private promptForPassphrase(mode: 'lock' | 'confirm' | 'unlock' = 'lock', message = ''): Promise<string | null> {
        this.passphrasePromptMode = mode;
        this.passphrasePromptMessage = message;
        // Resolving one step can open the next before Lit renders the hide.
        // Give each invocation a fresh form, including same-mode retries: a
        // reused prompt retains both its passphrase and submit latch.
        this.passphrasePromptId++;
        this.showPassphrasePrompt = true;
        return new Promise((resolve) => {
            this.resolvePassphrase = resolve;
        });
    }

    private resolveError: (() => void) | null = null;

    private showErrorDialog(msg: string): Promise<void> {
        this.importError = msg;
        return new Promise((resolve) => {
            this.resolveError = resolve;
        });
    }

    private clearError() {
        this.importError = '';
        if (this.resolveError) {
            this.resolveError();
            this.resolveError = null;
        }
    }

    /** A new passphrase, entered twice. `message` says why one is needed. */
    private async getConfirmedPassphrase(message = ''): Promise<string | null> {
        while (true) {
            const pass = await this.promptForPassphrase('lock', message);
            if (!pass) return null;

            const passConfirm = await this.promptForPassphrase('confirm');
            if (!passConfirm) return null;

            if (pass === passConfirm) {
                return pass;
            } else {
                await this.showErrorDialog(this.i18nStore?.t('gpg.passphraseMismatch') as string);
            }
        }
    }

    private handlePassphraseSubmit(pass: string) {
        if (this.resolvePassphrase) {
            this.resolvePassphrase(pass);
            this.resolvePassphrase = null;
        }
        this.showPassphrasePrompt = false;
    }

    private handlePassphraseCancel() {
        if (this.resolvePassphrase) {
            this.resolvePassphrase(null);
            this.resolvePassphrase = null;
        }
        this.showPassphrasePrompt = false;
    }

    /**
     * Stores a new keypair in place of the server's, and forgets the key the
     * page holds unlocked. Neither save looked at the answer, so a refused
     * import cleared the pasted keys without a word and a refused generation
     * went back to the pane as though it had worked; and the old key, still
     * unlocked, went on reading and signing in place of the new one.
     *
     * It asks the server to replace a keypair only when the page shows one.
     * The server keeps a keypair stored since the page read none, and the
     * page reads again to show it.
     */
    private async saveKeyring(publicKey: string, encryptedPrivateKey: string) {
        const res = await fetchWithTimeout(this.keyring ? '/gpg/keys?replace=1' : '/gpg/keys', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                public_key: publicKey,
                encrypted_private_key: encryptedPrivateKey
            })
        });
        if (res.status === 409) await this.fetchKeys();
        if (!res.ok) throw new Error(`${res.status} ${res.statusText}`.trim());
        clearCachedPrivateKey();
    }

    async generateKeys() {
        const pass = await this.getConfirmedPassphrase();
        if (!pass) return;

        this.generating = true;
        try {
            const openpgp = await import('openpgp');
            const settings = readUserSettings();
            const address = ownAddress(settings).trim();
            // Match the OpenPGP user-ID email constraints; bare mail logins
            // belong in the name field instead of an invented address.
            const email = /^[^\p{C}\p{Z}@<>\\]+@[^\p{C}\p{Z}@<>\\]+[^\p{C}\p{Z}\p{P}]$/u.test(address) ? address : '';
            const name = settings.name?.trim() || (email ? '' : address || 'ALPS User');
            const { privateKey, publicKey } = await openpgp.generateKey({
                type: 'ecc',
                curve: 'curve25519Legacy',
                userIDs: [{ name, ...(email ? { email } : {}) }],
                passphrase: pass
            });

            await this.saveKeyring(publicKey, privateKey);
            await this.fetchKeys();
        } catch (e: any) {
            alert(this.i18nStore?.t('gpg.generateFailed', { error: e.message }));
        } finally {
            this.generating = false;
        }
    }

    async importKeys() {
        if (!this.pubKeyInput || !this.privKeyInput) {
            this.importError = this.i18nStore?.t('gpg.importMissing') as string;
            return;
        }

        this.importing = true;
        let openpgp: any;
        let privateKeyObj: any;
        
        try {
            openpgp = await import('openpgp');
            
            // Validate public key
            await openpgp.readKey({ armoredKey: this.pubKeyInput });
            // Parse private key (succeeds even if the key is passphrase-protected)
            privateKeyObj = await openpgp.readPrivateKey({ armoredKey: this.privKeyInput });
        } catch (e: any) {
            this.importing = false;
            this.importError = this.i18nStore?.t('gpg.importFailed', { error: e.message }) as string;
            return;
        }

        this.importing = false;

        // A standard `gpg --armor --export-secret-keys` export is still encrypted
        // with the key's existing passphrase. Decrypt it first, which shows that
        // the passphrase is the right one, and keep it: the key is encrypted
        // with it again below. Only a key without one needs a new passphrase,
        // as the server must never hold a private key it could read.
        let pass: string | null;
        if (!privateKeyObj.isDecrypted()) {
            let currentPass = await this.promptForPassphrase('unlock');
            while (currentPass !== null) {
                try {
                    privateKeyObj = await openpgp.decryptKey({
                        privateKey: privateKeyObj,
                        passphrase: currentPass
                    });
                    break;
                } catch {
                    await this.showErrorDialog(this.i18nStore?.t('gpg.importIncorrectPassphrase') as string);
                    currentPass = await this.promptForPassphrase('unlock');
                }
            }
            pass = currentPass;
        } else {
            pass = await this.getConfirmedPassphrase(this.i18nStore?.t('gpg.importUnprotectedDesc') as string);
        }
        // Cancelled.
        if (!pass) return;

        this.importing = true;
        try {
            const encryptedPrivateKey = await openpgp.encryptKey({
                privateKey: privateKeyObj,
                passphrase: pass
            });

            // encryptKey returns a PrivateKey object; the keyring stores
            // armored text, not its circular in-memory object graph.
            await this.saveKeyring(this.pubKeyInput, encryptedPrivateKey.armor());
            this.pubKeyInput = '';
            this.privKeyInput = '';
            this.viewState = 'default';
            await this.fetchKeys();
        } catch (e: any) {
            this.importError = this.i18nStore?.t('gpg.importFailed', { error: e.message }) as string;
        } finally {
            this.importing = false;
        }
    }

    /**
     * Deletes the keypair from the server, and only then from the page. The
     * page cleared its keys and forgot the unlocked one whatever the server
     * answered: a refused delete showed no keypair, the keypair came back on
     * the next visit, and meanwhile this tab could not open encrypted mail.
     */
    async purgeKeys() {
        this.loading = true;
        this.showPurgeConfirm = false;
        try {
            const res = await fetchWithTimeout('/gpg/keys', { method: 'DELETE' });
            if (!res.ok) throw new Error(`${res.status} ${res.statusText}`.trim());
            this.keyring = null;
            clearCachedPrivateKey();
        } catch (e: any) {
            alert(this.i18nStore?.t('gpg.purgeFailed', { error: e.message }));
        } finally {
            this.loading = false;
        }
    }

    render() {
        if (this.loading || this.generating) {
            return html`<alps-loader full-height .text=${this.i18nStore?.t(this.generating ? 'gpg.generating' : 'settings.loading') ?? ''}></alps-loader>`;
        }

        return html`
            ${this.loadFailed ? html`
                <alps-setting-group label="${this.i18nStore?.t('settings.gpg')}">
                    <div class="load-error">
                        <div role="alert">${this.i18nStore?.t('gpg.loadError')}</div>
                        <alps-button variant="normal" @click=${() => this.fetchKeys()}>${this.i18nStore?.t('gpg.loadErrorRetry')}</alps-button>
                    </div>
                </alps-setting-group>
            ` : this.keyring ? html`
                <alps-setting-group label="${this.i18nStore?.t('settings.gpg')}" description="${this.i18nStore?.t('gpg.keyStoredSecurely')}">
                    <div class="key-info">
                        <div class="key-label">${this.i18nStore?.t('gpg.publicKey')}</div>
                        <alps-public-key dir="ltr" .value=${this.keyring.public_key}></alps-public-key>
                    </div>

                    <div class="actions">
                        <alps-button variant="danger" @click=${() => this.showPurgeConfirm = true}>${this.i18nStore?.t('gpg.purgeKeys')}</alps-button>
                    </div>
                </alps-setting-group>
            ` : this.viewState === 'import' ? html`
                <alps-setting-group label="${this.i18nStore?.t('gpg.importExistingKeys')}">
                    <alps-setting-group class="import-part" description="${this.i18nStore?.t('gpg.importUnencryptedDesc')}"></alps-setting-group>
                    
                    <alps-setting-group class="import-part" label="${this.i18nStore?.t('gpg.publicKeyBlock')}">
                        <alps-textarea code input-dir="ltr" label=${this.i18nStore?.t('gpg.publicKeyBlock') ?? ''} .value=${this.pubKeyInput}
                            @input=${(e: Event) => this.pubKeyInput = (e.target as HTMLTextAreaElement).value}></alps-textarea>
                    </alps-setting-group>

                    <alps-setting-group class="import-part" label="${this.i18nStore?.t('gpg.privateKeyBlock')}">
                        <alps-textarea code input-dir="ltr" label=${this.i18nStore?.t('gpg.privateKeyBlock') ?? ''} .value=${this.privKeyInput}
                            @input=${(e: Event) => this.privKeyInput = (e.target as HTMLTextAreaElement).value}></alps-textarea>
                    </alps-setting-group>

                    <div class="actions">
                        <alps-button variant="primary" ?disabled=${!this.pubKeyInput || !this.privKeyInput} ?spinning=${this.importing} @click=${this.importKeys}>${this.i18nStore?.t('general.save')}</alps-button>
                        <alps-button variant="normal" @click=${() => this.viewState = 'default'}>${this.i18nStore?.t('general.cancel')}</alps-button>
                    </div>
                </alps-setting-group>
            ` : html`
                <alps-setting-group label="${this.i18nStore?.t('settings.gpg')}" description="${this.i18nStore?.t('gpg.enableEncryptionDesc')}">
                    <div class="empty-state">${this.i18nStore?.t('gpg.noKeyPresent')}</div>
                    <div class="actions">
                        <alps-button variant="primary" @click=${this.generateKeys}>${this.i18nStore?.t('gpg.generateNewKeypair')}</alps-button>
                        <alps-button variant="normal" @click=${() => this.viewState = 'import'}>${this.i18nStore?.t('gpg.importExistingKeys')}</alps-button>
                    </div>
                </alps-setting-group>
            `}

            ${this.showPassphrasePrompt ? keyed(this.passphrasePromptId, html`
                <ui-prompt
                    heading="${this.passphrasePromptMode === 'unlock' ? this.i18nStore?.t('gpg.passphraseRequired') : this.passphrasePromptMode === 'confirm' ? this.i18nStore?.t('gpg.passphraseConfirmTitle') : this.i18nStore?.t('gpg.passphraseSetTitle')}"
                    confirmText="${this.passphrasePromptMode === 'unlock' ? this.i18nStore?.t('gpg.unlock') : this.passphrasePromptMode === 'confirm' ? this.i18nStore?.t('gpg.confirm') : this.i18nStore?.t('gpg.lock')}"
                    cancelText="${this.i18nStore?.t('general.cancel')}"
                    .message=${this.passphrasePromptMessage}
                    .fields=${[
                        {
                            id: 'passphrase',
                            label: this.passphrasePromptMode === 'unlock'
                                ? this.i18nStore?.t('gpg.passphrasePrompt')
                                : this.passphrasePromptMode === 'confirm'
                                ? this.i18nStore?.t('gpg.passphraseConfirmPrompt')
                                : this.i18nStore?.t('gpg.passphraseLockPrompt'),
                            type: 'password',
                            placeholder: this.i18nStore?.t('gpg.passphrase'),
                            autofocus: true,
                            validate: this.passphrasePromptMode === 'unlock'
                                ? undefined
                                : (value: string) => value ? null : this.i18nStore?.t('gpg.passphraseMissing')
                        }
                    ]}
                    @submit=${(e: CustomEvent) => this.handlePassphraseSubmit(e.detail.passphrase)}
                    @cancel=${this.handlePassphraseCancel}
                ></ui-prompt>
            `) : ''}
            ${this.importError ? html`
                <ui-modal heading="${this.i18nStore?.t('gpg.importFailedTitle')}" @cancel=${this.clearError}>
                    <div class="import-error">${this.importError}</div>
                    <alps-button slot="actions" @click=${this.clearError}>${this.i18nStore?.t('attachment.close')}</alps-button>
                </ui-modal>
            ` : ''}

            ${this.showPurgeConfirm ? html`
                <ui-confirm
                    heading="${this.i18nStore?.t('gpg.purgeKeys')}"
                    message="${this.i18nStore?.t('gpg.purgeConfirm')}"
                    confirmText="${this.i18nStore?.t('gpg.purgeKeys')}"
                    cancelText="${this.i18nStore?.t('general.cancel')}"
                    isDanger
                    @confirm=${this.purgeKeys}
                    @cancel=${() => this.showPurgeConfirm = false}
                ></ui-confirm>
            ` : ''}
        `;
    }
}
