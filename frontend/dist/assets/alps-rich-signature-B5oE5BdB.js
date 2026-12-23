import{S as e,T as t,b as n,d as r,f as i,h as a,l as o,u as s,y as c}from"./lit-B0-dox5c.js";import{a as l,c as u,l as d,o as f}from"./editor-ESere1C-.js";import{n as p,t as m}from"./inline-image-view-DBRysZrm.js";import{a as h,n as g,t as _}from"./alps-button-ikKL13Jn.js";import{a as v}from"./alps-input-PEllE8MA.js";import{t as y}from"./field-styles-BbJBiBdj.js";import{G as b,H as x}from"./index-BG9byKfm.js";import{i as S,n as C}from"./signature-images-DD00qPTe.js";import{a as w,d as T,f as E,m as D,o as O,p as k,s as A}from"./signature-xPoi89T4.js";var j=u.create({name:`signatureImage`,inline:!0,group:`inline`,atom:!0,addAttributes(){return{src:{parseHTML:()=>null},alt:{default:``},width:{default:null,parseHTML:w}}},parseHTML(){return[{tag:`img[src]`,getAttrs:e=>{let t=e.getAttribute(`src`)??``;return T(t)?{src:t}:!1}}]},addNodeView(){return e=>p(e,e.node.attrs.src,this.options.widthLabel,C)},renderHTML({node:e}){return[`img`,{src:e.attrs.src,alt:e.attrs.alt,width:e.attrs.width}]}}),M=class extends c{constructor(...e){super(...e),this.value=``,this.label=``,this.errorMessage=``,this.link=null}static{this.styles=[g,y,m,t`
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
  `]}focus(){this.editor?.view.focus()}disconnectedCallback(){this.editor?.destroy(),this.editor=void 0,super.disconnectedCallback()}connectedCallback(){super.connectedCallback(),this.requestUpdate()}updated(e){let t={class:`field`,dir:`auto`,role:`textbox`,"aria-multiline":`true`,"aria-label":this.label,"aria-invalid":String(!!this.errorMessage),...this.errorMessage?{"aria-describedby":`signature-error`}:{}};this.editor?((e.has(`label`)||e.has(`errorMessage`))&&this.editor.setOptions({editorProps:{attributes:t}}),e.has(`value`)&&!A(this.displayed??``,this.value)&&(this.displayed=this.value,this.editor.commands.setContent(k(this.value),{emitUpdate:!1,parseOptions:{preserveWhitespace:!0}}))):(this.displayed=this.value,this.editor=new f({element:this.renderRoot.querySelector(`.editor`),injectCSS:!1,extensions:[j.configure({widthLabel:this.i18n?.t(`messageComposer.imageWidth`)||`Image width`}),l.configure({heading:!1,blockquote:!1,code:!1,codeBlock:!1,bulletList:!1,orderedList:!1,listItem:!1,listKeymap:!1,horizontalRule:!1,trailingNode:!1,link:{openOnClick:!1,defaultProtocol:`https`,isAllowedUri:E,HTMLAttributes:{target:null,rel:null}}})],content:k(this.value),parseOptions:{preserveWhitespace:!0},editorProps:{attributes:t},onTransaction:()=>this.requestUpdate(),onUpdate:({editor:e})=>{let t=e.getText({blockSeparator:`
`});this.displayed=e.isEmpty?``:{text:t,html:e.getHTML()},this.dispatchEvent(new CustomEvent(`signature-input`,{detail:this.displayed}))},onBlur:()=>this.dispatchEvent(new Event(`signature-blur`))}),this.requestUpdate())}get used(){return D(this.displayed??``)}paste(e){let t=e.clipboardData;if(!t)return;let n=t.getData(`text/plain`),r=O(n),i=r?n:t.getData(`text/html`),a=S(i,r?[]:x(t),this.used);(r||a.layout||a.scaled)&&(e.preventDefault(),e.stopPropagation(),r||a.layout?this.openSource(a.scaled??i):a.scaled&&this.insertLogo(a.scaled))}openSource(e){this.track(async t=>{let n=await e;if(t.isDestroyed)return;let{doc:r,selection:i,schema:a}=t.state,o=(e,t)=>{let n=r.cut(e,t);return n.textContent||n.content.size>2?d(n.content,a):``};this.dispatchEvent(new CustomEvent(`signature-source`,{detail:o(0,i.from)+n+o(i.to,r.content.size)}))})}pickLogo(){let e=document.createElement(`input`);e.type=`file`,e.accept=b.join(`,`),e.onchange=()=>{let{scaled:t}=S(``,Array.from(e.files??[]),this.used);t&&this.insertLogo(t)},e.click()}insertLogo(e){this.track(async t=>{let n=await e;t.isDestroyed||(t.view.pasteHTML(n),this.matches(`:focus-within`)&&t.view.focus())})}track(e){let t=this.editor;if(!t)return;let n=Promise.all([this.pendingImage,e(t).catch(()=>{t.isDestroyed||window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{message:this.i18n.t(`settings.identity.signatureImageFailed`),type:`error`}}))})]).then(()=>{this.pendingImage===n&&(this.pendingImage=void 0)});this.pendingImage=n}toggleLink(){let e=this.link===null;this.link=e?this.editor?.getAttributes(`link`).href??``:null,e&&this.updateComplete.then(()=>{this.renderRoot.querySelector(`.link alps-input`)?.focus()})}applyLink(){let e=this.editor,t=this.link?.trim()??``;if(!e||!E(t))return;let n=e.chain().focus().extendMarkRange(`link`);e.state.selection.empty&&!e.isActive(`link`)?n.insertContent({type:`text`,text:t,marks:[{type:`link`,attrs:{href:t}}]}):n.setLink({href:t}),n.run(),this.link=null}render(){let t=this.editor,r=e=>this.i18n.t(e);return e`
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
            @keydown=${e=>{v(e)||(e.key===`Enter`&&this.applyLink(),e.key===`Escape`&&(e.preventDefault(),this.link=null,this.focus()))}}></alps-input>
          <alps-button ?disabled=${!E(this.link.trim())} @click=${this.applyLink}>${r(`messageComposer.apply`)}</alps-button>
          ${t?.isActive(`link`)?e`
            <alps-button @click=${()=>{t.chain().focus().extendMarkRange(`link`).unsetLink().run(),this.link=null}}>${r(`messageComposer.remove`)}</alps-button>
          `:n}
        </div>
      `}
      <div class="editor" @paste=${this.paste}></div>
      ${this.errorMessage?e`<p id="signature-error" class="field-error" role="alert">${this.errorMessage}</p>`:n}
    `}};_([a({context:h})],M.prototype,`i18n`,void 0),_([r({attribute:!1})],M.prototype,`value`,void 0),_([r()],M.prototype,`label`,void 0),_([r()],M.prototype,`errorMessage`,void 0),_([s()],M.prototype,`link`,void 0),_([s()],M.prototype,`pendingImage`,void 0),_([o({capture:!0})],M.prototype,`paste`,null),M=_([i(`alps-rich-signature`)],M);export{M as AlpsRichSignature};