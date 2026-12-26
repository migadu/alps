const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["assets/openpgp-7ptK92FR.js","assets/rolldown-runtime-XKyaHtl9.js"])))=>i.map(i=>d[i]);
import{S as e,T as t,b as n,d as r,f as i,h as a,u as o,y as s}from"./lit-B0-dox5c.js";import{a as c,s as l,t as u}from"./alps-loader-Dxa_nA33.js";import{j as d}from"./settings-store-DJkLMfWg.js";import"./index-BKeHQhy2.js";var f=class extends s{constructor(...e){super(...e),this.value=``,this.fingerprint=null}static{this.styles=t`
    :host {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      min-block-size: 30px;
    }
    .fingerprint {
      white-space: normal;
    }
    .as-written {
      min-inline-size: 0;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
    alps-icon-btn {
      flex: none;
      color: var(--text-muted, #6b7280);
    }
  `}willUpdate(e){e.has(`value`)&&(this.fingerprint=null,this.read(this.value))}async read(e){let t=``;try{t=(await(await l(()=>import(`./openpgp-7ptK92FR.js`).then(e=>e.t),__vite__mapDeps([0,1]))).readKey({armoredKey:e})).getFingerprint()}catch{}e===this.value&&(this.fingerprint=t)}async copy(){let e;try{await navigator.clipboard.writeText(this.value),e={message:this.i18nStore?.t(`originalMessage.copied`),duration:3e3}}catch{e={message:this.i18nStore?.t(`originalMessage.copyFailed`),type:`error`,duration:3e3}}window.dispatchEvent(new CustomEvent(`show-toast`,{detail:e}))}render(){return e`
      ${this.fingerprint?e`<span class="fingerprint">${d(this.fingerprint)}</span>`:e`<span class="as-written">${this.fingerprint===null?n:this.value}</span>`}
      <alps-icon-btn icon="copy" title=${this.i18nStore?.t(`originalMessage.copyClipboard`)??``} @click=${this.copy}></alps-icon-btn>
    `}};u([a({context:c})],f.prototype,`i18nStore`,void 0),u([r({attribute:!1})],f.prototype,`value`,void 0),u([o()],f.prototype,`fingerprint`,void 0),f=u([i(`alps-public-key`)],f);