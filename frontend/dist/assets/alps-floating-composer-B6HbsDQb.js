import{S as e,T as t,b as n,c as r,d as i,f as a,h as o,l as s,n as c,r as l,u,x as d,y as f}from"./lit-B0-dox5c.js";import{$ as p,A as m,B as h,C as ee,D as te,E as ne,F as g,G as _,H as v,I as y,J as b,K as re,L as ie,M as ae,N as x,O as oe,P as se,Q as S,R as ce,U as le,V as ue,W as de,X as fe,Y as pe,Z as me,_ as he,at as ge,et as _e,g as ve,h as ye,j as be,k as xe,m as Se,nt as Ce,q as we,rt as C,tt as w,v as T,z as Te}from"./index-B8gRHVrH.js";import{C as Ee,T as E,b as De,d as Oe,f as ke,g as Ae,h as D,m as O,p as k,y as je}from"./settings-store-BLBit-X_.js";import"./alps-address-input-ifWyjQae.js";import{_ as Me,a as Ne,b as Pe,c as A,d as Fe,f as Ie,g as Le,h as Re,i as ze,l as Be,m as Ve,n as He,p as Ue,r as We,s as Ge,t as Ke,v as qe,y as Je}from"./editor-CIvQYt-t.js";import{J as j,a as Ye,n as Xe,t as M,x as N}from"./alps-loader-BF3wDTYW.js";import{a as P}from"./alps-input-DwZo-F5j.js";import"./alps-button-CcLwQumD.js";import{A as Ze,C as Qe,D as $e,E as et,M as tt,O as nt,S as rt,T as it,a as at,b as F,g as ot,i as st,j as ct,k as lt,n as I,r as ut,v as L,x as dt}from"./signature-BjfZc6_V.js";import{n as ft,t as pt}from"./inline-image-view-DBRysZrm.js";import"./ui-confirm-dkcSrM72.js";import{t as mt}from"./emoji-DEpkJxIb.js";import{i as R}from"./plugin-registry-DaCKdhBz.js";var z=`data-alps-quote-slot`,ht=`<div ${z}=""></div>`,gt=new WeakMap;function B(e){let t=gt.get(e);return t===void 0&&(t=e.type.name===W.name?ot(e.attrs.html).replace(/^--(?:\n|$)/,e=>e===`--`?``:`-- 
`):ye(e.attrs.html),gt.set(e,t)),t}var V=e=>e.type.name===U.name||e.type.name===W.name,_t=new WeakMap,H=Be.create({name:`inlineImage`,inline:!0,group:`inline`,atom:!0,draggable:!0,addAttributes(){return{cid:{parseHTML:()=>null},alt:{default:``},width:{default:null,parseHTML:e=>at(e,9999)}}},parseHTML(){return[{tag:`img[src]`,getAttrs:e=>{let t=L(e.getAttribute(`src`)||``);return t&&this.options.source(t)?{cid:t}:!1}}]},renderHTML({node:e}){return[`img`,{src:`cid:`+e.attrs.cid,alt:e.attrs.alt,width:e.attrs.width,style:`max-width: 100%; height: auto;`}]},addNodeView(){return e=>ft(e,this.options.source(e.node.attrs.cid),this.options.widthLabel)}});function vt(e,t){let n=new Set(t),r=e.tr;return e.doc.descendants((e,i)=>{if(e.type.name===H.name&&n.has(e.attrs.cid)){let t=r.mapping.map(i);r.delete(t,t+e.nodeSize)}if(!V(e)||_t.get(e)===t)return;let a=et(e.attrs.html,n);a===e.attrs.html?_t.set(e,t):r.setNodeMarkup(r.mapping.map(i),void 0,{...e.attrs,html:a})}),r}var U=Be.create({name:`quotedMessage`,group:`block`,atom:!0,draggable:!1,priority:1e3,addOptions(){return{themed:()=>!0,inlineImages:()=>({mailbox:``,messageUid:``}),source:()=>void 0,discarded:()=>[],title:`Quote`}},addAttributes(){return{html:{default:``,rendered:!1,parseHTML:()=>null}}},parseHTML(){return[{tag:`div[${he}]`,getAttrs:e=>{let t=Qe(e.outerHTML);return t?{html:t}:!1}}]},renderHTML(){return[`div`,{[z]:``}]},renderText({node:e}){return B(e)},addKeyboardShortcuts(){let e=e=>()=>{let{state:t}=this.editor,{selection:n}=t;if(!(n instanceof qe)||!n.$cursor)return!1;let r=n.$cursor;if(e===`after`){if(r.parentOffset<r.parent.content.size)return!1;let e=r.after();return t.doc.nodeAt(e)?.type===this.type&&this.editor.commands.setNodeSelection(e)}if(r.parentOffset>0)return!1;let i=t.doc.resolve(r.before()).nodeBefore;return i?.type===this.type&&this.editor.commands.setNodeSelection(r.before()-i.nodeSize)};return{Backspace:e(`before`),"Mod-Backspace":e(`before`),"Shift-Backspace":e(`before`),Delete:e(`after`),"Mod-Delete":e(`after`)}},addProseMirrorPlugins(){let e=Pe.fromSchema(this.editor.schema),t=e=>St(e.attrs.html),n=new Pe({...e.nodes,[this.name]:t,[W.name]:t},e.marks);return[new Le({key:new Me(this.name),props:{clipboardSerializer:n,transformPastedHTML:Ct},appendTransaction:(e,t,n)=>{let r=this.options.discarded();if(!r.length||!e.some(e=>e.docChanged))return null;let i=vt(n,r);return i.docChanged?i.setMeta(`addToHistory`,!1):null}})]},addNodeView(){let{themed:e,inlineImages:t,source:n,title:r}=this.options;return({node:i})=>{let{inlineParts:a,release:o}=yt(i.attrs.html,n);return bt(`quoted-message`,r,e(),rt(i.attrs.html,{...t(),inlineParts:a,allowRemoteResources:!1}),o)}}});function yt(e,t){let n=new Map;for(let r of F(e)){let e=t(r);e instanceof File?n.set(r,URL.createObjectURL(e)):e?.startsWith(`data:`)&&n.set(r,e)}return{inlineParts:n,release:()=>n.forEach(e=>URL.revokeObjectURL(e))}}function bt(t,n,r,i,a){let o=document.createElement(`div`);return o.className=`held-block ${t}`,o.contentEditable=`false`,d(e`<iframe
    title=${n}
    sandbox="allow-same-origin"
    tabindex="-1"
    .srcdoc=${i}
    @load=${e=>{let t=e.target;ve(t,r),xt(t,o)}}
  ></iframe>`,o),{dom:o,ignoreMutation:()=>!0,destroy:()=>{let e=o.querySelector(`iframe`);e?._ro?.disconnect(),e?._widthRo?.disconnect(),a()}}}var W=U.extend({name:`signatureBlock`,parseHTML(){return[{tag:`div[${I}]`,getAttrs:e=>{let t=ut(e.innerHTML,e=>st(e)||L(e)?e:null);return t?{html:`<div class="alps-signature" ${I}="">${t}</div>`}:!1}}]},addProseMirrorPlugins:()=>[],addNodeView(){let{themed:e,source:t,title:n}=this.options;return({node:r})=>{let i=[],{inlineParts:a,release:o}=yt(r.attrs.html,t),s=ut(r.attrs.html,e=>{let n=L(e);if(!n)return st(e)?e:null;if(a.has(n))return a.get(n);let r=t(n);return typeof r==`string`?(i.push(r),r):null});return bt(`signature-block`,n,e(),rt(s,{mailbox:``,messageUid:``,allowRemoteResources:!0,partUrls:i,flush:!0}),o)}}});function xt(e,t){let n=e.contentDocument;if(!n?.body)return;e._widthRo?.disconnect();let r=()=>{e.style.width=`100%`;let r=Math.max(n.documentElement?.scrollWidth||0,n.body?.scrollWidth||0);r>t.clientWidth&&(e.style.width=`${Math.ceil(r)}px`)};r();let i=new ResizeObserver(r);i.observe(n.body),i.observe(t),e._widthRo=i}function St(e){let t=new DOMParser().parseFromString(e,`text/html`),n=t.createElement(`div`);for(;t.body.firstChild;)n.appendChild(t.body.firstChild);return n}function Ct(e){let t=[he,I,z];if(!t.some(t=>e.includes(t)))return e;let n=new DOMParser().parseFromString(e,`text/html`);for(let e of n.querySelectorAll(t.map(e=>`[${e}]`).join()))for(let n of t)e.removeAttribute(n);return n.body.innerHTML}function G(e){let t=e.getHTML();if(/<(?:blockquote|ul|ol)\b|margin-inline-start\s*:/.test(t)){let e=new DOMParser().parseFromString(t,`text/html`).body;nt(e,!0);let n=lt();for(let t of e.querySelectorAll(`[style]`)){let e=t.style.marginInlineStart;if(!e)continue;let r=n(t)===`rtl`?`margin-right`:`margin-left`;t.style.removeProperty(`margin-inline-start`),t.style.setProperty(r,e)}t=e.innerHTML}if(!t.includes(ht))return t;let n=[];return e.state.doc.descendants(e=>(V(e)&&n.push(e.attrs.html),!0)),t.split(ht).reduce((e,t,r)=>e+(r?n[r-1]??``:``)+t,``)}function K(e,t,n=!1){let r=new DOMParser().parseFromString(t,`text/html`).body,i=Je.fromSchema(e).parse(r,{preserveWhitespace:n}).toJSON(),a=(e,t)=>{let n=e.attrs?.dir??t;e.attrs?.dir===null&&(n===`ltr`||n===`rtl`)&&(e.attrs.dir=n),e.content?.forEach(e=>a(e,n))};return a(i),i}function wt(e){let t=lt()(e)===`rtl`?`right`:`left`,n=[`margin-inline-start`,`margin-${t}`,`margin-${t===`right`?`left`:`right`}`];for(let r of n){let n=parseInt(e.style.getPropertyValue(r),10)||0;if(n)return{property:r,value:n,side:t}}return{property:``,value:0,side:t}}function q(e){return e.replace(/\r\n?/g,`
`).split(`

`).map(e=>`<p>${e.split(`
`).map(dt).join(`<br>`)}</p>`).join(``)}var Tt=A.create({name:`quoteBar`,addGlobalAttributes(){return[{types:[`blockquote`],attributes:{class:{default:null,parseHTML:e=>e.getAttribute(`class`),renderHTML:e=>e.class?{class:e.class}:{}},style:{default:null,parseHTML:e=>{let t=tt(e);if(!t)return null;let n=wt(e);if(!n.value)return it(t)||null;let r=e.ownerDocument.createElement(`div`);r.style.cssText=t;let i=e.classList.contains(`gmail_quote`)?`0.8ex`:`0px`;return r.style.setProperty(n.property,i),it(r.style.cssText)||null},renderHTML:e=>e.style?{style:e.style}:{}}}}]}}),Et=A.create({name:`fontSize`,addOptions(){return{types:[`textStyle`]}},addGlobalAttributes(){return[{types:this.options.types,attributes:{fontSize:{default:null,parseHTML:e=>e.style.fontSize?.replace(/['"]+/g,``),renderHTML:e=>e.fontSize?{style:`font-size: ${e.fontSize}`}:{}}}}]},addCommands(){return{setFontSize:e=>({chain:t})=>t().setMark(`textStyle`,{fontSize:e}).run(),unsetFontSize:()=>({chain:e})=>e().setMark(`textStyle`,{fontSize:null}).removeEmptyTextStyle().run()}}}),Dt=A.create({name:`messageTextDirection`,addGlobalAttributes(){return[{types:[`paragraph`,`heading`,`blockquote`,`listItem`,`bulletList`,`orderedList`],attributes:{dir:{default:null,parseHTML:e=>{for(let t=e;t;t=t.parentElement){let e=ct(t);if(e)return e}return null},renderHTML:e=>({dir:e.dir||`auto`})}}}]},addProseMirrorPlugins(){let e=new Me(`messageDirection`);function t(e){let t=Ze(e=>({text:e.isText?e.text:void 0,direction:e.attrs.dir,children:e.content.content})),n=[];return e.descendants((e,r)=>{if([`blockquote`,`listItem`,`bulletList`,`orderedList`].includes(e.type.name)&&e.attrs.dir!==`ltr`&&e.attrs.dir!==`rtl`){let i=t(e);i&&n.push(Ue.node(r,r+e.nodeSize,{[$e]:i,style:`direction: ${i}`}))}}),{decorations:Ve.create(e,n),direction:t(e)??`ltr`}}return[new Le({key:e,appendTransaction:(e,t,n)=>{if(!e.some(e=>e.docChanged))return null;let r=null,i=(e,t,a)=>{let o=e.attrs.dir??a;e.attrs.dir===null&&(o===`ltr`||o===`rtl`)&&(r??=n.tr,r.setNodeMarkup(t,void 0,{...e.attrs,dir:o})),e.forEach((e,n)=>i(e,t+1+n,o))};return i(n.doc,-1),r},state:{init:(e,n)=>t(n.doc),apply:(e,n)=>e.docChanged?t(e.doc):n},props:{decorations:t=>e.getState(t)?.decorations,attributes:t=>({style:`direction: ${e.getState(t)?.direction??`ltr`}`})}})]}}),Ot=A.create({name:`indent`,addOptions(){return{types:[`paragraph`,`heading`,`blockquote`],minIndent:0,maxIndent:240,step:40}},addGlobalAttributes(){return[{types:this.options.types,attributes:{indent:{default:0,parseHTML:e=>wt(e).value,renderHTML:e=>e.indent?{style:`margin-inline-start: ${e.indent}px`}:{}}}}]},addCommands(){return{indent:()=>({tr:e,state:t,dispatch:n,editor:r})=>{if(r.can().sinkListItem(`listItem`))return r.chain().sinkListItem(`listItem`).run();let i=!1;return t.doc.nodesBetween(t.selection.from,t.selection.to,(t,r)=>{if(this.options.types.includes(t.type.name)){let a=t.attrs.indent||0;a<this.options.maxIndent&&(n&&e.setNodeMarkup(r,null,{...t.attrs,indent:a+this.options.step}),i=!0)}}),i},outdent:()=>({tr:e,state:t,dispatch:n,editor:r})=>{if(r.can().liftListItem(`listItem`))return r.chain().liftListItem(`listItem`).run();let i=!1;return t.doc.nodesBetween(t.selection.from,t.selection.to,(t,r)=>{if(this.options.types.includes(t.type.name)){let a=t.attrs.indent||0;a>this.options.minIndent&&(n&&e.setNodeMarkup(r,null,{...t.attrs,indent:Math.max(this.options.minIndent,a-this.options.step)}),i=!0)}}),i}}}}),J=class extends f{constructor(...e){super(...e),this.isSending=!1,this.text=``,this.htmlText=``,this.format=`text`,this.initialText=``,this.syncedText=null,this.discardedInlineIds=[],this.imageSource=()=>void 0,this.attachments=[],this.bubbleMenuState=`view`,this.activeLinkUrl=``,this.activeLinkText=``,this.replyInputRef=c(),this.editorContainerRef=c(),this.bubbleMenuRef=c(),this._handleI18nChange=()=>{this.requestUpdate()},this._handleSettingsChange=()=>{let e=this._themed();this.shadowRoot?.querySelectorAll(`.held-block iframe`).forEach(t=>{Se(t,e)})}}focusEditor(e=!1){this.format===`html`&&this.editor&&!this.editor.isDestroyed?(this.editor.commands.focus(e?null:`start`),this.editor.view.focus()):this.replyInputRef.value&&(this.replyInputRef.value.focus(),e||this.replyInputRef.value.setSelectionRange(0,0))}hasSelection(){if(this.format===`html`&&this.editor&&!this.editor.isDestroyed){let{selection:e}=this.editor.state;return!e.empty&&!(e instanceof Re)}let e=this.replyInputRef.value;return e?e.selectionStart!==e.selectionEnd:!1}getSelectionText(){if(this.format===`html`&&this.editor&&!this.editor.isDestroyed){if(this.editor.state.selection.empty)return``;let{from:e,to:t}=this.editor.state.selection;return this.editor.state.doc.textBetween(e,t,` `)}let e=this.replyInputRef.value;return e?e.value.substring(e.selectionStart,e.selectionEnd):``}getActiveLink(){return this.format===`html`&&this.editor&&!this.editor.isDestroyed&&this.editor.isActive(`link`)&&this.editor.getAttributes(`link`).href||null}_getLinkDetails(){if(!this.editor||this.editor.isDestroyed||!this.editor.isActive(`link`))return{url:``,text:``,range:null};let e=this.editor.getAttributes(`link`).href||``,t=Fe(this.editor.state.selection.$from,this.editor.schema.marks.link),n=``;return t&&(n=this.editor.state.doc.textBetween(t.from,t.to,` `)),{url:e,text:n,range:t}}_enterEditMode(){let e=this._getLinkDetails();this.activeLinkUrl=e.url,this.activeLinkText=e.text,this.bubbleMenuState=`edit`}_applyBubbleLink(e){e.preventDefault();let t=this.shadowRoot?.querySelector(`#bubbleUrl`),n=this.shadowRoot?.querySelector(`#bubbleText`),r=t?.value||``,i=n?.value||``;if(!r||!this.editor||this.editor.isDestroyed)return;let a=this._getLinkDetails();a.range&&(i===a.text?this.editor.chain().focus().setLink({href:r}).run():this.editor.chain().focus().setTextSelection({from:a.range.from,to:a.range.to}).insertContent(i).setTextSelection({from:a.range.from,to:a.range.from+i.length}).setLink({href:r}).run()),this.bubbleMenuState=`view`}get messageText(){return this.text}get messageHtml(){return this.htmlText}getAttachments(){return this.attachments}connectedCallback(){super.connectedCallback(),this.updateComplete.then(()=>{this.isConnected&&(this.i18nStore?.addEventListener(`change`,this._handleI18nChange),this.settingsStore?.addEventListener(`change`,this._handleSettingsChange))})}firstUpdated(){this.initEditor()}disconnectedCallback(){super.disconnectedCallback(),this.i18nStore?.removeEventListener(`change`,this._handleI18nChange),this.settingsStore?.removeEventListener(`change`,this._handleSettingsChange),this.editor?.destroy()}_themed(){return this.settingsStore?.getState().themeIframeContent??!!O().themeIframeContent}updated(e){if(e.has(`discardedInlineIds`)&&this.editor&&this.discardedInlineIds.length){let e=vt(this.editor.state,this.discardedInlineIds);e.docChanged&&(this.editor.view.dispatch(e.setMeta(`preventUpdate`,!0).setMeta(`addToHistory`,!1)),this.htmlText=G(this.editor))}if(e.has(`isSending`)&&this.editor&&this.editor.setEditable(!this.isSending,!1),e.has(`format`)){let t=e.get(`format`);if(t===`text`&&this.format===`html`){let e=this.syncedText;this.syncedText=null;let t=e!==null&&this.text===e;this.editor&&!t&&this._rewriteAroundBlocks(e)||(this.editor&&!t&&this.editor.getText()!==this.text?(this.editor.commands.setContent(K(this.editor.schema,q(this.text),!0)),this.htmlText=G(this.editor)):this.editor&&!this.htmlText&&(this.htmlText=G(this.editor),this.dispatchEvent(new CustomEvent(`text-changed`,{detail:{text:this.text,html:this.htmlText},bubbles:!0,composed:!0}))))}else t===`html`&&this.format===`text`&&this.editor&&(this.text=this.editor.getText(),this.syncedText=this.text,this.dispatchEvent(new CustomEvent(`text-changed`,{detail:{text:this.text,html:this.htmlText},bubbles:!0,composed:!0})))}}_rewriteAroundBlocks(e){let t=this.editor;if(!t||!e)return!1;let n=(e,t,n)=>{for(let r=e.indexOf(t,n);r>=0;r=e.indexOf(t,r+1)){let n=r+t.length;if((!r||e[r-1]===`
`)&&(n===e.length||e[n]===`
`))return r}return-1},r=[],i=0;t.state.doc.forEach((t,a)=>{if(!V(t))return;let o=t.type.name===U.name,s=o?B(t).split(`
`).map(e=>e.trim()).find(Boolean):B(t),c=s?o?e.indexOf(s,i):n(e,s,i):-1;c<0||(i=c+s.length,r.push({at:a,size:t.nodeSize,start:c,end:i,quote:o}))}),r.forEach((t,n)=>{t.quote&&(t.end=r[n+1]?.start??e.length)});let a=[],o={doc:0,synced:0,text:0};for(let{at:t,size:i,start:s,end:c,quote:l}of r){let r=e.slice(s,c),u=l?c<e.length?this.text.indexOf(r,o.text):this.text.endsWith(r)&&this.text.length-r.length>=o.text?this.text.length-r.length:-1:n(this.text,r,o.text);u<0||(a.push({doc:[o.doc,t],was:e.slice(o.synced,s),now:this.text.slice(o.text,u)}),o={doc:t+i,synced:c,text:u+r.length})}if(!a.length)return!1;a.push({doc:[o.doc,t.state.doc.content.size],was:e.slice(o.synced),now:this.text.slice(o.text)});let s=t.chain();for(let{doc:[e,n],was:r,now:i}of a.reverse()){if(r===i)continue;e<n&&s.deleteRange({from:e,to:n});let a=e?i.replace(/^\n/,``):i;a&&s.insertContentAt(e,K(t.schema,q(a),!0).content??[])}return s.run(),!0}initEditor(){if(!this.editorContainerRef.value)return;let e=[Ne.configure({link:{openOnClick:!1}}),ze.configure({types:[`heading`,`paragraph`]}),We,He,Et,Dt,Ot,Tt,H.configure({source:e=>this.imageSource(e),widthLabel:this.i18nStore?.t(`messageComposer.imageWidth`)||`Image width`}),U.configure({themed:()=>this._themed(),inlineImages:()=>({mailbox:this.quoteSource?.mailbox??``,messageUid:this.quoteSource?.uid??``,messageStructure:this.quoteSource?.structure}),source:e=>this.imageSource(e),discarded:()=>this.discardedInlineIds,title:this.i18nStore?.t(`messageComposer.quote`)||`Quote`}),W.configure({themed:()=>this._themed(),source:e=>this.imageSource(e),title:this.i18nStore?.t(`settings.identity.signature`)||`Signature`}),Ke.configure({element:this.bubbleMenuRef.value,options:{placement:`bottom`},shouldShow:({editor:e})=>this.bubbleMenuState===`edit`||e.isActive(`link`)})],t=!this.htmlText,n=this.htmlText||q(this.text);this.editor=new Ge({element:this.editorContainerRef.value,extensions:e,content:K(Ie(e),n,t),editorProps:{attributes:{dir:`auto`}},injectCSS:!1,onUpdate:({editor:e,transaction:t})=>{this.format===`html`&&(this.htmlText=G(e),this.text=e.getText(),this.dispatchEvent(new CustomEvent(`text-changed`,{detail:{text:this.text,html:this.htmlText,...!t.docChanged&&{initial:!0}},bubbles:!0,composed:!0})))},onTransaction:({editor:e})=>{!e.isActive(`link`)&&this.bubbleMenuState===`edit`&&(this.bubbleMenuState=`view`),this.requestUpdate()}}),this.editor.setEditable(!this.isSending,!1),this.format!==`html`&&(t||this.text===this.initialText)&&(this.syncedText=this.text),t&&this.format===`html`&&this.text.trim()&&(this.htmlText=G(this.editor),this.dispatchEvent(new CustomEvent(`text-changed`,{detail:{text:this.text,html:this.htmlText,initial:!0},bubbles:!0,composed:!0}))),this.requestUpdate()}clear(){this.replyInputRef.value&&(this.replyInputRef.value.value=``),this.text=``,this.htmlText=``,this.editor&&!this.editor.isDestroyed&&this.editor.commands.clearContent(),this.attachments=[],this.dispatchEvent(new CustomEvent(`text-changed`,{detail:{text:``,html:``},bubbles:!0,composed:!0}))}insertFormatting(e,t=``){if(this.format===`html`&&this.editor&&!this.editor.isDestroyed){e===`**`?this.editor.chain().focus().toggleBold().run():e===`*`&&this.editor.chain().focus().toggleItalic().run();return}let n=this.replyInputRef.value;if(!n)return;let r=n.selectionStart,i=n.selectionEnd,a=n.value,o=a.substring(r,i);if(o.startsWith(e)&&o.endsWith(t)&&o.length>=e.length+t.length){let a=o.substring(e.length,o.length-t.length);n.setRangeText(a,r,i,`select`)}else r>=e.length&&a.substring(r-e.length,r)===e&&i+t.length<=a.length&&a.substring(i,i+t.length)===t?n.setRangeText(o,r-e.length,i+t.length,`select`):(n.setRangeText(e+o+t,r,i,`select`),r===i&&(n.selectionStart=r+e.length,n.selectionEnd=r+e.length));this.text=n.value,this.editor&&!this.editor.isDestroyed&&(this.htmlText=G(this.editor)),this.dispatchEvent(new CustomEvent(`text-changed`,{detail:{text:this.text,html:this.htmlText},bubbles:!0,composed:!0})),n.focus()}leaveSelectedNode(){let e=this.editor;if(!e||e.isDestroyed)return;let{selection:t,doc:n}=e.state;if(!(t instanceof Re))return;let r=t.to;t.node.isInline?e.commands.setTextSelection(r):n.resolve(r).nodeAfter?.isTextblock?e.commands.setTextSelection(r+1):e.chain().insertContentAt(r,{type:`paragraph`}).setTextSelection(r+1).run()}insertImage(e,t,n){let r=this.editor;if(!r||r.isDestroyed||this.format!==`html`)return;let i=n&&r.view.posAtCoords({left:n.clientX,top:n.clientY});i?r.commands.setTextSelection(i.pos):this.leaveSelectedNode(),r.chain().focus().insertContent({type:H.name,attrs:{cid:e,alt:t}}).run()}insertEmoji(e){if(this.format===`html`&&this.editor&&!this.editor.isDestroyed)this.leaveSelectedNode(),this.editor.chain().focus().insertContent(e).run();else{let t=this.replyInputRef.value;if(!t)return;let n=t.selectionStart,r=t.selectionEnd;t.setRangeText(e,n,r,`end`),this.text=t.value,this.editor&&!this.editor.isDestroyed&&(this.htmlText=G(this.editor)),this.dispatchEvent(new CustomEvent(`text-changed`,{detail:{text:this.text,html:this.htmlText},bubbles:!0,composed:!0})),t.focus()}}_handleInput(e){this.text=e.target.value,this.dispatchEvent(new CustomEvent(`text-changed`,{detail:{text:this.text,html:this.htmlText},bubbles:!0,composed:!0}))}static{this.styles=[Xe,ee,pt,t`
    :host {
      display: flex;
      flex-direction: column;
      height: 100%;
      width: 100%;
      min-height: 0;
    }

    .compose-area {
      flex: 1;
      display: flex;
      flex-direction: column;
      position: relative;
      min-height: 0;
    }

    .formatting-toolbar {
      display: flex;
      align-items: center;
      gap: 4px;
      padding: 8px 16px;
      border-bottom: 1px solid var(--border-color);
      background-color: var(--bg-primary);
      flex-wrap: wrap;
    }

    /* Opened by the text colour button before it, and never seen itself. */
    .formatting-toolbar .color-input {
      visibility: hidden;
      position: absolute;
      width: 0;
      height: 0;
    }

    .formatting-toolbar .divider {
      width: 1px;
      height: 20px;
      background-color: var(--border-color);
      margin: 0 4px;
    }

    .reply-box {
      flex: 1;
      width: 100%;
      padding: 12px 16px;
      border: none;
      resize: none;
      font-family: inherit;
      font-size: 14px;
      color: var(--text-color);
      outline: none;
      box-sizing: border-box;
      background: transparent;
    }

    .editor-container {
      flex: 1;
      display: flex;
      flex-direction: column;
      overflow-y: auto;
      padding: 12px 16px;
      font-family: inherit;
      font-size: 14px;
      color: var(--text-color);
      min-height: 0;
    }

    .editor-container .ProseMirror {
      flex: 1;
      outline: none;
      white-space: pre-wrap;
    }

    .editor-container:focus-within {
      outline: 2px solid var(--accent-color, #005A9E);
      outline-offset: -2px;
    }

    .editor-container .ProseMirror p {
      margin: 0 0 1em 0;
    }

    .editor-container .ProseMirror a {
      color: var(--accent-color);
      cursor: pointer;
    }

    /* Logical sides, so a right-to-left list or quote has its markers and
       its bar on the right. */
    .editor-container .ProseMirror ul,
    .editor-container .ProseMirror ol {
      margin: 0 0 1em 0;
      padding-inline-start: 1.5em;
    }

    .editor-container .ProseMirror blockquote {
      border-inline-start: 3px solid var(--border-color, #e5e7eb);
      margin: 0 0 1em 0;
      padding-inline-start: 1em;
      color: var(--text-muted, #6b7280);
    }

    /* The editor's own rules, which it injects into document.head and this
       shadow root never sees (injectCSS is off). A selected node hides the
       native selection, or its tint paints over the quote frame; a gap cursor
       has no caret without its rule; the separator is an editor-internal image.
       The gap cursor's bar is steady where the editor's blinks: the blink is an
       infinite animation, and a still bar reads as a caret. */
    .editor-container .ProseMirror [contenteditable="false"] {
      white-space: normal;
    }

    .editor-container .ProseMirror img.ProseMirror-separator {
      display: inline !important;
      border: none !important;
      margin: 0 !important;
      width: 0 !important;
      height: 0 !important;
    }

    .editor-container .ProseMirror-gapcursor {
      display: none;
      pointer-events: none;
      position: absolute;
      margin: 0;
    }

    .editor-container .ProseMirror-gapcursor:after {
      content: "";
      display: block;
      position: absolute;
      top: -2px;
      width: 20px;
      border-top: 1px solid currentColor;
    }

    .editor-container .ProseMirror-hideselection *::selection {
      background: transparent;
    }

    .editor-container .ProseMirror-hideselection * {
      caret-color: transparent;
    }

    .editor-container .ProseMirror-focused .ProseMirror-gapcursor {
      display: block;
    }

    .editor-container .ProseMirror .held-block {
      margin: 0 0 1em 0;
      /* A quote wider than the composer scrolls here, not inside the frame,
         which takes no pointer events. See fitQuoteWidth. */
      overflow-x: auto;
    }

    .editor-container .ProseMirror .held-block iframe {
      display: block;
      min-width: 100%;
      border: none;
      /* Clicks land on the block instead, so it can be selected and deleted. */
      pointer-events: none;
    }

    /* Measured from nothing: a frame's document is never shorter than the
       frame, and a signature is often shorter than a frame starts out. */
    .editor-container .ProseMirror .signature-block iframe {
      block-size: 1px;
    }

    .editor-container .ProseMirror .held-block.ProseMirror-selectednode {
      outline: 2px solid var(--accent-color);
    }

    .bubble-menu-container {
      visibility: hidden;
      opacity: 0;
      z-index: 50000;
      transition: opacity 0.2s, visibility 0.2s;
      position: absolute;
    }

    .bubble-menu-wrapper {
      background: var(--bg-primary, #ffffff);
      border: var(--raised-border-width, 1px) solid var(--raised-border-color, var(--border-color, #e5e7eb));
      border-radius: var(--raised-radius, 6px);
      box-shadow: var(--raised-shadow, rgba(95, 95, 95, 0.15) 0 4px 12px 0px);
      padding: 8px 12px;
      display: flex;
      flex-direction: column;
      gap: 8px;
      font-size: 13px;
      min-width: 200px;
    }

    .bubble-menu-wrapper .bubble-view {
      display: flex;
      align-items: center;
      gap: 8px;
      color: var(--text-primary);
    }

    .bubble-menu-wrapper .bubble-view a {
      color: var(--accent-color, #005A9E);
      text-decoration: none;
      max-width: 150px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      display: inline-block;
      vertical-align: bottom;
    }

    .bubble-menu-wrapper .bubble-view a:hover {
      text-decoration: underline;
    }

    .bubble-menu-wrapper .divider {
      color: var(--border-color);
    }

    .bubble-menu-wrapper .bubble-btn {
      background: none;
      border: none;
      padding: 0;
      font-size: 13px;
      color: var(--accent-color, #005A9E);
      cursor: pointer;
    }

    .bubble-menu-wrapper .bubble-btn:hover {
      text-decoration: underline;
    }

    .bubble-menu-wrapper .bubble-edit {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .bubble-menu-wrapper .field-row {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    .bubble-menu-wrapper .field-row label {
      font-size: 12px;
      font-weight: 500;
      color: var(--text-primary);
    }

    .bubble-menu-wrapper .field-row input {
      width: 100%;
      box-sizing: border-box;
      padding: 6px 8px;
      border: 1px solid var(--border-color);
      border-radius: var(--radius-sm, 4px);
      font-family: inherit;
      font-size: 13px;
    }

    .bubble-menu-wrapper .bubble-actions {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
      margin-top: 4px;
    }

    .hidden {
      display: none !important;
    }

    .mobile-only {
      display: none !important;
    }

    @media (max-width: 768px) {
      .desktop-only {
        display: none !important;
      }
      .mobile-only {
        display: flex !important;
      }
    }
  `]}renderFormattingToolbar(){if(!this.editor||this.format!==`html`)return``;let t=this.editor.getAttributes(`textStyle`).fontSize||`14px`,n=`textAlignLeft`,r=this.editor.isActive({textAlign:`center`}),i=this.editor.isActive({textAlign:`right`}),a=!r&&!i;return r&&(n=`textAlignCenter`),i&&(n=`textAlignRight`),e`
      <div class="formatting-toolbar">
        <alps-popup align="start" class="size-popup">
          <alps-icon-btn slot="trigger" title=${this.i18nStore?.t(`messageComposer.fontSize`)} icon="textSize"></alps-icon-btn>
          <button class="dropdown-item ${t===`10px`?`active`:``}" @click=${()=>this.editor?.chain().focus().setFontSize(`10px`).run()}>${this.i18nStore?.t(`messageComposer.small`)}</button>
          <button class="dropdown-item ${t===`14px`?`active`:``}" @click=${()=>this.editor?.chain().focus().setFontSize(`14px`).run()}>${this.i18nStore?.t(`messageComposer.normal`)}</button>
          <button class="dropdown-item ${t===`18px`?`active`:``}" @click=${()=>this.editor?.chain().focus().setFontSize(`18px`).run()}>${this.i18nStore?.t(`messageComposer.large`)}</button>
          <button class="dropdown-item ${t===`24px`?`active`:``}" @click=${()=>this.editor?.chain().focus().setFontSize(`24px`).run()}>${this.i18nStore?.t(`messageComposer.huge`)}</button>
        </alps-popup>

        <div class="divider"></div>

        <alps-icon-btn ?active=${this.editor.isActive(`bold`)} @click=${()=>this.editor?.chain().focus().toggleBold().run()} title=${this.i18nStore?.t(`messageComposer.bold`)} icon="textB"></alps-icon-btn>
        <alps-icon-btn ?active=${this.editor.isActive(`italic`)} @click=${()=>this.editor?.chain().focus().toggleItalic().run()} title=${this.i18nStore?.t(`messageComposer.italic`)} icon="textItalic"></alps-icon-btn>
        <alps-icon-btn ?active=${this.editor.isActive(`underline`)} @click=${()=>this.editor?.chain().focus().toggleUnderline().run()} title=${this.i18nStore?.t(`messageComposer.underline`)} icon="textUnderline"></alps-icon-btn>
        
        <alps-icon-btn 
          title=${this.i18nStore?.t(`messageComposer.textColor`)} 
          icon="textAUnderline" 
          @click=${e=>{let t=e.currentTarget.nextElementSibling;t&&t.click()}}>
        </alps-icon-btn>
        <input type="color" class="color-input"
          .value=${this.editor.getAttributes(`textStyle`).color||`#000000`}
          @input=${e=>this.editor?.chain().focus().setColor(e.target.value).run()} />

        <div class="divider"></div>

        <alps-popup align="start" class="align-popup">
          <alps-icon-btn slot="trigger" title=${this.i18nStore?.t(`messageComposer.align`)} icon="${n}"></alps-icon-btn>
          <button class="dropdown-item ${a?`active`:``}" @click=${()=>this.editor?.chain().focus().setTextAlign(`left`).run()}>
            ${N(`textAlignLeft`)} <span class="item-text">${this.i18nStore?.t(`messageComposer.left`)}</span>
          </button>
          <button class="dropdown-item ${r?`active`:``}" @click=${()=>this.editor?.chain().focus().setTextAlign(`center`).run()}>
            ${N(`textAlignCenter`)} <span class="item-text">${this.i18nStore?.t(`messageComposer.center`)}</span>
          </button>
          <button class="dropdown-item ${i?`active`:``}" @click=${()=>this.editor?.chain().focus().setTextAlign(`right`).run()}>
            ${N(`textAlignRight`)} <span class="item-text">${this.i18nStore?.t(`messageComposer.right`)}</span>
          </button>
        </alps-popup>

        <div class="divider"></div>

        <alps-icon-btn class="desktop-only" ?active=${this.editor.isActive(`orderedList`)} @click=${()=>this.editor?.chain().focus().toggleOrderedList().run()} title=${this.i18nStore?.t(`messageComposer.numberedList`)} icon="listNumbers"></alps-icon-btn>
        <alps-icon-btn ?active=${this.editor.isActive(`bulletList`)} @click=${()=>this.editor?.chain().focus().toggleBulletList().run()} title=${this.i18nStore?.t(`messageComposer.bulletedList`)} icon="listBullets"></alps-icon-btn>
        <alps-icon-btn @click=${()=>this.editor?.chain().focus().indent().run()} title=${this.i18nStore?.t(`messageComposer.indentMore`)} icon="textIndent"></alps-icon-btn>
        <alps-icon-btn class="desktop-only" @click=${()=>this.editor?.chain().focus().outdent().run()} title=${this.i18nStore?.t(`messageComposer.indentLess`)} icon="textOutdent"></alps-icon-btn>
        
        <div class="divider"></div>
        <alps-popup align="end" class="more-formatting-popup">
          <alps-icon-btn slot="trigger" title=${this.i18nStore?.t(`messageComposer.moreFormatting`)} icon="dotsThreeVertical"></alps-icon-btn>
          <button class="dropdown-item" @click=${()=>this.editor?.chain().focus().undo().run()}>
            ${N(`arrowUUpLeft`)} ${this.i18nStore?.t(`messageComposer.undo`)}
          </button>
          <button class="dropdown-item" @click=${()=>this.editor?.chain().focus().redo().run()}>
            ${N(`arrowUUpRight`)} ${this.i18nStore?.t(`messageComposer.redo`)}
          </button>
          <div class="dropdown-divider mobile-only"></div>
          <button class="dropdown-item mobile-only ${this.editor.isActive(`orderedList`)?`active`:``}" @click=${()=>this.editor?.chain().focus().toggleOrderedList().run()}>
            ${N(`listNumbers`)} ${this.i18nStore?.t(`messageComposer.numberedList`)}
          </button>
          <button class="dropdown-item mobile-only" @click=${()=>this.editor?.chain().focus().outdent().run()}>
            ${N(`textOutdent`)} ${this.i18nStore?.t(`messageComposer.indentLess`)}
          </button>
          <div class="dropdown-divider"></div>
          <button class="dropdown-item ${this.editor.isActive(`blockquote`)?`active`:``}" @click=${()=>this.editor?.chain().focus().toggleBlockquote().run()}>
            ${N(`textQuote`)} ${this.i18nStore?.t(`messageComposer.quote`)}
          </button>
          <button class="dropdown-item ${this.editor.isActive(`strike`)?`active`:``}" @click=${()=>this.editor?.chain().focus().toggleStrike().run()}>
            ${N(`textStrikethrough`)} ${this.i18nStore?.t(`messageComposer.strikethrough`)}
          </button>
          <div class="dropdown-divider"></div>
          <button class="dropdown-item" @click=${()=>this.editor?.chain().focus().clearNodes().unsetAllMarks().run()}>
            ${N(`textClearFormat`)} ${this.i18nStore?.t(`messageComposer.clearFormatting`)}
          </button>
        </alps-popup>
      </div>
    `}render(){return e`
      <div class="compose-area">
        ${this.renderFormattingToolbar()}
        <div class="editor-container ${this.format===`html`?``:`hidden`}" ${l(this.editorContainerRef)}></div>
        
        <!-- Bubble Menu Container -->
        <div class="bubble-menu-container" ${l(this.bubbleMenuRef)} 
             @mousedown=${e=>e.stopPropagation()} 
             @mouseup=${e=>e.stopPropagation()} 
             @click=${e=>e.stopPropagation()} 
             @touchstart=${e=>e.stopPropagation()} 
             @touchend=${e=>e.stopPropagation()}
             @pointerdown=${e=>e.stopPropagation()}
             @pointerup=${e=>e.stopPropagation()}>
          <div class="bubble-menu-wrapper">
            ${this.bubbleMenuState===`view`?e`
              <div class="bubble-view" @mousedown=${e=>e.preventDefault()}>
                <span class="link-label">${this.i18nStore?.t(`messageComposer.goToLink`)} <a href="${this._getLinkDetails().url}" target="_blank">${this._getLinkDetails().url}</a></span>
                <span class="divider">|</span>
                <button class="bubble-btn" @click=${e=>{e.preventDefault(),this._enterEditMode()}}>${this.i18nStore?.t(`messageComposer.change`)}</button>
                <span class="divider">|</span>
                <button class="bubble-btn" @click=${e=>{e.preventDefault(),this.editor?.chain().focus().unsetLink().run()}}>${this.i18nStore?.t(`messageComposer.remove`)}</button>
              </div>
            `:e`
              <div class="bubble-edit">
                <div class="field-row">
                  <label for="bubble-text">${this.i18nStore?.t(`messageComposer.text`)}</label>
                  <alps-input id="bubble-text" inputId="bubbleText" label=${this.i18nStore?.t(`messageComposer.text`)} .value=${this.activeLinkText} @keydown=${e=>{e.key===`Enter`&&!P(e)&&this._applyBubbleLink(e),e.stopPropagation()}}></alps-input>
                </div>
                <div class="field-row">
                  <label for="bubble-link">${this.i18nStore?.t(`messageComposer.link`)}</label>
                  <alps-input type="url" id="bubble-link" inputId="bubbleUrl" label=${this.i18nStore?.t(`messageComposer.link`)} .value=${this.activeLinkUrl} @keydown=${e=>{e.key===`Enter`&&!P(e)&&this._applyBubbleLink(e),e.stopPropagation()}}></alps-input>
                </div>
                <div class="bubble-actions">
                  <alps-button variant="text" @click=${e=>{e.preventDefault(),this.bubbleMenuState=`view`}}>${this.i18nStore?.t(`general.cancel`)}</alps-button>
                  <alps-button variant="normal" @click=${this._applyBubbleLink}>${this.i18nStore?.t(`messageComposer.apply`)}</alps-button>
                </div>
              </div>
            `}
          </div>
        </div>
        <textarea
          dir="auto"
          ${l(this.replyInputRef)}
          class="reply-box ${this.format===`html`?`hidden`:``}"
          placeholder=${this.i18nStore?.t(`messageComposer.writeMessage`)}
          ?disabled=${this.isSending}
          .value=${this.text}
          @input=${this._handleInput}
        ></textarea>
      </div>
    `}};M([o({context:Ye})],J.prototype,`i18nStore`,void 0),M([i({type:Boolean})],J.prototype,`isSending`,void 0),M([i({type:String})],J.prototype,`text`,void 0),M([i({type:String})],J.prototype,`htmlText`,void 0),M([i({type:String})],J.prototype,`format`,void 0),M([i({attribute:!1})],J.prototype,`initialText`,void 0),M([i({attribute:!1})],J.prototype,`discardedInlineIds`,void 0),M([i({attribute:!1})],J.prototype,`imageSource`,void 0),M([u()],J.prototype,`attachments`,void 0),M([u()],J.prototype,`bubbleMenuState`,void 0),M([u()],J.prototype,`activeLinkUrl`,void 0),M([u()],J.prototype,`activeLinkText`,void 0),M([i({attribute:!1})],J.prototype,`quoteSource`,void 0),M([o({context:D})],J.prototype,`settingsStore`,void 0),J=M([a(`alps-message-composer`)],J),mt();var Y=class extends f{constructor(...e){super(...e),this.position=`bottom`}static{this.styles=t`
    :host {
      display: inline-block;
    }

    .selector-container {
      display: flex;
      flex-direction: column;
      width: 320px;
      height: 400px;
    }

    unicode-emoji-picker {
      width: 100%;
      height: 100%;
      --fill-color: var(--bg-primary, #ffffff);
      --text-color: var(--text-primary, #111827);
      box-shadow: none;
      border-radius: 0;
      
      /* Theme mappings */
      --tabs-border-color: var(--border-color, #e5e7eb);
      --tab-fill-color-hover: var(--hover-color, #f3f4f6);
      --content-scrollbar-thumb-fill-color: var(--border-color, #e5e7eb);
      --content-scrollbar-thumb-fill-color-hover: var(--text-muted, #6b7280);
      --tab-active-marker-color: var(--accent-color, #005A9E);
      --title-bar-fill-color: var(--bg-primary, #ffffff);
      --search-input-border-color: var(--border-color, #e5e7eb);
      --search-input-border-color-hover: var(--accent-color, #005A9E);
      --emoji-border-color-hover: var(--hover-color, #f3f4f6);
      
      font-size: 16px;
    }

    /* Target specific parts of the picker to hide the top/bottom borders that popup might have */
  `}_handleEmojiPick(e){let t=e.detail.emoji;this.popup&&this.popup.close(),this.dispatchEvent(new CustomEvent(`emoji-selected`,{detail:{emoji:t},bubbles:!0,composed:!0}))}_handlePopupToggle(){}render(){return e`
      <alps-popup align="start" position="${this.position}" @click=${this._handlePopupToggle}>
        <slot name="trigger" slot="trigger"></slot>
        <div class="selector-container" @click=${e=>e.stopPropagation()}>
          <unicode-emoji-picker
            tabs-position="top"
            @emoji-pick=${this._handleEmojiPick}
          ></unicode-emoji-picker>
        </div>
      </alps-popup>
    `}};M([i({type:String})],Y.prototype,`position`,void 0),M([r(`alps-popup`)],Y.prototype,`popup`,void 0),Y=M([a(`alps-emoji-selector-popup`)],Y);var X=5e3,Z=`:custom:`,kt=`data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2296%22%20height%3D%2264%22%3E%3Crect%20x%3D%221%22%20y%3D%221%22%20width%3D%2294%22%20height%3D%2262%22%20rx%3D%226%22%20fill%3D%22none%22%20stroke%3D%22%23888%22%20stroke-width%3D%222%22%20stroke-dasharray%3D%226%205%22%2F%3E%3C%2Fsvg%3E`;function Q(e){if(e.text?.trim())return!0;if(e.format!==`html`||!e.html||!e.attachments?.length)return!1;let t=F(e.html);return e.attachments.some(e=>e.inline&&t.has(e.contentId))}var $=class extends f{constructor(...e){super(...e),this.index=0,this.totalOpen=1,this.totalMinimized=0,this.openIndex=0,this.minimizedIndex=0,this.showCc=!1,this.showBcc=!1,this.typedRecipient=!1,this.showDiscardConfirm=!1,this.windowWidth=window.innerWidth,this.windowHeight=window.innerHeight,this.isSaving=!1,this.isDragOver=!1,this.trayHeight=0,this.autoSaveTimer=null,this.savingPromise=null,this.storedDraft=null,this.saveRefusalSaid=!1,this.discarding=!1,this.closedUploads=new Set,this.reopeningForUploadFailure=!1,this.undoSendTimer=null,this.cancelUndoSend=null,this._handleI18nChange=()=>{this.requestUpdate()},this._handleSettingsChange=()=>{this.requestUpdate()},this._handleStoreChange=()=>{let e=this.composeStore.getComposer(this.instance.id);e?.isSaving&&!this.isSaving&&(this.storedDraft=null),this.instance.closing&&!e?.closing&&!this.reopeningForUploadFailure&&this.closedUploads.clear(),e&&e!==this.instance&&(this.instance=e)},this._handleFocusRequest=e=>{e.detail.id===this.instance.id&&this._returnToEditor()},this._handleWindowDragOver=()=>{this.isDragOver&&=!1},this._handleWindowDragLeave=e=>{e.relatedTarget===null&&this.isDragOver&&(this.isDragOver=!1)},this._handleGlobalDropHandled=()=>{this.isDragOver&&=!1},this.accountChanged=!1,this._handleResize=()=>{this.windowWidth=window.innerWidth,this.windowHeight=window.innerHeight},this._wasActiveOnMousedown=!1,this._noteTypedRecipient=()=>{this.typedRecipient=this._recipientFields().some(e=>e.hasPendingAddress)},this.linkPromptFields=[],this._handleSubjectKeydown=e=>{if(e.key!==`Tab`||e.shiftKey||e.altKey||e.ctrlKey||e.metaKey)return;let t=this.composer;t?.focusEditor&&(e.preventDefault(),t.focusEditor(!0))},this.showSenderError=!1,this._imageSource=e=>{let t=this.composeStore.getComposer(this.instance.id)??this.instance,n=t.attachments?.find(t=>t.inline&&t.contentId===e);return xe(t,n)??(n?.enclosed?kt:void 0)},this._handleDragOver=e=>{!e.dataTransfer?.types.includes(`Files`)||this.instance.isSending||this.instance.minimized||(e.preventDefault(),e.stopPropagation(),this.isDragOver=!(this._overRichBody(e)&&Array.from(e.dataTransfer.items).some(e=>C.includes(e.type))))}}connectedCallback(){super.connectedCallback(),window.addEventListener(`resize`,this._handleResize),window.addEventListener(`dragover`,this._handleWindowDragOver),window.addEventListener(`dragleave`,this._handleWindowDragLeave),window.addEventListener(`alps-composer-drop`,this._handleGlobalDropHandled),this.composeStore?.addEventListener?.(`change`,this._handleStoreChange),this.composeStore?.addEventListener?.(`focus-composer`,this._handleFocusRequest),this.updateComplete.then(()=>{this.isConnected&&(this.i18nStore?.addEventListener(`change`,this._handleI18nChange),this.settingsStore?.addEventListener?.(`change`,this._handleSettingsChange))}),this.instance.cc&&this.instance.cc.length>0&&(this.showCc=!0),this.instance.bcc&&this.instance.bcc.length>0&&(this.showBcc=!0)}disconnectedCallback(){super.disconnectedCallback(),window.removeEventListener(`resize`,this._handleResize),window.removeEventListener(`dragover`,this._handleWindowDragOver),window.removeEventListener(`dragleave`,this._handleWindowDragLeave),window.removeEventListener(`alps-composer-drop`,this._handleGlobalDropHandled),this.composeStore?.removeEventListener?.(`change`,this._handleStoreChange),this.composeStore?.removeEventListener?.(`focus-composer`,this._handleFocusRequest),this.i18nStore?.removeEventListener(`change`,this._handleI18nChange),this.settingsStore?.removeEventListener?.(`change`,this._handleSettingsChange),this._clearAutoSave(),this._clearUndoSend(),this.closedUploads.clear()}firstUpdated(){this._focusNewEditor()}async _focusNewEditor(){let e=this.composer;e&&(await e.updateComplete,this.isConnected&&e.isConnected&&e.focusEditor?.())}_clearAutoSave(){this.autoSaveTimer!==null&&(window.clearTimeout(this.autoSaveTimer),this.autoSaveTimer=null)}_clearUndoSend(){this.undoSendTimer!==null&&(window.clearTimeout(this.undoSendTimer),this.undoSendTimer=null);let e=this.cancelUndoSend;this.cancelUndoSend=null,e?.()}_sendCutShort(e){let t=this.composeStore.getComposer(e);return this.isConnected&&t?!1:(t&&this.composeStore.updateComposer(e,{isSending:!1,minimized:!1}),!0)}updated(e){e.has(`instance`)&&this.instance.dirty&&!this.instance.isSending&&!this.instance.isSaving&&this._scheduleAutoSave()}_accountChanged(){this.accountChanged=!0,this._clearAutoSave(),this.composeStore.persistNow(),window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{i18nKey:`composer.accountChanged`,type:`error`,duration:0}}))}_scheduleAutoSave(){this._clearAutoSave(),this.discarding||this.accountChanged||(this.autoSaveTimer=window.setTimeout(()=>{this.composeStore?.switchingAccount?this._scheduleAutoSave():this._saveDraft()},3e3))}_saveDraft(e=!1){if(this.savingPromise||this.composeStore?.switchingAccount)return Promise.resolve(!1);this.saveRefusalSaid=!1;let t=this._saveDraftWithoutGoneUploads(e).finally(()=>{this.savingPromise===t&&(this.savingPromise=null)});return this.savingPromise=t,t}async _saveDraftWithoutGoneUploads(e){let t=this.instance.id;for(let n=1;;n++)try{return await this._doSaveDraft(e)}catch(e){if(e instanceof ne)return this.saveRefusalSaid=e.said,!1;if(e instanceof b)return this._accountChanged(),!1;if(e instanceof pe)return this.saveRefusalSaid=!0,this._toastMessageTooLarge(),!1;if(!(e instanceof fe))throw e;if(this._markUploadsGone(t,e.uuids),n===2||!this.isConnected||!this.composeStore.getComposer(t))return!1}}_markUploadsGone(e,t){let n=this.composeStore.getComposer(e);if(!n)return;let r=new Set(t),i=0,a=(n.attachments||[]).map(e=>!e.uuid||!r.has(e.uuid)?e:(i++,re(e)));i!==0&&(this.composeStore.updateComposer(e,de(n,a)),this._toastUploadsGone(i))}_toastMessageTooLarge(){window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{message:this.i18nStore?.t(`composer.messageTooLarge`),type:`error`,duration:8e3}}))}_toastUploadsGone(e){window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{message:this.i18nStore?.t(`composer.attachmentsGone`,{count:e}),type:`error`,duration:8e3}}))}async _doSaveDraft(e){let t=this.instance.id,n=T.generation(),r=this.composeStore.getComposer(t)||this.instance;if(r.isSending||r.isSaving||this.discarding||g(r)||r.attachments?.some(e=>e.inline&&e.uploading))return!1;let i=(r.to?.length||0)>0||(r.cc?.length||0)>0||(r.bcc?.length||0)>0,a=Te(r).some(e=>!e.signatureImage&&(e.uuid||e.partPath||e.enclosed)),o=r.text?.trim()!==r.initialText?.trim()||(r.subject?.trim().length||0)>0||a;if(!i&&!o&&!r.draftUid){_(r);let e=y(r.attachments||[],r),n=ae(r,r);return(e!==r.attachments||Object.keys(n).length>0)&&this.composeStore.updateComposer(t,{attachments:e,...n,dirty:!1}),!0}let s=x(r);if(this.storedDraft&&this.storedDraft.uid===r.draftUid&&this.storedDraft.key===s)return r.dirty&&this.composeStore.updateComposer(t,{dirty:!1}),!0;this.isSaving=!0,this.composeStore.updateComposer(t,{isSaving:!0});try{let i=(r.attachments||[]).map(e=>e.uuid).filter(Boolean),a=this._bccRecipients(r),o=this._buildFormData(r,a);o.append(`save_as_draft`,`1`);let{form:c,enclosed:l}=await h(o,r,{ask:e,i18nStore:this.i18nStore});if(n!==T.generation()||!this.composeStore.getComposer(t))return!1;this.storedDraft=null;let u=await S.saveDraft(c,this.composeStore.account);if(u&&(this.accountChanged=!1),n!==T.generation())return!!u;if(!this.composeStore.getComposer(t))return u?.uid?{mailbox:u.mailbox,uid:String(u.uid)}:!!u;if(u){let e=this.instance.draftUid;window.dispatchEvent(new CustomEvent(`draft-autosaved`,{detail:{oldUid:e,oldMailbox:this.instance.draftMailbox,newUid:u.uid,mailbox:u.mailbox,subject:(r.subject||``).trim(),to:r.to,cc:r.cc,bcc:u.bcc??a,size:u.size,hasAttachments:!!l||(r.attachments||[]).some(e=>!e.inline&&(e.uuid||e.partPath))}}))}if(u){_(r,c);let e=this.composeStore.getComposer(this.instance.id)||r,t={dirty:x(e)!==s,draftUid:u.uid,draftMailbox:u.mailbox};l?t.attachments=se(e.attachments||[],r.attachments||[],l):u.attachments&&(t.attachments=le(e.attachments||[],r.attachments||[],u.attachments));let n=t.attachments??e.attachments,a=n&&y(n,r);a!==n&&(t.attachments=a);let o=ue(r,u);o&&(t.quoteSource=o),Object.assign(t,ae(e,r,l?{}:u)),this.composeStore.updateComposer(this.instance.id,t);let d=this.composeStore.getComposer(this.instance.id);this.storedDraft=d&&!d.dirty?{uid:u.uid,key:x(d)}:null;let f=(d?.attachments||[]).some(e=>e.uuid&&!i.includes(e.uuid));this.isConnected&&(d?.dirty||f)&&this._scheduleAutoSave()}return!!u}finally{this.isSaving=!1,this.composeStore.getComposer(t)&&this.composeStore.updateComposer(t,{isSaving:!1})}}_bccRecipients(e){return m(e,O(this.composeStore.account))}_buildFormData(e,t=this._bccRecipients(e)){let n=new FormData,r=e.to||[],i=e.cc||[],a=e.text||``,o=(e.subject||``).trim();return oe(n,e,O(this.composeStore.account)),n.append(`to`,v(r)),n.append(`cc`,v(i)),n.append(`bcc`,v(t)),n.append(`subject`,o),n.append(`text`,a),e.format===`html`&&e.html&&n.append(`html`,e.html),te(n,e),e.draftMailbox&&n.append(`draft_mailbox`,e.draftMailbox),e.draftUid&&n.append(`draft_uid`,e.draftUid),we(n,e),n}get composer(){return this.shadowRoot.querySelector(`alps-message-composer`)}_returnToEditor(){this.updateComplete.then(()=>{this.isConnected&&this.composer?.focusEditor?.(!0)})}_toggleMinimize(){if(this.instance.isSending)return;let e=!!this.instance.minimized;this.composeStore.updateComposer(this.instance.id,{minimized:!this.instance.minimized,expanded:!1}),e&&(this.composeStore.bringComposerToFront(this.instance.id),this._returnToEditor())}_handleHeaderClick(){this.instance.isSending||(this.composeStore.bringComposerToFront(this.instance.id),this.instance.minimized?(this.composeStore.updateComposer(this.instance.id,{minimized:!1}),this._returnToEditor()):this._wasActiveOnMousedown||this._returnToEditor())}get _isExpanded(){return!!this.instance.expanded&&!this.instance.minimized}_toggleExpand(){this.instance.isSending||this.composeStore.updateComposer(this.instance.id,{expanded:!this._isExpanded,minimized:!1})}async _finishDeferredClose(){if(await this.savingPromise?.catch(()=>!1),this.isConnected&&this.composeStore.getComposer(this.instance.id)&&!this._keepOpenForMissingUploads()){if(await this._saveDraft(!0)){if(!this.isConnected||!this.composeStore.getComposer(this.instance.id)||this._keepOpenForMissingUploads(!1)||!this.composeStore.getComposer(this.instance.id)?.closing)return;this.composeStore.closeComposer(this.instance.id)}else this.isConnected&&this.composeStore.getComposer(this.instance.id)&&(this.composeStore.updateComposer(this.instance.id,{closing:!1}),this.saveRefusalSaid||this.accountChanged||window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{message:this.i18nStore?.t(`composer.draftSaveFailedKeepOpen`)||`Could not save this draft — the window stays open so nothing is lost`,type:`error`,duration:6e3}})))}}_keepOpenForMissingUploads(e=!0){let t=(this.composeStore.getComposer(this.instance.id)?.attachments||[]).filter(e=>e.missing).length;return t?(this.composeStore.updateComposer(this.instance.id,{closing:!1,minimized:!1}),e&&this._toastUploadsGone(t),!0):!1}_recipientFields(){return Array.from(this.shadowRoot?.querySelectorAll(`alps-address-input`)??[])}_recipientsChanged(e,t){this.composeStore.updateComposer(this.instance.id,{[e]:t.detail.addresses}),this._noteTypedRecipient()}_takeTypedRecipients(){for(let e of this._recipientFields())e.commitPending()}async _handleCloseClick(){if(this.instance.isSending||this._focusIncompleteSender())return;this._takeTypedRecipients();let e=(this.composeStore.getComposer(this.instance.id)?.attachments??this.instance.attachments??[]).filter(e=>e.uploading);if(e.length>0){for(let t of e)t._tempId&&!t.inline&&this.closedUploads.add(t._tempId);this.composeStore.updateComposer(this.instance.id,{closing:!0});return}if(await this.savingPromise?.catch(()=>!1),this._keepOpenForMissingUploads())return;let t=this.composeStore.getComposer(this.instance.id)||this.instance;if(t.dirty&&!await this._saveDraft(!0)){if(this.saveRefusalSaid||this.accountChanged)return;window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{message:this.i18nStore?.t(`composer.draftSaveFailedKeepOpen`)||`Could not save this draft — the window stays open so nothing is lost`,type:`error`,duration:6e3}}));return}if(this._keepOpenForMissingUploads(!1))return;let n=this.composeStore.getComposer(this.instance.id);n!==t&&n?.dirty||this.composeStore.closeComposer(this.instance.id)}_handleDiscardClick(){this._clearAutoSave();let e=!!this.instance.draftUid,t=this.instance.dirty,n=(this.instance.to?.length||0)>0||(this.instance.cc?.length||0)>0||(this.instance.bcc?.length||0)>0,r=this.instance.attachments?.some(e=>!e.signatureImage),i=this.instance.text?.trim()!==this.instance.initialText?.trim()||(this.instance.subject?.trim().length||0)>0||r;n||i||e||t?this.showDiscardConfirm=!0:this._performDiscard()}async _confirmDiscard(){this.showDiscardConfirm=!1,this._performDiscard()}_toastDiscardFailed(){window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{message:this.i18nStore?.t(`composer.discardFailed`)||`The draft could not be deleted from the server and is still in Drafts.`,type:`error`,duration:5e3}}))}async _performDiscard(){this.discarding=!0,this._clearAutoSave();let e=this.instance.id,t=T.generation(),n=this.composeStore.getComposer(e)||this.instance;for(let e of n.attachments||[])e._tempId?p(e._tempId):e.uuid&&w(e.uuid);let r=this.savingPromise;this.composeStore.closeComposer(e);let i=await r?.catch(()=>!1);if(t!==T.generation())return;let a=new Map,o=n.draftUid&&n.draftMailbox?{mailbox:n.draftMailbox,uid:String(n.draftUid)}:null;for(let e of[o,typeof i==`object`?i:null]){if(!e)continue;let t=a.get(e.mailbox)||[];t.includes(e.uid)||t.push(e.uid),a.set(e.mailbox,t)}let s=!1;for(let[e,t]of a)try{let n=await S.deleteMessagesResult(e,t);if(n.ok)for(let n of t)window.dispatchEvent(new CustomEvent(`draft-discarded`,{detail:{mailbox:e,uid:n}}));!n.ok&&n.reason!==`auth`&&(s=!0)}catch(e){j.error(`Failed to delete draft`,e),s=!0}s&&this._toastDiscardFailed()}_cancelDiscard(){this.showDiscardConfirm=!1,this.instance.dirty&&this._scheduleAutoSave()}_bringToFront(){let e=this.composeStore.getState().activeComposers,t=1e3;e.forEach(e=>{e.zIndex&&e.zIndex>t&&(t=e.zIndex)}),this._wasActiveOnMousedown=(this.instance.zIndex||0)>=t,this.composeStore.bringComposerToFront(this.instance.id)}_handleLinkClick(){if(!this.composer)return;this.composer.focusEditor&&this.composer.focusEditor(!0);let e=this.composer.hasSelection(),t=this.composer.getActiveLink?this.composer.getActiveLink():null;if(t)this.linkPromptFields=[{id:`url`,label:this.i18nStore?.t(`floatingComposer.linkUrl`),placeholder:this.i18nStore?.t(`floatingComposer.linkUrlPlaceholder`),value:t}];else{let t=e&&this.composer.getSelectionText?this.composer.getSelectionText():``;this.linkPromptFields=[{id:`text`,label:this.i18nStore?.t(`floatingComposer.displayText`),placeholder:this.i18nStore?.t(`floatingComposer.displayTextPlaceholder`),value:t},{id:`url`,label:this.i18nStore?.t(`floatingComposer.linkUrl`),placeholder:this.i18nStore?.t(`floatingComposer.linkUrlPlaceholder`)}]}this.updateComplete.then(()=>{for(let e of this._linkPromptFieldElements())e.value=this.linkPromptFields.find(t=>t.id===e.inputId)?.value||``})}_linkPromptFieldElements(){return Array.from(this.shadowRoot?.querySelectorAll(`#linkPopup alps-input`)??[])}_linkPromptValues(){let e={};for(let t of this._linkPromptFieldElements())e[t.inputId]=t.value;return e}_handleLinkSubmit(){let e=this.shadowRoot?.querySelector(`#linkPopup`);if(e&&e.close(),!this.composer)return;let{text:t,url:n}=this._linkPromptValues();if(n){if(this.instance.format===`html`&&this.composer.editor){let e=this.composer.editor;if(this.composer.leaveSelectedNode?.(),t)e.chain().focus().insertContent(`<a href="${n}">${t}</a>`).command(({tr:t,dispatch:n})=>(n&&e.schema.marks.link&&t.removeStoredMark(e.schema.marks.link),!0)).run();else{let t=e.state.selection.to;e.chain().focus().setLink({href:n}).setTextSelection(t).command(({tr:t,dispatch:n})=>(n&&e.schema.marks.link&&t.removeStoredMark(e.schema.marks.link),!0)).run()}}else t?this.composer.insertFormatting(``,`[${t}](${n})`):this.composer.insertFormatting(`[`,`](${n})`)}}async _handleSend(){if(this.composeStore.switchingAccount)return;let e=this.composeStore.account,t=this.instance.id;this._takeTypedRecipients();let n=this.composeStore.getComposer(t)??this.instance;if(this._focusIncompleteSender())return;if((n.attachments||[]).some(e=>e.uploading)){window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{message:this.i18nStore?.t(`composer.attachmentsWait`),duration:3e3}}));return}let r=(n.attachments||[]).filter(e=>e.missing).length;if(r>0){this._toastUploadsGone(r);return}let i=n.to||[],a=n.cc||[],o=n.bcc||[],s=[...i,...a,...o];if(Q(n)&&s.length!==0){this._clearAutoSave(),this.composeStore.updateComposer(t,{isSending:!0,minimized:!0});try{let n,r,i=new Promise(e=>{let t=!1,i=n=>{t||(t=!0,this.undoSendTimer!==null&&window.clearTimeout(this.undoSendTimer),this.undoSendTimer=null,this.cancelUndoSend=null,e(n))};this.undoSendTimer=window.setTimeout(()=>i(!0),X),n=()=>i(!1),r=()=>i(!0),this.cancelUndoSend=n});window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{message:this.i18nStore?.t(`composer.sending`),actionLabel:this.i18nStore?.t(`composer.undo`),actionFn:()=>{n&&n()},dismissFn:()=>{r&&r()},duration:X}}));let a=await i;if(this._sendCutShort(t))return;if(!a){this.composeStore.updateComposer(t,{isSending:!1,minimized:!1}),this.composeStore.bringComposerToFront(t);return}if(await this.savingPromise?.catch(()=>!1),this._sendCutShort(t))return;let o=(this.composeStore.getComposer(t)?.attachments||[]).filter(e=>e.missing).length;if(o>0){this.composeStore.updateComposer(t,{isSending:!1,minimized:!1}),this.composeStore.bringComposerToFront(t),this._toastUploadsGone(o);return}let c=this.composeStore.getComposer(t),l=this._buildFormData(c),{results:u,failed:d}=await R.invokeHookSettled(`composer:presend`,{composer:this,formData:l,instance:c});if(this._sendCutShort(t))return;let f=d>0,p=!1,m=!1;for(let e of u)e instanceof FormData?(l=e,m||=e.has(`pgp_mime`)):e===!1&&(p=!0);if(!p&&!m&&ce(c)&&(f=!0),p||f){this.composeStore.updateComposer(t,{isSending:!1,minimized:!1}),this.composeStore.bringComposerToFront(t),f&&window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{message:this.i18nStore?.t(`composer.presendFailed`),type:`error`,duration:5e3}}));return}let h=await S.sendDraft(l,e);if(!h){this.composeStore.updateComposer(t,{isSending:!1});return}this._keepFirstSender(c,e),_(c,l),(h===!0||h.draftRemoved)&&c.draftUid&&c.draftMailbox&&window.dispatchEvent(new CustomEvent(`draft-discarded`,{detail:{mailbox:c.draftMailbox,uid:String(c.draftUid)}})),R.invokeHook(`composer:send`,{recipients:s}),this.composeStore.closeComposer(t)}catch(e){if(e instanceof fe){this.composeStore.updateComposer(t,{isSending:!1,minimized:!1,expanded:!1}),this._bringToFront(),this._markUploadsGone(t,e.uuids);return}if(this.composeStore.updateComposer(t,{isSending:!1,minimized:!1,expanded:!1}),this._bringToFront(),e instanceof b){this._accountChanged();return}if(j.error(`Failed to send message:`,e),e instanceof pe){this._toastMessageTooLarge();return}let n=e instanceof me;window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{message:n?this.i18nStore?.t(`composer.senderNotAllowed`):this.i18nStore?.t(`composer.sendError`,{error:e.message}),type:`error`,duration:n?8e3:5e3}})),n&&this._focusSender()}}}_senderSettings(){let e=this.settingsStore?.getState?.(),t=this.composeStore?.account;return e&&(!t||e.loginUsername===t)?e:O(t)}_keepFirstSender(e,t){let n=this.settingsStore,r=n?.getState?.();if(!r||!n.recordRead||r.loginUsername!==t||!Oe(r)||r.identities.length>0)return;let i=De(e.customFrom??``);i&&n.updateSettings({identities:[{name:``,address:i}]})}_focusSender(e=!1){this.updateComplete.then(()=>{let t=this.renderRoot.querySelector(`#custom-from`);if(!t)this.renderRoot.querySelector(`alps-select.sender-select`)?.focus();else if(t.focus(),e){let e=t.value.lastIndexOf(`@`);t.setSelectionRange(0,e<0?t.value.length:e)}})}_focusIncompleteSender(){let e=this.composeStore.getComposer(this.instance.id)??this.instance;return g(e)?(e.minimized&&this.composeStore.updateComposer(this.instance.id,{minimized:!1}),this.showSenderError=!0,this._focusSender(),!0):!1}_pickSender(e,t){if(this.showSenderError=!1,e===Z){this.previousSender={from:this.instance.from,customFrom:void 0},this.composeStore.updateComposer(this.instance.id,{from:void 0,customFrom:t},{edit:!1}),this._focusSender(!0);return}this.previousSender=void 0;let n=k(this._senderSettings());this.composeStore.updateComposer(this.instance.id,{from:Ee(e,n)?void 0:e,customFrom:void 0})}_senderKeydown(e){P(e)||(e.key===`Escape`?(e.preventDefault(),e.stopPropagation(),this.composeStore.updateComposer(this.instance.id,this.previousSender??{from:void 0,customFrom:void 0}),this.previousSender=void 0,this.showSenderError=!1,this._focusSender()):e.key===`Enter`&&(e.preventDefault(),this._focusIncompleteSender()||e.target.blur()))}_renderSenderRow(){let t=this._senderSettings(),r=ke(t),i=this.instance.customFrom;if(!r.length&&!t.allowCustomFrom&&i===void 0)return``;let a=k(t),o=t.name?.trim()??``,s=Ae(t),c=(je(r,this.instance.from)??s)?.address??a,l=[...s?[]:[{value:a,label:E(o,a)}],...r.map(e=>({value:e.address,label:E(e.name||o,e.address)}))];(t.allowCustomFrom||i!==void 0)&&l.push({value:Z,label:this.i18nStore.t(`floatingComposer.customAddress`)});let u=this.i18nStore?.t(`floatingComposer.from`),d=this.showSenderError&&g(this.instance);return e`
      <div class="field-row sender-row">
        <label class="field-label" for=${i===void 0?`sender-select`:`custom-from`}>${u}</label>
        <div class="field-input sender-field">
          ${i===void 0?``:e`
            <input id="custom-from" type="text" inputmode="email" dir="ltr"
              autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" enterkeyhint="done"
              aria-description=${this.i18nStore.t(`floatingComposer.customAddressHint`)}
              aria-invalid=${d} aria-describedby=${d?`sender-error`:n}
              .value=${i} ?disabled=${this.instance.isSending}
              @focus=${()=>{g(this.instance)||(this.previousSender??={from:void 0,customFrom:i})}}
              @input=${e=>this.composeStore.updateComposer(this.instance.id,{customFrom:e.target.value})}
              @keydown=${this._senderKeydown}
              @blur=${()=>{this.showSenderError=g(this.instance),this.showSenderError||(this.previousSender=void 0)}}
            >
          `}
          <alps-select plain id="sender-select" class="sender-select"
            label=${(i===void 0?u:this.i18nStore?.t(`floatingComposer.chooseFrom`))??``}
            .value=${i===void 0?c:Z}
            .options=${l}
            ?disabled=${this.instance.isSending}
            @change=${e=>this._pickSender(e.target.value,c)}
          ></alps-select>
        </div>
        <div id="sender-error" role="status" aria-live="polite">${d?this.i18nStore.t(`settings.identity.identityInvalid`):``}</div>
      </div>
    `}_toggleFormat(){let e=(this.instance.format||`html`)===`html`?`text`:`html`;this.composeStore.updateComposer(this.instance.id,{format:e}),requestAnimationFrame(()=>{setTimeout(()=>{this.isConnected&&this.composer&&this.composer.focusEditor&&this.composer.focusEditor()},0)})}_attachmentsTooLarge(){return this.i18nStore?.t(`composer.attachmentsTooLarge`)||`Attachments exceed the maximum allowed size.`}_attachedBytes(){return(this.instance.attachments||[]).reduce((e,t)=>e+(t.missing?0:t.size||0),0)}_maxAttachmentBytes(){return(this.settingsStore?.getState()?.maxAttachmentMiB??32)*1024*1024}_handleAttachClick(){Ce(this.instance.id,this._maxAttachmentBytes(),this._attachedBytes(),...this._getUploadCallbacks(),this._attachmentsTooLarge())}_pickImages(){let e=document.createElement(`input`);e.type=`file`,e.multiple=!0,e.accept=C.join(`,`),e.onchange=()=>{let t=Array.from(e.files||[]);t.length&&this._startUpload(t,!0)},e.click()}_pasteImages(e){if(!this._overRichBody(e)||this.instance.isSending)return;let t=_e(e.clipboardData);t.length&&(e.preventDefault(),e.stopPropagation(),this._startUpload(t,!0))}_startUpload(e,t=!1,n){!this.isConnected||this.instance.isSending||this.instance.closing||ge(e,this.instance.id,this._maxAttachmentBytes(),this._attachedBytes(),...this._getUploadCallbacks(t&&this.instance.format===`html`,n),this._attachmentsTooLarge())}_getUploadCallbacks(e=!1,t){return[(n,r)=>{let i=this.composeStore.getComposer(this.instance.id)?.attachments||[],a=e&&C.includes(r.type)?n+`@alps`:``,o={...a&&{inline:!0,inserted:!0,contentId:a},[ie]:r,_tempId:n,filename:r.name,size:r.size,uploading:!0,progress:0},s=i.findIndex(e=>e.missing&&e.filename===r.name&&(!e.size||e.size===r.size)),c=s===-1?[...i,o]:i.map((e,t)=>t===s?{...o,_replaces:e}:e);this.composeStore.updateComposer(this.instance.id,{attachments:c}),a&&(this.composer.insertImage(a,r.name,t),t=void 0)},(e,t)=>{let n=[...this.composeStore.getComposer(this.instance.id)?.attachments||[]],r=n.findIndex(t=>t._tempId===e);r!==-1&&(n[r]={...n[r],progress:t},this.composeStore.updateComposer(this.instance.id,{attachments:n}))},(e,t)=>{this.closedUploads.delete(e);let n=[...this.composeStore.getComposer(this.instance.id)?.attachments||[]],r=n.findIndex(t=>t._tempId===e);if(r!==-1){let e={...n[r],uuid:t[0]};delete e.uploading,delete e.progress,delete e._tempId,delete e._replaces,n[r]=e,this.composeStore.updateComposer(this.instance.id,{attachments:n});let i=this.composeStore.getComposer(this.instance.id);if((i?.attachments||[]).some(e=>e.uploading))return;i?.closing?this._finishDeferredClose():this._saveDraft()}},(e,t)=>{j.error(`Failed to upload attachment:`,t);let n=this.closedUploads.delete(e),r=this.composeStore.getComposer(this.instance.id),i=r?.attachments||[],a=i.findIndex(t=>t._tempId===e),o=!1;if(a!==-1){let e=i[a];if(e.inline&&r&&r.format===`html`&&F(r.html||``).has(e.contentId)){o=!0;let t=i.with(a,re(e));this.composeStore.updateComposer(this.instance.id,de(r,t))}else{let t=e._replaces??((n||r?.closing)&&!e.inline?{filename:e.filename,size:e.size,missing:!0}:null);o=!!t;let s=t?i.with(a,t):i.toSpliced(a,1);this.composeStore.updateComposer(this.instance.id,{attachments:s})}}let s=this.composeStore.getComposer(this.instance.id);if(s?.closing){let e=s.attachments||[];if(!o){e.some(e=>e.uploading)||this._finishDeferredClose();return}this.reopeningForUploadFailure=!0;try{this.composeStore.updateComposer(this.instance.id,{closing:!1,minimized:!1})}finally{this.reopeningForUploadFailure=!1}}window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{message:this.i18nStore?.t(`floatingComposer.uploadFailed`,{error:t.message||this.i18nStore?.t(`floatingComposer.unknownError`)}),type:`error`,duration:6e3}}))}]}_removeAttachment(e){let t=[...this.instance.attachments||[]],n=t.splice(e,1)[0];n?._tempId?(this.closedUploads.delete(n._tempId),p(n._tempId)):n?.uuid&&w(n.uuid),this.composeStore.updateComposer(this.instance.id,{attachments:t})}_overRichBody(e){return this.instance.format===`html`&&e.composedPath().some(e=>e instanceof HTMLElement&&e.classList.contains(`editor-container`))}_handleDrop(e){let t=Array.from(e.dataTransfer?.files||[]);t.length&&(e.preventDefault(),e.stopPropagation(),this.isDragOver=!1,window.dispatchEvent(new CustomEvent(`alps-composer-drop`)),this.instance.minimized||this._startUpload(t,this._overRichBody(e),e))}static{this.styles=[Xe,t`
    :host {
      display: flex;
      flex-direction: column;
      position: fixed;
      transition: top 0.3s cubic-bezier(0.2, 0, 0, 1), left 0.3s cubic-bezier(0.2, 0, 0, 1), right 0.3s cubic-bezier(0.2, 0, 0, 1), bottom 0.3s cubic-bezier(0.2, 0, 0, 1), width 0.3s cubic-bezier(0.2, 0, 0, 1), height 0.3s cubic-bezier(0.2, 0, 0, 1);
    }

    ui-confirm, alps-popup {
      position: relative;
      z-index: 100;
    }
    
    .popup-form {
      padding: 12px;
      display: flex;
      flex-direction: column;
      gap: 12px;
      min-width: 240px;
      text-align: start;
    }
    .popup-form .field-group {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .popup-form label {
      font-size: 12px;
      font-weight: 500;
      color: var(--text-primary);
    }
    .popup-form input {
      width: 100%;
      box-sizing: border-box;
      padding: 6px 8px;
      border: 1px solid var(--border-color);
      border-radius: var(--radius-sm, 4px);
      font-family: inherit;
      font-size: 13px;
    }
    .popup-actions {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
      margin-top: 4px;
    }

    .window-frame {
      /* Everything in the window stands on the window's surface, not the
         page's: the editor's toolbar, the overlays and the popups paint
         --bg-primary, so the window redefines it rather than painting over. */
      --bg-primary: var(--bg-raised);
      display: flex;
      flex-direction: column;
      width: 100%;
      height: 100%;
      background: var(--bg-primary);
      border-radius: var(--raised-radius, 8px) var(--raised-radius, 8px) 0 0;
      box-shadow: var(--raised-shadow, rgba(95, 95, 95, 0.15) 0 4px 12px 0px);
      border: var(--raised-border-width, 1px) solid var(--raised-border-color, var(--border-color, #e5e7eb));
      overflow: hidden;
      position: relative;
      z-index: 1;
      transition: box-shadow 0.2s, border-color 0.2s;
    }

    .drag-overlay {
      position: absolute;
      top: 0; left: 0; right: 0; bottom: 0;
      /* A scrim over the composer's own surface, so it must follow it: a
         literal white flashed bright over a dark composer in every dark theme. */
      background: color-mix(in srgb, var(--bg-primary, #ffffff) 85%, transparent);
      z-index: 60;
      display: flex;
      padding: 16px;
      /* Keep hit testing the body when moving in from the header. */
      pointer-events: none;
    }

    .drag-drop-zone {
      flex: 1;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      border: 2px dashed var(--accent-color, #005A9E);
      border-radius: var(--radius-lg, 8px);
      color: var(--accent-color, #005A9E);
      font-size: 16px;
      font-weight: 500;
      background: rgba(0, 90, 158, 0.05);
    }

    .drag-drop-zone svg {
      width: 48px;
      height: 48px;
      margin-bottom: 16px;
      fill: currentColor;
    }

    :host([expanded]) .window-frame,
    :host([minimized]) .window-frame {
      border-radius: var(--raised-radius, 8px);
    }

    .sending-overlay {
      position: absolute;
      top: 0; left: 0; right: 0; bottom: 0;
      /* Sending minimizes the composer, so in a dark theme this was a white
         bar at the foot of the screen for as long as the send took. */
      background: color-mix(in srgb, var(--bg-primary, #ffffff) 80%, transparent);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 50;
    }

    .backdrop {
      display: block;
      position: fixed;
      top: 0; left: 0; right: 0; bottom: 0;
      background: var(--modal-backdrop, rgba(255, 255, 255, 0.8));
      z-index: 0;
      opacity: 0;
      pointer-events: none;
      transition: opacity 0.3s ease;
    }

    :host([expanded]) .backdrop {
      opacity: 1;
      pointer-events: auto;
    }

    .header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding-block: 6px;
      padding-inline: 10px 6px;
      background: var(--bg-secondary);
      border-bottom: 1px solid var(--border-color);
      color: var(--text-color);
      cursor: pointer;
      user-select: none;
    }

    .header-title {
      font-weight: 500;
      font-size: 14px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      flex: 1;
    }

    .header-actions {
      display: flex;
      gap: 4px;
    }

    .content {
      display: flex;
      flex-direction: column;
      flex: 1;
      background: var(--bg-primary);
      min-height: 0;
    }

    :host([minimized]) .content {
      display: none;
    }

    /* Minimized, the bar is the whole window, and shorter than the bar over
       an open message: it takes the window's height in place of its own
       padding, with no rule under it, so the title and buttons stand in the
       middle. With the padding it was taller than the window, which cut its
       lower edge off. */
    :host([minimized]) .header {
      flex: 1;
      min-block-size: 0;
      padding-block: 0;
      border-bottom: 0;
    }

    .fields {
      display: grid;
      grid-template-columns: minmax(40px, max-content) minmax(0, 1fr) max-content;
      column-gap: 8px;
    }

    .field-row {
      display: grid;
      grid-template-columns: subgrid;
      grid-column: 1 / -1;
      align-items: center;
      padding: 4px 16px;
      border-bottom: 1px solid var(--border-color);
    }

    .field-row:focus-within {
      outline: 2px solid var(--accent-color, #005A9E);
      outline-offset: -2px;
    }

    .field-label {
      color: var(--text-muted);
      font-size: 14px;
      white-space: nowrap;
    }

    .cc-bcc-toggles {
      display: flex;
      gap: 8px;
      color: var(--text-muted);
      font-size: 13px;
    }

    .cc-bcc-toggles span {
      cursor: pointer;
    }

    .cc-bcc-toggles span:hover {
      text-decoration: underline;
    }

    /* A long subject, name or address is cut by the field, not the row. */
    .field-input {
      min-width: 0;
    }

    .sender-row {
      padding-inline-end: 0;
    }

    .sender-field {
      /* The picker always spans the field. Its last 48px stay clickable
         beside the editor, with the caret centred in that space. */
      --select-caret-width: 48px;
      display: grid;
      grid-template-columns: minmax(0, 1fr) var(--select-caret-width);
      align-items: stretch;
    }

    .sender-select {
      grid-area: 1 / 1 / 2 / -1;
      min-width: 0;
    }

    #custom-from {
      grid-area: 1 / 1;
      z-index: 1;
      min-width: 0;
      padding: 0;
      border: none;
      color: var(--text-primary);
      background: transparent;
      font: var(--input-font-size, 14px) var(--font-base, 'Inter', sans-serif);
    }

    /* The row draws focus in normal themes. Keep the input itself outlined
       in forced colors so it is distinct from the adjacent picker. */
    #custom-from:focus {
      outline: 2px solid transparent;
    }

    /* Hide the option label behind the editable address. The native menu
       still opens at full width, and its separate caret stays visible. */
    #custom-from + .sender-select {
      --select-caret-focus-outline: 2px solid var(--accent-color, #005A9E);
    }

    #custom-from + .sender-select::part(control) {
      opacity: 0;
    }

    #sender-error {
      grid-column: 2 / -1;
      color: var(--error, #ef4444);
      font-size: 13px;
    }

    .address-input {
      flex: 1;
      min-width: 0;
    }

    .field-row > .address-input,
    .field-row > .field-input {
      grid-column: 2 / -1;
    }

    .field-row:has(.cc-bcc-toggles) > .address-input {
      grid-column: 2;
    }

    .subject-row > .field-input {
      grid-column: 1 / -1;
    }

    .toolbar-actions {
      display: flex;
      gap: 4px;
    }

    .send-actions {
      margin-inline-start: auto;
      display: flex;
      gap: 8px;
    }

    .remove-attachment-btn {
      padding: 0;
    }

    .send-row {
      flex-wrap: wrap;
      row-gap: 4px;
      padding: 8px 16px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      background: var(--bg-secondary);
      border-top: 1px solid var(--border-color);
    }

    .attachments-row {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      padding: 8px 16px 0;
    }

    .saving-indicator {
      font-size: 12px;
      color: var(--text-muted, #666);
      margin-inline-end: 8px;
      align-self: center;
    }

    /* The body keeps a usable floor. The window first grows by the attachment
       tray's height; where the viewport cannot fit both, the tray gives way and
       scrolls. Without a floor the tray squeezed the body to nothing, and the
       formatting toolbar spilled over the tray's header. A percentage too, so
       a very short window still has room for its send row. */
    .composer-wrapper {
      flex: 1;
      display: flex;
      flex-direction: column;
      min-height: min(200px, 45%);
    }

    @media (max-width: 768px) {
      .window-frame {
        border-radius: 0;
      }
      .content {
        display: flex !important;
      }
      /* By class, not by title: the titles are translated, so a selector on the
         English title matched only in English, and on a phone in any other
         language the full-screen composer kept minimize and expand buttons it
         has no use for. */
      .header-actions .minimize-btn,
      .header-actions .expand-btn {
        display: none;
      }
    }
  `]}render(){if(this.instance.closing)return e`<style>:host { display: none !important; }</style>`;let t=(this.instance.to?.length||0)>0||(this.instance.cc?.length||0)>0||(this.instance.bcc?.length||0)>0,n=!g(this.instance)&&(t||this.typedRecipient)&&Q(this.instance),r=this.windowWidth<=768,i=!r&&this._isExpanded,a=!r&&!!this.instance.minimized,o,s;if(a)o=24,s=24+this.minimizedIndex*40;else{let e=this.totalMinimized>0?276:0;if(o=24+e+this.openIndex*486,s=0,48+e+this.totalOpen*470+Math.max(0,this.totalOpen-1)*16>this.windowWidth&&this.totalOpen>1){let t=this.windowWidth-470-48-e,n=t>0?t/(this.totalOpen-1):32;o=24+e+this.openIndex*Math.min(n,470)}o=Math.min(o,Math.max(0,this.windowWidth-470-24))}let c=Math.min(500+this.trayHeight,Math.max(500,this.windowHeight-s-160)),l=Math.min(c,Math.max(0,this.windowHeight-s)),u=getComputedStyle(this).direction===`rtl`,d=e=>u?o:this.windowWidth-o-e;if(this.style.zIndex=this.showDiscardConfirm||r||i?`30000`:`${this.instance.zIndex||1e3}`,this.toggleAttribute(`expanded`,i),this.toggleAttribute(`minimized`,a),r)this.style.width=`100%`,this.style.height=`100dvh`,this.style.left=`0`,this.style.top=`0`;else if(i)this.style.width=`calc(100% - 48px)`,this.style.height=`calc(100dvh - 48px)`,this.style.left=`24px`,this.style.top=`24px`;else{let e=a?260:470,t=a?40:l,n=d(e),r=Math.max(0,this.windowHeight-s-t);this.style.width=`${e}px`,this.style.height=`${t}px`,this.style.left=`${n}px`,this.style.top=`${r}px`}return e`
      ${i?e`<div class="backdrop"></div>`:``}
      
      ${this.showDiscardConfirm?e`
        <ui-confirm
          heading=${this.i18nStore?.t(`floatingComposer.discardDraftTitle`)}
          message=${this.i18nStore?.t(`floatingComposer.discardDraftMessage`)}
          confirmText=${this.i18nStore?.t(`floatingComposer.discard`)}
          cancelText=${this.i18nStore?.t(`general.cancel`)}
          .isDanger=${!0}
          @confirm=${this._confirmDiscard}
          @cancel=${this._cancelDiscard}
        ></ui-confirm>
      `:``}

      <div class="window-frame ${this.isDragOver?`drag-over`:``}" 
           @mousedown=${this._bringToFront}
           @dragover=${this._handleDragOver}
           @drop=${this._handleDrop}>
        
        ${this.isDragOver&&!this.instance.isSending?e`
          <div class="drag-overlay">
            <div class="drag-drop-zone">
              <svg viewBox="0 0 256 256">
                <path d="M213.66,82.34l-56-56A8,8,0,0,0,152,24H56A16,16,0,0,0,40,40V216a16,16,0,0,0,16,16H200a16,16,0,0,0,16-16V88A8,8,0,0,0,213.66,82.34ZM160,51.31,188.69,80H160ZM200,216H56V40h88V88a8,8,0,0,0,8,8h48V216ZM128,112a8,8,0,0,0-8,8v44.69l-22.34-22.35a8,8,0,0,0-11.32,11.32l36,36a8,8,0,0,0,11.32,0l36-36a8,8,0,0,0-11.32-11.32L136,164.69V120A8,8,0,0,0,128,112Z"></path>
              </svg>
              <span>${this.i18nStore?.t(`floatingComposer.dropFiles`)}</span>
            </div>
          </div>
        `:``}

        ${this.instance.isSending?e`
          <div class="sending-overlay">
            <alps-loader></alps-loader>
          </div>
        `:``}
        
        <div class="header" @click=${this._handleHeaderClick}>
          <div class="header-title" dir="auto">${this.instance.subject||this.i18nStore?.t(`floatingComposer.newMessage`)}</div>
          <div class="header-actions">
            ${this.isSaving?e`<span class="saving-indicator">${this.i18nStore?.t(`floatingComposer.saving`)}</span>`:this.instance.draftUid&&!this.instance.dirty?e`<span class="saving-indicator">${this.i18nStore?.t(`floatingComposer.autosaved`)}</span>`:``}
            <alps-icon-btn 
              class="minimize-btn"
              ?disabled=${this.instance.isSending}
              title="${this.instance.minimized?this.i18nStore?.t(`floatingComposer.restore`):this.i18nStore?.t(`floatingComposer.minimize`)}" 
              icon="${this.instance.minimized?`caretUp`:`composerMinimize`}"
              @click=${e=>{e.stopPropagation(),this._toggleMinimize()}}>
            </alps-icon-btn>
            <alps-icon-btn 
              class="expand-btn"
              ?disabled=${this.instance.isSending}
              title="${i?this.i18nStore?.t(`floatingComposer.restore`):this.i18nStore?.t(`floatingComposer.expand`)}" 
              icon="${i?`arrowsInSimple`:`arrowsOutSimple`}"
              @click=${e=>{e.stopPropagation(),this._toggleExpand()}}>
            </alps-icon-btn>
            <alps-icon-btn 
              ?disabled=${this.instance.isSending}
              title="${this.i18nStore?.t(`floatingComposer.saveAndClose`)}" 
              icon="x"
              @click=${e=>{e.stopPropagation(),this._handleCloseClick()}}>
            </alps-icon-btn>
          </div>
        </div>

        <div class="content">
          <div class="fields">
          ${this._renderSenderRow()}
          <div class="field-row">
            <span class="field-label">${this.i18nStore?.t(`floatingComposer.to`)}</span>
            <alps-address-input 
              class="address-input"
              label=${this.i18nStore?.t(`floatingComposer.to`)}
              .addresses=${this.instance.to||[]}
              @addresses-changed=${e=>this._recipientsChanged(`to`,e)}
              @input=${this._noteTypedRecipient}
              ?disabled=${this.instance.isSending}
            ></alps-address-input>
            ${!this.showCc||!this.showBcc?e`
              <div class="cc-bcc-toggles">
                ${this.showCc?``:e`<span @click=${()=>this.showCc=!0}>${this.i18nStore?.t(`floatingComposer.cc`)}</span>`}
                ${this.showBcc?``:e`<span @click=${()=>this.showBcc=!0}>${this.i18nStore?.t(`floatingComposer.bcc`)}</span>`}
              </div>
            `:``}
          </div>

          ${this.showCc?e`
            <div class="field-row">
              <span class="field-label">${this.i18nStore?.t(`floatingComposer.cc`)}</span>
              <alps-address-input 
                class="address-input"
                label=${this.i18nStore?.t(`floatingComposer.cc`)}
                .addresses=${this.instance.cc||[]}
                @addresses-changed=${e=>this._recipientsChanged(`cc`,e)}
                @input=${this._noteTypedRecipient}
                ?disabled=${this.instance.isSending}
              ></alps-address-input>
            </div>
          `:``}

          ${this.showBcc?e`
            <div class="field-row">
              <span class="field-label">${this.i18nStore?.t(`floatingComposer.bcc`)}</span>
              <alps-address-input 
                class="address-input"
                label=${this.i18nStore?.t(`floatingComposer.bcc`)}
                .addresses=${this.instance.bcc||[]}
                @addresses-changed=${e=>this._recipientsChanged(`bcc`,e)}
                @input=${this._noteTypedRecipient}
                ?disabled=${this.instance.isSending}
              ></alps-address-input>
            </div>
          `:``}

          <div class="field-row subject-row">
            <!-- The placeholder as a property: as an attribute it would be on
                 this element too, and a search for the field by its
                 placeholder would find two. -->
            <alps-input
              plain
              input-dir="auto"
              class="field-input subject"
              label=${this.i18nStore?.t(`floatingComposer.subject`)??``}
              .placeholder=${this.i18nStore?.t(`floatingComposer.subject`)??``}
              .value=${this.instance.subject||``}
              @input=${e=>this.composeStore.updateComposer(this.instance.id,{subject:e.target.value})}
              @keydown=${this._handleSubjectKeydown}
              ?disabled=${this.instance.isSending}
            ></alps-input>
          </div>
          </div>

          <div class="composer-wrapper">
            <alps-message-composer
              .isSending=${this.instance.isSending}
              .text=${this.instance.text||``}
              .htmlText=${this.instance.html||``}
              .format=${this.instance.format||`html`}
              .initialText=${this.instance.initialText||``}
              .imageSource=${this._imageSource}
              @paste=${this._pasteImages}
              .quoteSource=${this.instance.quoteSource}
              .discardedInlineIds=${this.instance.discardedInlineIds||[]}
              @text-changed=${e=>this.composeStore.updateComposer(this.instance.id,{text:e.detail.text,html:e.detail.html},{edit:!e.detail.initial})}
            ></alps-message-composer>
          </div>

          <alps-attachment-list
            .attachments=${(this.instance.attachments||[]).filter(e=>!e.inline)}
            .removable=${!0}
            .composerMode=${!0}
            .totalBytes=${this._attachedBytes()}
            .maxBytes=${this._maxAttachmentBytes()}
            @remove-attachment=${e=>{let t=(this.instance.attachments||[]).indexOf(e.detail.attachment);t!==-1&&this._removeAttachment(t)}}
            @tray-height=${e=>{this.trayHeight=e.detail.height}}
          ></alps-attachment-list>

          <div class="send-row">
            <div class="toolbar-actions">
              <alps-icon-btn 
                ?active=${(this.instance.format||`html`)===`html`} 
                title=${this.i18nStore?.t(`floatingComposer.toggleFormatting`)} 
                icon="textAa"
                @click=${this._toggleFormat}>
              </alps-icon-btn>
              <alps-icon-btn 
                title=${this.i18nStore?.t(`floatingComposer.attachFiles`)} 
                icon="paperclip"
                @click=${this._handleAttachClick}>
              </alps-icon-btn>
              ${(this.instance.format||`html`)===`html`?e`
                <alps-icon-btn title=${this.i18nStore?.t(`floatingComposer.insertImage`)} icon="image"
                  @mousedown=${e=>e.preventDefault()} @click=${this._pickImages}></alps-icon-btn>
                <alps-popup id="linkPopup" align="start" position="top">
                  <alps-icon-btn slot="trigger" title=${this.i18nStore?.t(`floatingComposer.insertLink`)} icon="linkSimple" @mousedown=${e=>e.preventDefault()} @click=${this._handleLinkClick}></alps-icon-btn>
                  <div class="popup-form" @keydown=${e=>{e.key===`Enter`&&!P(e)&&this._handleLinkSubmit()}}>
                    ${this.linkPromptFields.map(t=>e`
                      <div class="field-group">
                        <!-- A label's "for" cannot reach the input inside alps-input's shadow root, so a click on the label focuses the field here. -->
                        <label @click=${()=>this._linkPromptFieldElements().find(e=>e.inputId===t.id)?.focus()}>${t.label}</label>
                        <alps-input inputId=${t.id} label=${t.label} type="text" placeholder=${t.placeholder}></alps-input>
                      </div>
                    `)}
                    <div class="popup-actions">
                      <alps-button variant="text" @click=${()=>(this.shadowRoot?.querySelector(`#linkPopup`))?.close()}>${this.i18nStore?.t(`general.cancel`)}</alps-button>
                      <alps-button variant="normal" @click=${this._handleLinkSubmit}>${this.i18nStore?.t(`floatingComposer.apply`)}</alps-button>
                    </div>
                  </div>
                </alps-popup>
              `:``}
              
              ${R.invokeHook(`composer:toolbar`,{composer:this,instance:this.instance})?.filter(Boolean)}
              
              <alps-emoji-selector-popup position="top" @emoji-selected=${e=>this.composer?.insertEmoji(e.detail.emoji)}>
                <alps-icon-btn slot="trigger" title=${this.i18nStore?.t(`floatingComposer.insertEmoji`)} icon="smiley"></alps-icon-btn>
              </alps-emoji-selector-popup>
            </div>
            <div class="send-actions">
              <alps-button variant="text" @click=${e=>{e.stopPropagation(),this._handleDiscardClick()}}>
                ${this.i18nStore?.t(`floatingComposer.discard`)}
              </alps-button>
              <alps-button variant="primary" @click=${this._handleSend} ?disabled=${this.instance.isSending||!n}>
                ${this.i18nStore?.t(`floatingComposer.send`)}
              </alps-button>
            </div>
          </div>
        </div>
      </div>
    `}};M([o({context:be})],$.prototype,`composeStore`,void 0),M([o({context:Ye})],$.prototype,`i18nStore`,void 0),M([o({context:D})],$.prototype,`settingsStore`,void 0),M([i({type:Object})],$.prototype,`instance`,void 0),M([i({type:Number})],$.prototype,`index`,void 0),M([i({type:Number})],$.prototype,`totalOpen`,void 0),M([i({type:Number})],$.prototype,`totalMinimized`,void 0),M([i({type:Number})],$.prototype,`openIndex`,void 0),M([i({type:Number})],$.prototype,`minimizedIndex`,void 0),M([u()],$.prototype,`showCc`,void 0),M([u()],$.prototype,`showBcc`,void 0),M([u()],$.prototype,`typedRecipient`,void 0),M([u()],$.prototype,`showDiscardConfirm`,void 0),M([u()],$.prototype,`windowWidth`,void 0),M([u()],$.prototype,`windowHeight`,void 0),M([u()],$.prototype,`isSaving`,void 0),M([u()],$.prototype,`isDragOver`,void 0),M([u()],$.prototype,`trayHeight`,void 0),M([u()],$.prototype,`linkPromptFields`,void 0),M([u()],$.prototype,`showSenderError`,void 0),M([s({capture:!0})],$.prototype,`_pasteImages`,null),M([s({capture:!0})],$.prototype,`_handleDrop`,null),$=M([a(`alps-floating-composer`)],$);export{$ as AlpsFloatingComposer};