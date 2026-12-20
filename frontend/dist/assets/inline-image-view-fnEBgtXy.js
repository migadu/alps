import{w as e}from"./lit-DtMl9kg-.js";var t=e`
  .inline-image {
    display: inline-block;
    position: relative;
    max-inline-size: 100%;
    line-height: 0;
  }
  .inline-image img { display: block; max-inline-size: 100%; block-size: auto; }
  .inline-image.ProseMirror-selectednode { outline: 2px solid var(--accent-color); }
  .image-resize {
    display: none;
    place-items: center;
    position: absolute;
    direction: ltr;
    inset-inline-end: 0;
    inset-block-end: 0;
    transform: translate(50%, 50%);
    z-index: 1;
    inline-size: 24px;
    block-size: 24px;
    cursor: nwse-resize;
    touch-action: none;
    user-select: none;
  }
  .ProseMirror[contenteditable="true"] .ProseMirror-selectednode .image-resize,
  .ProseMirror[contenteditable="true"] .image-resize:is(:focus, .dragging) {
    display: grid;
  }
  @media (any-hover: hover) {
    .ProseMirror[contenteditable="true"] .inline-image:hover:not(.ProseMirror-selectednode) {
      outline: 1px solid color-mix(in srgb, var(--accent-color) 45%, transparent);
      outline-offset: 1px;
    }
    /* Hover the wrapper so the grip stays visible past the image edge. */
    .ProseMirror[contenteditable="true"] .inline-image:hover .image-resize {
      display: grid;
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
`;function n({node:e,getPos:t,view:n},r,i,a){let o=document.createElement(`span`);o.className=`inline-image`;let s=document.createElement(`img`);s.alt=e.attrs.alt,s.decoding=`async`;let c=r instanceof File?URL.createObjectURL(r):r;c&&(s.src=c);let l=document.createElement(`span`);l.className=`image-resize`,l.tabIndex=0,l.setAttribute(`role`,`slider`),l.setAttribute(`aria-label`,i),o.append(s,l);let u=()=>Math.max(1,Math.min(o.parentElement?.clientWidth||n.dom.clientWidth||9999,a&&s.naturalWidth?a(s.naturalWidth,s.naturalHeight):9999)),d=()=>Math.min(16,s.naturalWidth||16,e.attrs.width||16);function f(e){e?s.width=e:s.removeAttribute(`width`);let t=e??s.width;l.setAttribute(`aria-valuenow`,String(t)),l.setAttribute(`aria-valuetext`,t+` px`),l.setAttribute(`aria-valuemin`,String(d())),l.setAttribute(`aria-valuemax`,String(u()))}f(e.attrs.width),s.onload=()=>f(e.attrs.width);function p(e){let r=t();r!==void 0&&n.editable&&n.dispatch(n.state.tr.setNodeAttribute(r,`width`,e))}let m;return l.onpointerdown=e=>{!m&&e.button===0&&n.editable&&s.naturalWidth&&s.width&&(e.preventDefault(),e.stopPropagation(),l.setPointerCapture(e.pointerId),m={id:e.pointerId,x:e.clientX,y:e.clientY,width:s.width,height:s.height},l.classList.add(`dragging`))},l.onpointermove=e=>{if(m?.id!==e.pointerId)return;let t=e.clientX-m.x,n=e.clientY-m.y,r=m.height/m.width,i=(t+n*r)/(1+r*r);f(Math.max(d(),Math.min(u(),Math.round(m.width+i))))},l.onpointerup=e=>{if(m?.id!==e.pointerId)return;let t=m.width!==s.width;m=void 0,l.classList.remove(`dragging`),t&&p(s.width)},l.onlostpointercapture=()=>{m&&(m=void 0,l.classList.remove(`dragging`),f(e.attrs.width))},l.onkeydown=e=>{if(e.key===`Escape`){e.stopPropagation(),n.focus();return}let t=e.shiftKey?10:1,r={ArrowLeft:s.width-t,ArrowDown:s.width-t,ArrowRight:s.width+t,ArrowUp:s.width+t,Home:d(),End:u()};Object.hasOwn(r,e.key)&&(e.preventDefault(),e.stopPropagation(),p(Math.max(d(),Math.min(u(),r[e.key]))))},{dom:o,stopEvent:e=>e.target===l,update(t){return t.type!==e.type||t.attrs.src!==e.attrs.src||t.attrs.cid!==e.attrs.cid||t.attrs.alt!==e.attrs.alt?!1:(e=t,f(e.attrs.width),!0)},destroy(){r instanceof File&&c&&URL.revokeObjectURL(c)}}}export{n,t};