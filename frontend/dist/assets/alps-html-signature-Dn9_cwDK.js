import{S as e,T as t,b as n,d as r,f as i,h as a,u as o,y as s}from"./lit-B0-dox5c.js";import{a as c,n as l,t as u}from"./alps-loader-tqdABaX6.js";import{m as d}from"./settings-store-CoSBF4H7.js";import{t as f}from"./field-styles-BbJBiBdj.js";import{d as p,i as m,l as h,m as g,p as _,r as v,s as y,x as b}from"./signature-UiasmKTB.js";import{g as x}from"./index-DQ29e37r.js";import{a as S,n as C,o as w,r as T,s as E,t as D}from"./signature-tools-UBJC787f.js";import"./alps-textarea-DRIyanxS.js";var O=class extends s{constructor(...e){super(...e),this.value=``,this.label=``,this.errorMessage=``,this.sourceOpen=!1,this.imagesLeftOut=!1,this.source=``,this.preview=``,this.images=new Set,this.tried=new Set,this.justOpened=!1,this.edited=()=>{this.commit();let e=T(this.source).filter(e=>!this.images.has(e)&&!this.tried.has(e));e.length&&(e.forEach(e=>this.tried.add(e)),this.track(this.scale(S(this.source,e))))},this.insertFile=async([e])=>{let t=await w(e);this.isConnected&&this.insert(t)},this.insertImage=async e=>{try{let t=await E(``,e,g(h(this.source))).scaled??``;if(!this.isConnected)return;T(t).forEach(e=>this.images.add(e)),this.insert(t)}catch{if(!this.isConnected)return;window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{message:this.i18n.t(`settings.identity.signatureImageFailed`),type:`error`}}))}},this.showPreview=e=>{let t=e.target;t.style.height=``,x(t,!!d().themeIframeContent)}}static{this.styles=[l,f,C,t`
    :host { display: block; min-inline-size: 0; --textarea-min-height: 160px; }
    .note, .caption { margin-block: 6px 0; color: var(--text-muted); font-size: 13px; }
    .caption { margin-block-start: 12px; }
    .preview {
      margin-block-start: 6px;
      padding: 8px 12px;
      border: 1px solid var(--border-color);
      border-radius: var(--input-radius, 6px);
      background: var(--bg-primary);
    }
    /* Measured from nothing: a frame's document is never shorter than the frame. */
    iframe { display: block; inline-size: 100%; block-size: 1px; border: none; }
  `]}focus(){if(!this.sourceOpen)return this.renderRoot.querySelector(`.source-toggle`)?.focus();let e=this.renderRoot.querySelector(`alps-textarea`);e&&e.updateComplete.then(()=>{if(!this.isConnected)return;let t=this.area;this.justOpened&&t&&t.setSelectionRange(0,0),this.justOpened=!1,e.focus()})}disconnectPreviewObserver(){this.renderRoot.querySelector(`iframe`)?._ro?.disconnect()}setPreview(e){!e&&this.preview&&this.disconnectPreviewObserver(),this.preview=e}disconnectedCallback(){clearTimeout(this.previewTimer),this.disconnectPreviewObserver(),super.disconnectedCallback()}willUpdate(e){e.has(`sourceOpen`)&&(this.justOpened=this.sourceOpen),!e.has(`value`)||this.displayed!==void 0&&y(this.value,this.displayed)||(this.displayed=this.value,this.source=typeof this.value==`string`?_(this.value):this.value.html,this.images=new Set(T(this.source).filter(p)),clearTimeout(this.previewTimer),this.setPreview(this.clean()))}clean(){return this.imagesLeftOut=!1,v(this.source,e=>m(e)||this.images.has(e)?e:(this.imagesLeftOut||=!!e,null))}commit(){this.source=this.area.value;let e=this.clean();this.displayed=h(e),clearTimeout(this.previewTimer),this.previewTimer=setTimeout(()=>{this.setPreview(e)},300),this.dispatchEvent(new CustomEvent(`signature-input`,{detail:this.displayed}))}get area(){return this.renderRoot.querySelector(`alps-textarea`).shadowRoot.querySelector(`textarea`)}track(e){let t=Promise.all([this.pendingImage,e]).then(()=>{this.pendingImage===t&&(this.pendingImage=void 0)});this.pendingImage=t}async scale(e){let t=await e;if(this.isConnected){for(let[e,n]of t){if(!n)continue;this.images.add(n);let t=this.area;for(let r=t.value.indexOf(e);r>=0;r=t.value.indexOf(e,r+n.length))t.setRangeText(n,r,r+e.length,`preserve`)}this.commit()}}insert(e){let{value:t,selectionStart:n,selectionEnd:r}=this.area,[i,a]=this.sourceOpen?[n,r]:[t.length,t.length];this.area.setRangeText(e,i,a,`end`),this.edited()}render(){let t=e=>this.i18n.t(e);return e`
      ${D(this,{t,insertImage:this.sourceOpen?e=>this.track(this.insertImage(e)):void 0,insertFile:e=>this.track(this.insertFile(e)),sourceOpen:this.sourceOpen,empty:!this.source,pending:!!this.pendingImage})}
      <div class="source" ?hidden=${!this.sourceOpen}>
        <alps-textarea code input-dir="ltr" label=${this.label} .value=${this.source} .errorMessage=${this.errorMessage}
          @input=${this.edited}
          @change=${()=>this.dispatchEvent(new Event(`signature-blur`))}></alps-textarea>
        <p class="note">${t(`settings.identity.signatureHtmlDesc`)}</p>
      </div>
      ${this.preview?e`
        ${this.sourceOpen?e`<p class="caption">${t(`attachment.preview`)}</p>`:n}
        <div class="preview">
          <iframe title=${t(`attachment.preview`)}
            sandbox="allow-popups allow-popups-to-escape-sandbox allow-same-origin"
            .srcdoc=${b(this.preview,{mailbox:``,messageUid:``,allowRemoteResources:!0,flush:!0})}
            @load=${this.showPreview}></iframe>
        </div>
      `:n}
      ${this.sourceOpen?n:e`
        <p class="note">${t(`settings.identity.signatureLayoutDesc`)}</p>
        ${this.errorMessage?e`<p class="field-error" role="alert">${this.errorMessage}</p>`:n}
      `}
    `}};u([a({context:c})],O.prototype,`i18n`,void 0),u([r({attribute:!1})],O.prototype,`value`,void 0),u([r()],O.prototype,`label`,void 0),u([r()],O.prototype,`errorMessage`,void 0),u([r({type:Boolean})],O.prototype,`sourceOpen`,void 0),u([o()],O.prototype,`pendingImage`,void 0),u([o()],O.prototype,`source`,void 0),u([o()],O.prototype,`preview`,void 0),O=u([i(`alps-html-signature`)],O);export{O as AlpsHtmlSignature};