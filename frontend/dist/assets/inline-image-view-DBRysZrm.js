import{T as e}from"./lit-B0-dox5c.js";var t=e`
  .inline-image {
    display: inline-block;
    position: relative;
    direction: ltr;
    max-inline-size: 100%;
    line-height: 0;
  }
  .inline-image img { display: block; max-inline-size: 100%; block-size: auto; }
  .inline-image.ProseMirror-selectednode { outline: 2px solid var(--accent-color); }
  .image-resize {
    display: none;
    place-items: center;
    position: absolute;
    inset-inline-end: 0;
    inset-block-end: 0;
    transform: translate(50%, 50%);
    z-index: 1;
    inline-size: 24px;
    block-size: 24px;
    cursor: nwse-resize;
    touch-action: none;
    -webkit-user-select: none;
    user-select: none;
  }
  .ProseMirror[contenteditable="true"] .image-resize {
    display: grid;
    opacity: 0;
    pointer-events: none;
  }
  .ProseMirror[contenteditable="true"] .ProseMirror-selectednode .image-resize,
  .ProseMirror[contenteditable="true"] .image-resize:is(:focus, .dragging) {
    opacity: 1;
    pointer-events: auto;
  }
  @media (any-hover: hover) {
    .ProseMirror[contenteditable="true"] .inline-image:hover:not(.ProseMirror-selectednode) {
      outline: 1px solid color-mix(in srgb, var(--accent-color) 45%, transparent);
      outline-offset: 1px;
    }
    /* Hover the wrapper so the grip stays visible past the image edge. */
    .ProseMirror[contenteditable="true"] .inline-image:hover .image-resize {
      opacity: 1;
      pointer-events: auto;
    }
  }
  .image-resize::after {
    content: '';
    box-sizing: border-box;
    inline-size: 8px;
    block-size: 8px;
    border: 1px solid var(--bg-primary);
    border-radius: var(--radius-xs, 2px);
    background: var(--accent-color);
    box-shadow: 0 0 0 1px var(--accent-color);
  }
  .image-resize:focus-visible { outline: 2px solid var(--accent-color); }
  .image-resize:focus-visible::before, .image-resize.dragging::before {
    content: attr(aria-valuetext);
    position: absolute;
    inset-block-end: 100%;
    inset-inline-end: 8px;
    color: var(--bg-primary);
    background: var(--text-primary);
    padding: 4px 6px;
    border-radius: var(--radius-sm, 4px);
    font: 12px/1.3 var(--font-base, sans-serif);
    white-space: nowrap;
  }
`;function n({node:e,getPos:t,view:n},r,i,a){let o=document.createElement(`span`);o.className=`inline-image`;let s=document.createElement(`img`);s.alt=e.attrs.alt,s.decoding=`async`;let c=document.createElement(`span`);c.className=`image-resize`,c.tabIndex=0,c.setAttribute(`role`,`slider`),c.setAttribute(`aria-label`,i),o.append(s,c);let l=()=>Math.max(1,Math.min(o.parentElement?.clientWidth||n.dom.clientWidth||9999,a&&s.naturalWidth?a(s.naturalWidth,s.naturalHeight):9999)),u=()=>Math.min(16,s.naturalWidth||16,e.attrs.width||16);function d(e){e?s.width=e:s.removeAttribute(`width`);let t=u(),n=l();c.setAttribute(`aria-valuemin`,String(t)),c.setAttribute(`aria-valuemax`,String(n));let r=e??s.width;if(r>0){let e=Math.max(t,Math.min(n,r));c.setAttribute(`aria-valuenow`,String(e)),c.setAttribute(`aria-valuetext`,e+` px`)}else c.removeAttribute(`aria-valuenow`),c.removeAttribute(`aria-valuetext`)}s.onload=()=>d(e.attrs.width);let f=r instanceof File?URL.createObjectURL(r):r;f&&(s.src=f),d(e.attrs.width);function p(e){let r=t();r!==void 0&&n.editable&&n.dispatch(n.state.tr.setNodeAttribute(r,`width`,e))}let m;return c.onpointerdown=e=>{!m&&e.button===0&&n.editable&&s.naturalWidth&&s.width&&(e.preventDefault(),e.stopPropagation(),c.setPointerCapture(e.pointerId),m={id:e.pointerId,x:e.clientX,y:e.clientY,width:s.width,height:s.height},c.classList.add(`dragging`))},c.onpointermove=e=>{if(m?.id!==e.pointerId)return;let t=e.clientX-m.x,n=e.clientY-m.y,r=m.height/m.width,i=(t+n*r)/(1+r*r);d(Math.max(u(),Math.min(l(),Math.round(m.width+i))))},c.onpointerup=e=>{if(m?.id!==e.pointerId)return;let t=m.width!==s.width;m=void 0,c.classList.remove(`dragging`),t&&p(s.width)},c.onlostpointercapture=()=>{m&&(m=void 0,c.classList.remove(`dragging`),d(e.attrs.width))},c.onkeydown=e=>{if(e.key===`Escape`){e.stopPropagation(),n.focus();return}if(!n.editable||!s.width)return;let t=e.shiftKey?10:1,r={ArrowLeft:s.width-t,ArrowDown:s.width-t,ArrowRight:s.width+t,ArrowUp:s.width+t,Home:u(),End:l()};Object.hasOwn(r,e.key)&&(e.preventDefault(),e.stopPropagation(),p(Math.max(u(),Math.min(l(),r[e.key]))))},{dom:o,stopEvent:e=>e.target===c,update(t){return t.type!==e.type||t.attrs.src!==e.attrs.src||t.attrs.cid!==e.attrs.cid||t.attrs.alt!==e.attrs.alt?!1:(e=t,d(e.attrs.width),!0)},destroy(){r instanceof File&&f&&URL.revokeObjectURL(f)}}}export{n,t};