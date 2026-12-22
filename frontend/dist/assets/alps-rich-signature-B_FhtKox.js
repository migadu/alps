import{S as e,T as t,b as n,d as r,f as i,h as a,l as o,u as s,y as c}from"./lit-B0-dox5c.js";import{a as l,c as u,o as d}from"./editor-DEVUhqTM.js";import{n as f,t as p}from"./inline-image-view-DBRysZrm.js";import{a as m,n as h,t as g}from"./alps-button-t9JuLKnM.js";import{a as _,s as v}from"./alps-input-DcZ163Rx.js";import{G as y,H as b}from"./index-GA5899oV.js";import{a as x,i as S,r as C,t as w}from"./signature-DdICvdXs.js";function T(e,t){return Math.max(1,Math.min(320,Math.floor(160*e/t)))}async function E(e,t){let n=new Image,r=typeof e==`string`?e:URL.createObjectURL(e);try{n.src=r,await n.decode();let e=n.naturalWidth,i=n.naturalHeight;if(!e||!i)throw Error(`Signature image has invalid dimensions`);let a=document.createElement(`canvas`),o=a.getContext(`2d`);for(let r=Math.min(1,320/e,160/i);r*Math.max(e,i)>=1;r*=.8){a.width=Math.max(1,Math.round(e*r)),a.height=Math.max(1,Math.round(i*r)),o.imageSmoothingQuality=`high`,o.drawImage(n,0,0,a.width,a.height);let s=T(a.width,a.height),c=a.toDataURL(`image/png`);if(c.length<=t)return{src:c,maxWidth:s};if(!o.getImageData(0,0,a.width,a.height).data.some((e,t)=>t%4==3&&e!==255)){let e=a.toDataURL(`image/jpeg`,.9);if(e.length<=t)return{src:e,maxWidth:s}}if(Math.max(a.width,a.height)<=48)break}throw Error(`Signature image exceeds the available space`)}finally{typeof e!=`string`&&URL.revokeObjectURL(r)}}function D(e,t){let n=document.createElement(`template`);n.innerHTML=e;let r=[],i=t.filter(e=>y.includes(e.type));for(let e of n.content.querySelectorAll(`img`)){let t=e.getAttribute(`src`)??``,n=t.slice(0,t.indexOf(`,`)).toLowerCase(),a=i.shift()??(y.some(e=>n===`data:`+e+`;base64`)?t:null);a?r.push([e,a]):e.remove()}for(let e of i){let t=document.createElement(`img`);n.content.append(t),r.push([t,e])}if(r.length)return(async()=>{let e=Math.floor(12288/r.length);for(let[t,n]of r){t.removeAttribute(`srcset`);let{src:r,maxWidth:i}=await E(n,e);t.src=r;let a=w(t);a&&(t.width=Math.min(a,i))}return n.innerHTML})()}var O=u.create({name:`signatureImage`,inline:!0,group:`inline`,atom:!0,addAttributes(){return{src:{parseHTML:()=>null},alt:{default:``},width:{default:null,parseHTML:w}}},parseHTML(){return[{tag:`img[src]`,getAttrs:e=>{let t=e.getAttribute(`src`)??``;return C(t)?{src:t}:!1}}]},addNodeView(){return e=>f(e,e.node.attrs.src,this.options.widthLabel,T)},renderHTML({node:e}){return[`img`,{src:e.attrs.src,alt:e.attrs.alt,width:e.attrs.width}]}}),k=class extends c{constructor(...e){super(...e),this.value=``,this.label=``,this.errorMessage=``,this.link=null}static{this.styles=[h,v,p,t`
    :host { display: block; min-inline-size: 0; }
    .tools, .link { display: flex; flex-wrap: wrap; gap: 4px; margin-block-end: 6px; }
    alps-input { flex: 1 1 160px; min-inline-size: 0; }
    .ProseMirror {
      min-block-size: 100px;
      padding: 8px 12px;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
      line-height: 1.5;
    }
    p { margin: 0; }
    img.ProseMirror-separator { inline-size: 0; block-size: 0; }
    a { color: var(--accent-color); }
  `]}focus(){this.editor?.view.focus()}disconnectedCallback(){this.editor?.destroy(),this.editor=void 0,super.disconnectedCallback()}connectedCallback(){super.connectedCallback(),this.requestUpdate()}updated(e){let t={class:`field`,dir:`auto`,role:`textbox`,"aria-multiline":`true`,"aria-label":this.label,"aria-invalid":String(!!this.errorMessage),...this.errorMessage?{"aria-describedby":`signature-error`}:{}};this.editor?((e.has(`label`)||e.has(`errorMessage`))&&this.editor.setOptions({editorProps:{attributes:t}}),e.has(`value`)&&this.displayed!==this.value&&(this.displayed=this.value,this.editor.commands.setContent(x(this.value),{emitUpdate:!1,parseOptions:{preserveWhitespace:!0}}))):(this.displayed=this.value,this.editor=new d({element:this.renderRoot.querySelector(`.editor`),injectCSS:!1,extensions:[O.configure({widthLabel:this.i18n?.t(`messageComposer.imageWidth`)||`Image width`}),l.configure({heading:!1,blockquote:!1,code:!1,codeBlock:!1,bulletList:!1,orderedList:!1,listItem:!1,listKeymap:!1,horizontalRule:!1,trailingNode:!1,link:{openOnClick:!1,defaultProtocol:`https`,isAllowedUri:S,HTMLAttributes:{target:null,rel:null}}})],content:x(this.value),parseOptions:{preserveWhitespace:!0},editorProps:{attributes:t},onTransaction:()=>this.requestUpdate(),onUpdate:({editor:e})=>{let t=e.getText({blockSeparator:`
`});this.displayed=e.isEmpty?``:{text:t,html:e.getHTML()},this.dispatchEvent(new CustomEvent(`signature-input`,{detail:this.displayed}))},onBlur:()=>this.dispatchEvent(new Event(`signature-blur`))}),this.requestUpdate())}paste(e){let t=e.clipboardData;if(!t)return;let n=D(t.getData(`text/html`),b(t));n&&(e.preventDefault(),e.stopPropagation(),this.insertLogo(n))}pickLogo(){let e=document.createElement(`input`);e.type=`file`,e.accept=y.join(`,`),e.onchange=()=>{let t=D(``,Array.from(e.files??[]));t&&this.insertLogo(t)},e.click()}insertLogo(e){let t=Promise.all([this.pendingImage,this.applyLogo(e)]).then(()=>{this.pendingImage===t&&(this.pendingImage=void 0)});this.pendingImage=t}async applyLogo(e){let t=this.editor;try{let n=await e;if(!t||t.isDestroyed)return;t.view.pasteHTML(n),this.matches(`:focus-within`)&&t.view.focus()}catch{if(!t||t.isDestroyed)return;window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{message:this.i18n.t(`settings.identity.signatureImageFailed`),type:`error`}}))}}toggleLink(){let e=this.link===null;this.link=e?this.editor?.getAttributes(`link`).href??``:null,e&&this.updateComplete.then(()=>{this.renderRoot.querySelector(`.link alps-input`)?.focus()})}applyLink(){let e=this.editor,t=this.link?.trim()??``;if(!e||!S(t))return;let n=e.chain().focus().extendMarkRange(`link`);e.state.selection.empty&&!e.isActive(`link`)?n.insertContent({type:`text`,text:t,marks:[{type:`link`,attrs:{href:t}}]}):n.setLink({href:t}),n.run(),this.link=null}render(){let t=this.editor,r=e=>this.i18n.t(e);return e`
      <div class="tools" @mousedown=${e=>{e.preventDefault()}}>
        ${Object.entries({bold:`textB`,italic:`textItalic`,underline:`textUnderline`}).map(([n,i])=>e`
          <alps-icon-btn icon=${i}
            title=${r(`messageComposer.`+n)} ?active=${t?.isActive(n)} .pressed=${!!t?.isActive(n)}
            @click=${()=>t?.chain().focus().toggleMark(n).run()}></alps-icon-btn>
        `)}
        <alps-icon-btn icon="linkSimple" title=${r(`floatingComposer.insertLink`)} ?active=${t?.isActive(`link`)} .expanded=${this.link!==null}
          @click=${this.toggleLink}></alps-icon-btn>
        <alps-icon-btn icon="image" title=${r(`floatingComposer.insertImage`)} ?disabled=${this.pendingImage}
          @click=${this.pickLogo}></alps-icon-btn>
        ${this.pendingImage?e`<alps-loader .text=${r(`settings.loading`)}></alps-loader>`:n}
      </div>
      ${this.link===null?n:e`
        <div class="link">
          <alps-input type="url" .value=${this.link} label=${r(`floatingComposer.linkUrl`)}
            placeholder=${r(`floatingComposer.linkUrlPlaceholder`)}
            @input=${e=>{this.link=e.target.value}}
            @keydown=${e=>{_(e)||(e.key===`Enter`&&this.applyLink(),e.key===`Escape`&&(e.preventDefault(),this.link=null,this.focus()))}}></alps-input>
          <alps-button ?disabled=${!S(this.link.trim())} @click=${this.applyLink}>${r(`messageComposer.apply`)}</alps-button>
          ${t?.isActive(`link`)?e`
            <alps-button @click=${()=>{t.chain().focus().extendMarkRange(`link`).unsetLink().run(),this.link=null}}>${r(`messageComposer.remove`)}</alps-button>
          `:n}
        </div>
      `}
      <div class="editor" @paste=${this.paste}></div>
      ${this.errorMessage?e`<p id="signature-error" class="field-error" role="alert">${this.errorMessage}</p>`:n}
    `}};g([a({context:m})],k.prototype,`i18n`,void 0),g([r({attribute:!1})],k.prototype,`value`,void 0),g([r()],k.prototype,`label`,void 0),g([r()],k.prototype,`errorMessage`,void 0),g([s()],k.prototype,`link`,void 0),g([s()],k.prototype,`pendingImage`,void 0),g([o({capture:!0})],k.prototype,`paste`,null),k=g([i(`alps-rich-signature`)],k);export{k as AlpsRichSignature};