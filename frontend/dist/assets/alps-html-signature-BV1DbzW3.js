import{S as e,T as t,b as n,d as r,f as i,h as a,u as o,y as s}from"./lit-B0-dox5c.js";import{a as c,n as l,t as u}from"./alps-button-b9P2kwEt.js";import{m as d}from"./settings-store-CB_nsdzM.js";import{G as f,g as p}from"./index-Bso4CG7O.js";import{c as m,f as h,n as g,o as _,r as v,u as y,y as b}from"./signature-D3tgs8iL.js";import{i as x,r as S,t as C}from"./signature-images-7DCwFFZ9.js";import"./alps-textarea-CXWXbSLf.js";async function w(e){let t=new Uint8Array(await e.arrayBuffer()),n;n=t.length>=3&&t[0]===239&&t[1]===187&&t[2]===191?`utf-8`:t.length>=2&&t[0]===255&&t[1]===254?`utf-16le`:t.length>=2&&t[0]===254&&t[1]===255?`utf-16be`:/charset\s*=\s*["']?\s*([\w-]+)/i.exec(new TextDecoder(`latin1`).decode(t.subarray(0,4096)))?.[1];try{return new TextDecoder(n??`utf-8`).decode(t)}catch{return new TextDecoder().decode(t)}}var T=class extends s{constructor(...e){super(...e),this.value=``,this.label=``,this.errorMessage=``,this.source=``,this.preview=``,this.imagesLeftOut=!1,this.images=new Set,this.tried=new Set,this.edited=()=>{this.commit();let e=C(this.source).filter(e=>!this.images.has(e)&&!this.tried.has(e));e.length&&(e.forEach(e=>this.tried.add(e)),this.track(this.scale(S(this.source,e))))},this.insertFile=async([e])=>{let t=await w(e);this.isConnected&&this.insert(g(t,e=>e||null))},this.insertImage=async e=>{try{let t=await x(``,e).scaled??``;if(!this.isConnected)return;C(t).forEach(e=>this.images.add(e)),this.insert(t)}catch{if(!this.isConnected)return;window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{message:this.i18n.t(`settings.identity.signatureImageFailed`),type:`error`}}))}},this.showPreview=e=>{let t=e.target;t.style.height=``,p(t,!!d().themeIframeContent)}}static{this.styles=[l,t`
    :host { display: block; min-inline-size: 0; --textarea-min-height: 160px; }
    .tools { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-block-end: 6px; }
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
  `]}focus(){this.renderRoot.querySelector(`alps-textarea`)?.focus()}disconnectPreviewObserver(){this.renderRoot.querySelector(`iframe`)?._ro?.disconnect()}setPreview(e){!e&&this.preview&&this.disconnectPreviewObserver(),this.preview=e}disconnectedCallback(){clearTimeout(this.previewTimer),this.disconnectPreviewObserver(),super.disconnectedCallback()}willUpdate(e){!e.has(`value`)||this.displayed!==void 0&&_(this.value,this.displayed)||(this.displayed=this.value,this.source=typeof this.value==`string`?h(this.value):this.value.html,this.images=new Set(C(this.source).filter(y)),clearTimeout(this.previewTimer),this.setPreview(this.clean()))}clean(){return this.imagesLeftOut=!1,g(this.source,e=>v(e)||this.images.has(e)?e:(this.imagesLeftOut||=!!e,null))}commit(){this.source=this.area.value;let e=this.clean();this.displayed=m(e),clearTimeout(this.previewTimer),this.previewTimer=setTimeout(()=>{this.setPreview(e)},300),this.dispatchEvent(new CustomEvent(`signature-input`,{detail:this.displayed}))}get area(){return this.renderRoot.querySelector(`alps-textarea`).shadowRoot.querySelector(`textarea`)}track(e){let t=Promise.all([this.pendingImage,e]).then(()=>{this.pendingImage===t&&(this.pendingImage=void 0)});this.pendingImage=t}async scale(e){let t=await e;if(this.isConnected){for(let[e,n]of t){if(!n)continue;this.images.add(n);let t=this.area;for(let r=t.value.indexOf(e);r>=0;r=t.value.indexOf(e,r+n.length))t.setRangeText(n,r,r+e.length,`preserve`)}this.commit()}}insert(e){this.area.setRangeText(e,this.area.selectionStart,this.area.selectionEnd,`end`),this.edited()}pick(e,t){let n=document.createElement(`input`);n.type=`file`,n.accept=e,n.onchange=()=>{let e=Array.from(n.files??[]);e.length&&this.track(t(e))},n.click()}render(){let t=e=>this.i18n.t(e);return e`
      <div class="tools">
        <alps-button icon="fileCode" @click=${()=>this.pick(`.html,.htm,text/html`,this.insertFile)}>${t(`settings.identity.signatureInsertFile`)}</alps-button>
        <alps-button icon="image" ?disabled=${this.pendingImage}
          @click=${()=>this.pick(f.join(`,`),this.insertImage)}>${t(`floatingComposer.insertImage`)}</alps-button>
        ${this.pendingImage?e`<alps-loader .text=${t(`settings.loading`)}></alps-loader>`:n}
      </div>
      <alps-textarea code input-dir="ltr" label=${this.label} .value=${this.source} .errorMessage=${this.errorMessage}
        @input=${this.edited}
        @change=${()=>this.dispatchEvent(new Event(`signature-blur`))}></alps-textarea>
      <p class="note">${t(`settings.identity.signatureHtmlDesc`)}</p>
      ${this.imagesLeftOut?e`<p class="note left-out" role="status">${t(`settings.identity.signatureImagesLeftOut`)}</p>`:n}
      ${this.preview?e`
        <p class="caption">${t(`attachment.preview`)}</p>
        <div class="preview">
          <iframe title=${t(`attachment.preview`)}
            sandbox="allow-popups allow-popups-to-escape-sandbox allow-same-origin"
            .srcdoc=${b(this.preview,{mailbox:``,messageUid:``,allowRemoteResources:!0,flush:!0})}
            @load=${this.showPreview}></iframe>
        </div>
      `:n}
    `}};u([a({context:c})],T.prototype,`i18n`,void 0),u([r({attribute:!1})],T.prototype,`value`,void 0),u([r()],T.prototype,`label`,void 0),u([r()],T.prototype,`errorMessage`,void 0),u([o()],T.prototype,`pendingImage`,void 0),u([o()],T.prototype,`source`,void 0),u([o()],T.prototype,`preview`,void 0),u([o()],T.prototype,`imagesLeftOut`,void 0),T=u([i(`alps-html-signature`)],T);export{T as AlpsHtmlSignature,w as readHtmlFile};