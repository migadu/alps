import{_ as e,d as t,g as n,l as r,u as i,x as a,y as o}from"./lit-l8X9rfR5.js";import{et as s,u as c}from"./index-CkTe2sFj.js";import"./alps-icon-btn-B_WxWn6O.js";import{n as l,t as u}from"./alps-button-DZGAArzo.js";import{a as d,i as f,n as p,r as m}from"./alps-input-DCpNuFbB.js";var h=class extends n{constructor(...e){super(...e),this.back=!1,this.backLabel=``,this.scrolled=!1,this.hasFooter=!1,this.opener=null,this.focusInside=!1,this.handleScroll=e=>{let t=e.currentTarget.scrollTop>0;this.scrolled!==t&&(this.scrolled=t)},this.handleFooterChange=e=>{this.hasFooter=e.target.assignedElements().length>0},this.handleBack=()=>{this.dispatchEvent(new CustomEvent(`panel-back`))},this.onFocusIn=()=>{this.focusInside=!0},this.onFocusOut=e=>{let t=e.relatedTarget;t instanceof Node&&t!==this&&!this.contains(t)&&(this.focusInside=!1)},this.onDocumentKeydown=e=>{e.key!==`Escape`||e.defaultPrevented||d(e)||s()||c(window.location.hash)||e.composedPath().some(e=>e instanceof HTMLElement&&e.localName===`alps-floating-composer`)||(e.preventDefault(),this.dispatchEvent(new CustomEvent(`panel-escape`)))}}static{this.styles=[l,a`
    :host {
      display: flex;
      flex-direction: column;
      height: 100%;
      min-height: 0;
      background: var(--bg-primary, #ffffff);
    }

    alps-toolbar {
      padding: 0 16px;
      gap: 12px;
      background: var(--bg-primary, #fff);
      border-block-end: 1px solid var(--border-color, #e5e7eb);
      z-index: 10;
    }

    .spacer {
      flex: 1;
    }

    .separator,
    ::slotted(.toolbar-separator) {
      width: 1px;
      height: 20px;
      background: var(--border-color);
      margin: 0 8px;
    }

    .body {
      flex: 1;
      padding: var(--detail-panel-padding, 24px);
      overflow-y: auto;
    }

    .footer {
      display: flex;
      flex-shrink: 0;
      align-items: center;
      gap: 8px;
      padding: 12px 16px;
      border-block-start: 1px solid var(--border-color, #e5e7eb);
      background: var(--bg-primary, #fff);
    }

    .footer[hidden] {
      display: none;
    }
  `]}connectedCallback(){if(super.connectedCallback(),document.addEventListener(`keydown`,this.onDocumentKeydown),this.addEventListener(`focusin`,this.onFocusIn),this.addEventListener(`focusout`,this.onFocusOut),!this.hasUpdated){let e=p();this.opener=e instanceof HTMLElement&&!m()?e:null}}disconnectedCallback(){super.disconnectedCallback(),document.removeEventListener(`keydown`,this.onDocumentKeydown),this.removeEventListener(`focusin`,this.onFocusIn),this.removeEventListener(`focusout`,this.onFocusOut);let e=this.opener;e?.isConnected&&(this.focusInside||m())&&!f(e)&&e.focus(),this.focusInside=!1}firstUpdated(){let e=this.back?this.renderRoot.querySelector(`.back-btn`):null;e&&e.updateComplete.then(()=>{this.focusInside||e.focus()})}render(){return o`
      <alps-toolbar ?scrolled=${this.scrolled}>
        ${this.back?o`
          <alps-icon-btn class="back-btn" icon="arrowLeft" title=${this.backLabel} @click=${this.handleBack}></alps-icon-btn>
          <div class="separator"></div>
        `:e}
        <slot name="actions"></slot>
        <div class="spacer"></div>
        <slot name="end"></slot>
      </alps-toolbar>
      <div class="body" part="body" @scroll=${this.handleScroll}>
        <slot></slot>
      </div>
      <div class="footer" ?hidden=${!this.hasFooter}>
        <slot name="footer" @slotchange=${this.handleFooterChange}></slot>
      </div>
    `}};u([i({type:Boolean})],h.prototype,`back`,void 0),u([i()],h.prototype,`backLabel`,void 0),u([r()],h.prototype,`scrolled`,void 0),u([r()],h.prototype,`hasFooter`,void 0),h=u([t(`alps-detail-panel`)],h);