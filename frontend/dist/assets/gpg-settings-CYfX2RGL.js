const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["assets/openpgp-7ptK92FR.js","assets/rolldown-runtime-XKyaHtl9.js"])))=>i.map(i=>d[i]);
import{S as e,T as t,f as n,h as r,o as i,u as a,y as o}from"./lit-B0-dox5c.js";import{i as s}from"./fetch-utils-LjxVzZ0r.js";import{a as c,s as l,t as u}from"./alps-loader-BF3wDTYW.js";import"./alps-button-CcLwQumD.js";import"./alps-input-DwZo-F5j.js";import"./alps-textarea-DT4j4Dm3.js";import"./alps-public-key-DqeNpNSo.js";import{T as d}from"./index-B8gRHVrH.js";import"./ui-confirm-dkcSrM72.js";import{m as f,p}from"./settings-store-BLBit-X_.js";var m=class extends o{constructor(...e){super(...e),this.loading=!0,this.loadFailed=!1,this.generating=!1,this.importing=!1,this.importError=``,this.keyring=null,this.pubKeyInput=``,this.privKeyInput=``,this.viewState=`default`,this.showPassphrasePrompt=!1,this.passphrasePromptMode=`lock`,this.showPurgeConfirm=!1,this.resolvePassphrase=null,this.passphrasePromptId=0,this.passphrasePromptMessage=``,this.resolveError=null}static{this.styles=t`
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
    `}async connectedCallback(){super.connectedCallback(),await this.fetchKeys()}async fetchKeys(){this.loading=!0,this.loadFailed=!1;try{let e=await s(`/gpg/keys`);if(!e.ok)throw Error(`${e.status} ${e.statusText}`.trim());let t=await e.json();this.keyring=t.public_key?t:null}catch(e){console.error(e),this.loadFailed=!0}finally{this.loading=!1}}promptForPassphrase(e=`lock`,t=``){return this.passphrasePromptMode=e,this.passphrasePromptMessage=t,this.passphrasePromptId++,this.showPassphrasePrompt=!0,new Promise(e=>{this.resolvePassphrase=e})}showErrorDialog(e){return this.importError=e,new Promise(e=>{this.resolveError=e})}clearError(){this.importError=``,this.resolveError&&=(this.resolveError(),null)}async getConfirmedPassphrase(e=``){for(;;){let t=await this.promptForPassphrase(`lock`,e);if(!t)return null;let n=await this.promptForPassphrase(`confirm`);if(!n)return null;if(t===n)return t;await this.showErrorDialog(this.i18nStore?.t(`gpg.passphraseMismatch`))}}handlePassphraseSubmit(e){this.resolvePassphrase&&=(this.resolvePassphrase(e),null),this.showPassphrasePrompt=!1}handlePassphraseCancel(){this.resolvePassphrase&&=(this.resolvePassphrase(null),null),this.showPassphrasePrompt=!1}async saveKeyring(e,t){let n=await s(this.keyring?`/gpg/keys?replace=1`:`/gpg/keys`,{method:`POST`,headers:{"Content-Type":`application/json`},body:JSON.stringify({public_key:e,encrypted_private_key:t})});if(n.status===409&&await this.fetchKeys(),!n.ok)throw Error(`${n.status} ${n.statusText}`.trim());d()}async generateKeys(){let e=await this.getConfirmedPassphrase();if(e){this.generating=!0;try{let t=await l(()=>import(`./openpgp-7ptK92FR.js`).then(e=>e.t),__vite__mapDeps([0,1])),n=f(),r=p(n).trim(),i=/^[^\p{C}\p{Z}@<>\\]+@[^\p{C}\p{Z}@<>\\]+[^\p{C}\p{Z}\p{P}]$/u.test(r)?r:``,a=n.name?.trim()||(i?``:r||`ALPS User`),{privateKey:o,publicKey:s}=await t.generateKey({type:`ecc`,curve:`curve25519Legacy`,userIDs:[{name:a,...i?{email:i}:{}}],passphrase:e});await this.saveKeyring(s,o),await this.fetchKeys()}catch(e){alert(this.i18nStore?.t(`gpg.generateFailed`,{error:e.message}))}finally{this.generating=!1}}}async importKeys(){if(!this.pubKeyInput||!this.privKeyInput){this.importError=this.i18nStore?.t(`gpg.importMissing`);return}this.importing=!0;let e,t;try{e=await l(()=>import(`./openpgp-7ptK92FR.js`).then(e=>e.t),__vite__mapDeps([0,1])),await e.readKey({armoredKey:this.pubKeyInput}),t=await e.readPrivateKey({armoredKey:this.privKeyInput})}catch(e){this.importing=!1,this.importError=this.i18nStore?.t(`gpg.importFailed`,{error:e.message});return}this.importing=!1;let n;if(t.isDecrypted())n=await this.getConfirmedPassphrase(this.i18nStore?.t(`gpg.importUnprotectedDesc`));else{let r=await this.promptForPassphrase(`unlock`);for(;r!==null;)try{t=await e.decryptKey({privateKey:t,passphrase:r});break}catch{await this.showErrorDialog(this.i18nStore?.t(`gpg.importIncorrectPassphrase`)),r=await this.promptForPassphrase(`unlock`)}n=r}if(n){this.importing=!0;try{let r=await e.encryptKey({privateKey:t,passphrase:n});await this.saveKeyring(this.pubKeyInput,r.armor()),this.pubKeyInput=``,this.privKeyInput=``,this.viewState=`default`,await this.fetchKeys()}catch(e){this.importError=this.i18nStore?.t(`gpg.importFailed`,{error:e.message})}finally{this.importing=!1}}}async purgeKeys(){this.loading=!0,this.showPurgeConfirm=!1;try{let e=await s(`/gpg/keys`,{method:`DELETE`});if(!e.ok)throw Error(`${e.status} ${e.statusText}`.trim());this.keyring=null,d()}catch(e){alert(this.i18nStore?.t(`gpg.purgeFailed`,{error:e.message}))}finally{this.loading=!1}}render(){return this.loading||this.generating?e`<alps-loader full-height .text=${this.i18nStore?.t(this.generating?`gpg.generating`:`settings.loading`)??``}></alps-loader>`:e`
            ${this.loadFailed?e`
                <alps-setting-group label="${this.i18nStore?.t(`settings.gpg`)}">
                    <div class="load-error">
                        <div role="alert">${this.i18nStore?.t(`gpg.loadError`)}</div>
                        <alps-button variant="normal" @click=${()=>this.fetchKeys()}>${this.i18nStore?.t(`gpg.loadErrorRetry`)}</alps-button>
                    </div>
                </alps-setting-group>
            `:this.keyring?e`
                <alps-setting-group label="${this.i18nStore?.t(`settings.gpg`)}" description="${this.i18nStore?.t(`gpg.keyStoredSecurely`)}">
                    <div class="key-info">
                        <div class="key-label">${this.i18nStore?.t(`gpg.publicKey`)}</div>
                        <alps-public-key dir="ltr" .value=${this.keyring.public_key}></alps-public-key>
                    </div>

                    <div class="actions">
                        <alps-button variant="danger" @click=${()=>this.showPurgeConfirm=!0}>${this.i18nStore?.t(`gpg.purgeKeys`)}</alps-button>
                    </div>
                </alps-setting-group>
            `:this.viewState===`import`?e`
                <alps-setting-group label="${this.i18nStore?.t(`gpg.importExistingKeys`)}">
                    <alps-setting-group class="import-part" description="${this.i18nStore?.t(`gpg.importUnencryptedDesc`)}"></alps-setting-group>
                    
                    <alps-setting-group class="import-part" label="${this.i18nStore?.t(`gpg.publicKeyBlock`)}">
                        <alps-textarea code input-dir="ltr" label=${this.i18nStore?.t(`gpg.publicKeyBlock`)??``} .value=${this.pubKeyInput}
                            @input=${e=>this.pubKeyInput=e.target.value}></alps-textarea>
                    </alps-setting-group>

                    <alps-setting-group class="import-part" label="${this.i18nStore?.t(`gpg.privateKeyBlock`)}">
                        <alps-textarea code input-dir="ltr" label=${this.i18nStore?.t(`gpg.privateKeyBlock`)??``} .value=${this.privKeyInput}
                            @input=${e=>this.privKeyInput=e.target.value}></alps-textarea>
                    </alps-setting-group>

                    <div class="actions">
                        <alps-button variant="primary" ?disabled=${!this.pubKeyInput||!this.privKeyInput} ?spinning=${this.importing} @click=${this.importKeys}>${this.i18nStore?.t(`general.save`)}</alps-button>
                        <alps-button variant="normal" @click=${()=>this.viewState=`default`}>${this.i18nStore?.t(`general.cancel`)}</alps-button>
                    </div>
                </alps-setting-group>
            `:e`
                <alps-setting-group label="${this.i18nStore?.t(`settings.gpg`)}" description="${this.i18nStore?.t(`gpg.enableEncryptionDesc`)}">
                    <div class="empty-state">${this.i18nStore?.t(`gpg.noKeyPresent`)}</div>
                    <div class="actions">
                        <alps-button variant="primary" @click=${this.generateKeys}>${this.i18nStore?.t(`gpg.generateNewKeypair`)}</alps-button>
                        <alps-button variant="normal" @click=${()=>this.viewState=`import`}>${this.i18nStore?.t(`gpg.importExistingKeys`)}</alps-button>
                    </div>
                </alps-setting-group>
            `}

            ${this.showPassphrasePrompt?i(this.passphrasePromptId,e`
                <ui-prompt
                    heading="${this.passphrasePromptMode===`unlock`?this.i18nStore?.t(`gpg.passphraseRequired`):this.passphrasePromptMode===`confirm`?this.i18nStore?.t(`gpg.passphraseConfirmTitle`):this.i18nStore?.t(`gpg.passphraseSetTitle`)}"
                    confirmText="${this.passphrasePromptMode===`unlock`?this.i18nStore?.t(`gpg.unlock`):this.passphrasePromptMode===`confirm`?this.i18nStore?.t(`gpg.confirm`):this.i18nStore?.t(`gpg.lock`)}"
                    cancelText="${this.i18nStore?.t(`general.cancel`)}"
                    .message=${this.passphrasePromptMessage}
                    .fields=${[{id:`passphrase`,label:this.passphrasePromptMode===`unlock`?this.i18nStore?.t(`gpg.passphrasePrompt`):this.passphrasePromptMode===`confirm`?this.i18nStore?.t(`gpg.passphraseConfirmPrompt`):this.i18nStore?.t(`gpg.passphraseLockPrompt`),type:`password`,placeholder:this.i18nStore?.t(`gpg.passphrase`),autofocus:!0,validate:this.passphrasePromptMode===`unlock`?void 0:e=>e?null:this.i18nStore?.t(`gpg.passphraseMissing`)}]}
                    @submit=${e=>this.handlePassphraseSubmit(e.detail.passphrase)}
                    @cancel=${this.handlePassphraseCancel}
                ></ui-prompt>
            `):``}
            ${this.importError?e`
                <ui-modal heading="${this.i18nStore?.t(`gpg.importFailedTitle`)}" @cancel=${this.clearError}>
                    <div class="import-error">${this.importError}</div>
                    <alps-button slot="actions" @click=${this.clearError}>${this.i18nStore?.t(`attachment.close`)}</alps-button>
                </ui-modal>
            `:``}

            ${this.showPurgeConfirm?e`
                <ui-confirm
                    heading="${this.i18nStore?.t(`gpg.purgeKeys`)}"
                    message="${this.i18nStore?.t(`gpg.purgeConfirm`)}"
                    confirmText="${this.i18nStore?.t(`gpg.purgeKeys`)}"
                    cancelText="${this.i18nStore?.t(`general.cancel`)}"
                    isDanger
                    @confirm=${this.purgeKeys}
                    @cancel=${()=>this.showPurgeConfirm=!1}
                ></ui-confirm>
            `:``}
        `}};u([r({context:c,subscribe:!0})],m.prototype,`i18nStore`,void 0),u([a()],m.prototype,`loading`,void 0),u([a()],m.prototype,`loadFailed`,void 0),u([a()],m.prototype,`generating`,void 0),u([a()],m.prototype,`importing`,void 0),u([a()],m.prototype,`importError`,void 0),u([a()],m.prototype,`keyring`,void 0),u([a()],m.prototype,`pubKeyInput`,void 0),u([a()],m.prototype,`privKeyInput`,void 0),u([a()],m.prototype,`viewState`,void 0),u([a()],m.prototype,`showPassphrasePrompt`,void 0),u([a()],m.prototype,`passphrasePromptMode`,void 0),u([a()],m.prototype,`showPurgeConfirm`,void 0),u([a()],m.prototype,`passphrasePromptId`,void 0),u([a()],m.prototype,`passphrasePromptMessage`,void 0),m=u([n(`alps-gpg-settings`)],m);export{m as AlpsGpgSettings};