import{S as e,T as t,b as n,f as r,h as i,u as a,y as o}from"./lit-B0-dox5c.js";import{a as s,t as c}from"./alps-loader-BF3wDTYW.js";import{c as l,h as u,i as d,o as f,s as p,t as m}from"./settings-store-BLBit-X_.js";import"./alps-input-DwZo-F5j.js";import"./alps-button-CcLwQumD.js";import{w as h}from"./index-B8gRHVrH.js";import"./ui-confirm-dkcSrM72.js";var g=class extends Error{constructor(e){super(e),this.code=e}},_=class extends o{constructor(...e){super(...e),this.service=`caldav`,this.saved=null,this.server=``,this.useMailCredentials=!0,this.username=``,this.password=``,this.mailPassword=``,this.loading=!0,this.submitting=!1,this.error=``,this.removal=null,this.unreadablePersonal=!1,this.generation=0,this.account=``,this.controller=null,this.mailCredentialsChosenForServer=!1,this.mailCredentialsCleared=!1,this.onLanguageChanged=()=>this.requestUpdate(),this.onAccountChanged=()=>{let e=this.currentAccount();e!==this.account&&(this.account=e,this.load())},this.onSessionCleared=()=>{this.invalidate(),this.account=``,this.clear()},this.onLogin=e=>{this.account=e.detail?.username??this.currentAccount(),this.load()},this.onInput=e=>{let t=e.target;t.name===`server`&&(this.server=t.value,this.server.trim()&&this.server.trim()!==this.saved?.server&&!this.mailCredentialsChosenForServer?(this.useMailCredentials&&(this.mailCredentialsCleared=!0),this.useMailCredentials=!1):this.mailCredentialsCleared&&this.server.trim()===this.saved?.server&&(this.useMailCredentials=this.saved.use_mail_credentials,this.mailCredentialsCleared=!1)),t.name===`username`&&(this.username=t.value),t.name===`password`&&(this.password=t.value),t.name===`mail_password`&&(this.mailPassword=t.value),this.error=``},this.onCredentialsChanged=e=>{this.useMailCredentials=e.target.checked,this.mailCredentialsChosenForServer=this.useMailCredentials,this.mailCredentialsCleared=!1,this.password=``,this.mailPassword=``,this.error=``},this.save=async e=>{if(e.preventDefault(),this.submitting||!this.saved)return;let t=e.currentTarget;if(!t.reportValidity())return;for(let e of t.querySelectorAll(`alps-input`))if(!e.reportValidity()){e.focus();return}if(!this.useMailCredentials&&!this.saved.can_save){this.error=`settings.dav.keyRequired`;return}let n={server:this.server.trim(),use_mail_credentials:this.useMailCredentials,username:this.useMailCredentials?``:this.username.trim(),...!this.useMailCredentials&&this.password?{password:this.password}:{},...this.needsMailPassword&&this.mailPassword?{mail_password:this.mailPassword}:{}};await this.mutate(`PUT`,n)},this.askRemove=()=>{this.submitting||this.loading||!this.hasPersonalConnection||this.removal||(this.removal={generation:this.generation,account:this.account})},this.confirmRemove=async e=>{this.removal===e&&this.current(e.generation)&&e.account===this.account&&e.account===this.currentAccount()&&this.hasPersonalConnection&&!this.submitting&&(this.removal=null,await this.mutate(`DELETE`))}}static{this.styles=[h,t`
    :host { display: block; }
    .hint { color: var(--text-muted); font-size: 13px; line-height: 1.4; }
    .checkbox-label {
      display: flex; align-items: center; gap: 8px; cursor: pointer;
      color: var(--text-primary); font-weight: 500;
    }
    input[type="checkbox"] { width: 16px; height: 16px; cursor: pointer; }
    .actions { display: flex; flex-wrap: wrap; gap: 8px; }
    form > alps-setting-group:last-of-type { margin-block-end: 16px; }
    form .actions { margin-block-end: 36px; }
    .error { color: var(--danger-color, #dc2626); font-size: 13px; margin-block: 0 16px; }
    /* Spaced as the paragraph that said Loading was. */
    alps-loader { margin-block: 1em; }
    bdi { overflow-wrap: anywhere; }
  `]}connectedCallback(){super.connectedCallback(),this.settingsStore?.addEventListener(`change`,this.onAccountChanged),this.i18nStore?.addEventListener(`change`,this.onLanguageChanged),window.addEventListener(`alps-active-user-changed`,this.onAccountChanged),window.addEventListener(`session-cleared`,this.onSessionCleared),window.addEventListener(`user-logged-in`,this.onLogin),this.account=this.currentAccount(),this.load()}disconnectedCallback(){super.disconnectedCallback(),this.settingsStore?.removeEventListener(`change`,this.onAccountChanged),this.i18nStore?.removeEventListener(`change`,this.onLanguageChanged),window.removeEventListener(`alps-active-user-changed`,this.onAccountChanged),window.removeEventListener(`session-cleared`,this.onSessionCleared),window.removeEventListener(`user-logged-in`,this.onLogin),this.submitting&&this.invalidateDAVPages(),this.invalidate(),this.password=``,this.mailPassword=``;let e=this.shadowRoot?.querySelector(`alps-input[name="password"]`);if(e){e.value=``;let t=e.shadowRoot?.querySelector(`input`);t&&(t.value=``)}}t(e,t){return this.i18nStore?.t(e,t)??e}currentAccount(){return this.settingsStore?.getState().loginUsername??d()??``}invalidate(){return this.controller?.abort(),this.controller=null,this.removal=null,++this.generation}current(e){return this.isConnected&&e===this.generation}clear(){this.saved=null,this.server=this.username=this.password=this.error=``,this.useMailCredentials=!0,this.loading=!0,this.submitting=!1,this.mailCredentialsChosenForServer=!1,this.mailCredentialsCleared=!1,this.unreadablePersonal=!1}apply(e){this.unreadablePersonal=!1;let t=e.server||e.default_server?e.use_mail_credentials:!1;this.saved={server:e.server,default_server:e.default_server,use_mail_credentials:t,username:e.username,password_configured:e.password_configured,configured:e.configured,personal_configured:e.personal_configured,can_save:e.can_save},this.server=e.server,this.username=e.username,this.useMailCredentials=t,this.password=``,this.mailPassword=``,this.mailCredentialsChosenForServer=!1,this.mailCredentialsCleared=!1}async request(e,t,n){let r=new AbortController;this.controller=r;let i=setTimeout(()=>r.abort(),25e3);try{let i=await fetch(`/settings/dav/${this.service}`,{method:e,signal:r.signal,credentials:`same-origin`,...e===`DELETE`?{headers:{"X-Requested-With":`XMLHttpRequest`}}:{},...n?{headers:{"Content-Type":`application/json`},body:JSON.stringify(n)}:{}});if(!this.current(t))return null;if(i.status===401)throw window.dispatchEvent(new CustomEvent(`auth-error`)),new g(`dav_session_ended`);let a=await i.json().catch(()=>null);if(!this.current(t))return null;if(!i.ok)throw e===`GET`&&a?.personal_configured===!0&&(this.unreadablePersonal=!0),new g(a?.error??`dav_unavailable`);if(!a||typeof a.server!=`string`||typeof a.default_server!=`string`||typeof a.username!=`string`||typeof a.use_mail_credentials!=`boolean`||typeof a.password_configured!=`boolean`||typeof a.configured!=`boolean`||typeof a.personal_configured!=`boolean`||typeof a.can_save!=`boolean`)throw new g(`dav_unavailable`);return a}finally{clearTimeout(i),this.controller===r&&(this.controller=null)}}errorKey(e){return`settings.dav.${e instanceof g?{dav_invalid_server:`invalidServer`,dav_credentials_required:`credentialsRequired`,dav_password_required:`passwordRequired`,dav_login_key_required:`keyRequired`,dav_auth_failed:`authFailed`,dav_unreachable:`unreachable`,dav_session_ended:`sessionEnded`,dav_mail_password_required:`mailPasswordHint`,dav_mail_password_incorrect:`mailPasswordIncorrect`}[e.code]??`unavailable`:`unavailable`}`}async load(){let e=this.invalidate();this.clear();try{let t=await this.request(`GET`,e);t&&this.current(e)&&this.apply(t)}catch(t){this.current(e)&&(this.error=this.errorKey(t))}finally{this.current(e)&&(this.loading=!1)}}get hasUnsavedChanges(){return!!this.saved&&(this.server.trim()!==this.saved.server||this.useMailCredentials!==this.saved.use_mail_credentials||!this.useMailCredentials&&(this.username.trim()!==this.saved.username||this.password!==``))}discardUnsavedChanges(){this.submitting&&this.invalidateDAVPages(),this.invalidate(),this.saved&&this.apply(this.saved),this.submitting=!1,this.error=``}get needsPassword(){return!this.saved?.password_configured||this.server.trim()!==this.saved.server||this.username.trim()!==this.saved.username}get needsMailPassword(){let e=this.server.trim();return this.useMailCredentials&&e!==``&&!(this.saved?.personal_configured&&this.saved.use_mail_credentials&&this.saved.server===e)}get hasPersonalConnection(){return this.saved?.personal_configured===!0||this.unreadablePersonal}invalidateDAVPages(){window.dispatchEvent(new CustomEvent(`dav-connections-updated`,{detail:{service:this.service}}))}async mutate(e,t){let n=this.invalidate();this.submitting=!0,this.error=``;try{let r=await this.request(e,n,t);if(!r||!this.current(n))return;let i=this.saved,a=e===`PUT`&&!!i&&!(t&&`password`in t)&&r.server===i.server&&r.use_mail_credentials===i.use_mail_credentials&&r.username===i.username&&r.configured===i.configured&&r.personal_configured===i.personal_configured;this.apply(r);let o=e===`PUT`?`settings.dav.saved`:r.default_server?`settings.dav.resetDone`:`settings.dav.removed`;window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{message:this.t(o)}})),window.dispatchEvent(new CustomEvent(`dav-connections-updated`,{detail:{service:this.service,configured:r.configured,...a?{unchanged:!0}:{}}}))}catch(e){if(!this.current(n))return;e instanceof g&&[`dav_invalid_server`,`dav_credentials_required`,`dav_password_required`,`dav_login_key_required`,`dav_auth_failed`,`dav_unreachable`,`dav_session_ended`,`dav_mail_password_required`,`dav_mail_password_incorrect`,`rate_limited`].includes(e.code)||this.invalidateDAVPages(),this.error=this.errorKey(e),this.updateComplete.then(()=>{this.current(n)&&this.shadowRoot?.querySelector(`[role="alert"]`)?.focus()})}finally{this.current(n)&&(this.submitting=!1)}}render(){let t=this.removal;return e`
      ${t?e`
        <ui-confirm
          heading=${this.t(`settings.dav.remove`)}
          message=${this.t(`settings.dav.removeConfirm`)}
          confirmText=${this.t(`settings.dav.remove`)}
          cancelText=${this.t(`general.cancel`)}
          .isDanger=${!0}
          .dismissible=${!0}
          @confirm=${()=>this.confirmRemove(t)}
          @cancel=${()=>{this.removal===t&&(this.removal=null)}}
        ></ui-confirm>
      `:n}
      ${this.loading?e`<alps-loader .text=${this.t(`settings.loading`)}></alps-loader>`:n}
      ${this.error?e`<p class="error" role="alert" tabindex="-1">${this.t(this.error)}</p>`:n}
      ${!this.loading&&!this.saved?e`
        <div class="actions">
          <alps-button variant="normal" ?disabled=${this.submitting} @click=${this.load}>${this.t(`settings.dav.retry`)}</alps-button>
          ${this.unreadablePersonal?e`
            <alps-button class="remove" type="button" variant="danger" ?disabled=${this.submitting} @click=${this.askRemove}>
              ${this.t(`settings.dav.remove`)}
            </alps-button>
          `:n}
        </div>
      `:n}
      ${this.saved?e`
        <form action="/settings/dav/${this.service}" method="post"
          aria-label=${this.t(`settings.dav.${this.service}`)} @submit=${this.save}>
          <alps-setting-group label=${this.t(`settings.dav.server`)} description=${this.t(`settings.dav.serverRequired`)}>
            <alps-input name="server" type="url" icon="globe" label=${this.t(`settings.dav.server`)}
              .value=${this.server} ?required=${!this.saved.default_server} ?disabled=${this.submitting}
              maxlength="2048" autocomplete="url" placeholder="https://dav.example.com/" @input=${this.onInput}
            ></alps-input>
            ${this.saved.default_server?e`
              <span class="hint">${this.t(`settings.dav.defaultServer`)} <bdi dir="ltr">${this.saved.default_server}</bdi></span>
            `:n}
          </alps-setting-group>
          <alps-setting-group label=${this.t(`settings.dav.authentication`)}>
            <label class="checkbox-label">
              <input name="use_mail_credentials" type="checkbox" .checked=${this.useMailCredentials}
                ?disabled=${this.submitting} @change=${this.onCredentialsChanged}>
              ${this.t(`settings.dav.useMailCredentials`)}
            </label>
            ${this.saved.can_save?n:e`<span class="hint">${this.t(`settings.dav.keyRequired`)}</span>`}
            ${this.needsMailPassword?e`
              <alps-input name="mail_password" type="password" icon="key" label=${this.t(`settings.dav.mailPassword`)}
                placeholder=${this.t(`settings.dav.mailPassword`)}
                .value=${this.mailPassword} required ?disabled=${this.submitting} maxlength="4096"
                autocomplete="current-password" @input=${this.onInput}
              ></alps-input>
              <span class="hint mail-password-hint">${this.t(`settings.dav.mailPasswordHint`)}</span>
            `:n}
            ${this.useMailCredentials?n:e`
              <alps-input name="username" type="text" icon="user" label=${this.t(`settings.dav.username`)}
                placeholder=${this.t(`settings.dav.username`)}
                .value=${this.username} required ?disabled=${this.submitting} maxlength="1024"
                autocomplete="section-${this.service} username" @input=${this.onInput}
              ></alps-input>
              <alps-input name="password" type="password" icon="key" label=${this.t(`settings.dav.password`)}
                placeholder=${this.t(`settings.dav.password`)}
                .value=${this.password} ?required=${this.needsPassword} ?disabled=${this.submitting} maxlength="4096"
                autocomplete="section-${this.service} current-password" @input=${this.onInput}
              ></alps-input>
              <span class="hint password-hint">${this.t(this.needsPassword?`settings.dav.enterPassword`:`settings.dav.passwordConfigured`)}</span>
            `}
          </alps-setting-group>
          <div class="actions">
            <alps-button type="submit" variant="primary" ?disabled=${this.submitting} ?spinning=${this.submitting}>
              ${this.t(this.submitting?`settings.dav.saving`:`settings.dav.save`)}
            </alps-button>
            ${this.saved.personal_configured?e`
              <alps-button class="remove" type="button" variant="danger" ?disabled=${this.submitting} @click=${this.askRemove}>
                ${this.t(`settings.dav.remove`)}
              </alps-button>
            `:n}
          </div>
        </form>
      `:n}
    `}};c([i({context:s})],_.prototype,`i18nStore`,void 0),c([i({context:u,subscribe:!0})],_.prototype,`settingsStore`,void 0),c([a()],_.prototype,`saved`,void 0),c([a()],_.prototype,`server`,void 0),c([a()],_.prototype,`useMailCredentials`,void 0),c([a()],_.prototype,`username`,void 0),c([a()],_.prototype,`password`,void 0),c([a()],_.prototype,`mailPassword`,void 0),c([a()],_.prototype,`loading`,void 0),c([a()],_.prototype,`submitting`,void 0),c([a()],_.prototype,`error`,void 0),c([a()],_.prototype,`removal`,void 0),c([a()],_.prototype,`unreadablePersonal`,void 0);var v=class extends _{constructor(...e){super(...e),this.service=`caldav`,this.updatePreferencePickers=()=>this.requestUpdate()}connectedCallback(){super.connectedCallback(),this.settingsStore?.addEventListener(`change`,this.updatePreferencePickers)}disconnectedCallback(){this.settingsStore?.removeEventListener(`change`,this.updatePreferencePickers),super.disconnectedCallback()}render(){let t=this.i18nStore?.t(`calendar.defaultEventDuration`),n=this.i18nStore?.t(`calendar.defaultView`),r=this.i18nStore?.t(`calendar.displayZone`),i=p(this.settingsStore?.getState().calendarDisplayZone),a=Intl.DateTimeFormat().resolvedOptions().timeZone,o=typeof Intl.supportedValuesOf==`function`?Intl.supportedValuesOf(`timeZone`):[],s=[...new Set([`UTC`,a,i,...o].filter(Boolean))].sort(),c=l(this.settingsStore?.getState().calendarEventDuration),u=[...new Set([15,30,45,60,90,120,c])].sort((e,t)=>e-t),d=new Intl.NumberFormat(this.i18nStore?.getIntlLanguage?.(),{style:`unit`,unit:`minute`,unitDisplay:`long`});return e`
      ${super.render()}
      <alps-setting-group label=${n}>
        <alps-select label=${n} .value=${f(this.settingsStore?.getState().calendarDefaultView)}
          .options=${m.map(e=>({value:e,label:this.i18nStore?.t(e===`last-used`?`calendar.lastUsed`:`calendar.${e}`)}))}
          @change=${e=>void this.settingsStore?.updateSettings({calendarDefaultView:f(e.currentTarget.value)})}
        ></alps-select>
      </alps-setting-group>
      <alps-setting-group label=${r}>
        <alps-select label=${r} .value=${i}
          .options=${[{value:``,label:this.i18nStore?.t(`calendar.browserZone`)},...s.map(e=>({value:e,label:e}))]}
          @change=${e=>void this.settingsStore?.updateSettings({calendarDisplayZone:p(e.currentTarget.value)})}
        ></alps-select>
      </alps-setting-group>
      <alps-setting-group label=${t}>
        <alps-select label=${t} .value=${String(c)}
          .options=${u.map(e=>({value:String(e),label:d.format(e)}))}
          @change=${e=>void this.settingsStore?.updateSettings({calendarEventDuration:Number(e.currentTarget.value)})}
        ></alps-select>
      </alps-setting-group>
    `}};v=c([r(`alps-caldav-settings`)],v);var y=class extends _{constructor(...e){super(...e),this.service=`carddav`}};y=c([r(`alps-carddav-settings`)],y);export{v as CalDAVSettings,y as CardDAVSettings,_ as DavConnectionSettings};