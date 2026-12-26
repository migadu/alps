import{S as e,T as t,b as n,d as r,f as i,u as a,y as o}from"./lit-B0-dox5c.js";import{f as s}from"./index-CGeb1wQD.js";import{n as c,t as l}from"./alps-loader-B7vf1Ltq.js";import{a as u,i as d,n as f,r as p}from"./alps-input-DpcVaD3o.js";import{i as m}from"./ui-confirm-Bd3bjZ9Q.js";var h=class extends o{constructor(...e){super(...e),this.back=!1,this.backLabel=``,this.scrolled=!1,this.hasCenter=!1,this.hasFooter=!1,this.opener=null,this.focusInside=!1,this.handleScroll=e=>{let t=e.currentTarget.scrollTop>0;this.scrolled!==t&&(this.scrolled=t)},this.handleCenterChange=e=>{this.hasCenter=e.target.assignedElements({flatten:!0}).length>0},this.handleFooterChange=e=>{this.hasFooter=e.target.assignedElements().length>0},this.handleBack=()=>{this.dispatchEvent(new CustomEvent(`panel-back`))},this.onFocusIn=()=>{this.focusInside=!0},this.onFocusOut=e=>{let t=e.relatedTarget;t instanceof Node&&t!==this&&!this.contains(t)&&(this.focusInside=!1)},this.onDocumentKeydown=e=>{e.key!==`Escape`||e.defaultPrevented||u(e)||m()||s(window.location.hash)||e.composedPath().some(e=>e instanceof HTMLElement&&e.localName===`alps-floating-composer`)||(e.preventDefault(),this.dispatchEvent(new CustomEvent(`panel-escape`)))}}static{this.styles=[c,t`
    :host {
      display: flex;
      flex-direction: column;
      height: 100%;
      min-height: 0;
      background: var(--detail-bg, var(--bg-primary, #ffffff));
    }

    alps-toolbar {
      padding: 0 16px;
      gap: 12px;
      background: var(--detail-bg, var(--bg-primary, #fff));
      border-block-end: 1px solid var(--border-color, #e5e7eb);
      z-index: 10;
    }

    .start {
      display: flex;
      align-items: center;
      gap: 12px;
      flex: 1 1 auto;
      min-inline-size: 0;
    }

    .center {
      display: flex;
      align-items: center;
      justify-content: center;
      flex: none;
    }

    .center[hidden] {
      display: none;
    }

    .end {
      display: flex;
      align-items: center;
      gap: 12px;
      flex: none;
      margin-inline-start: auto;
    }

    alps-toolbar.has-center {
      display: grid;
      grid-template-columns: minmax(auto, 1fr) auto minmax(0, 1fr);
      align-items: center;
      gap: 8px;
    }

    alps-toolbar.has-center .start {
      flex: none;
      justify-self: start;
    }

    alps-toolbar.has-center .center {
      justify-self: center;
    }

    alps-toolbar.has-center .end {
      margin-inline-start: 0;
      justify-self: end;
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
      background: var(--detail-bg, var(--bg-primary, #fff));
    }

    .footer[hidden] {
      display: none;
    }
  `]}connectedCallback(){if(super.connectedCallback(),document.addEventListener(`keydown`,this.onDocumentKeydown),this.addEventListener(`focusin`,this.onFocusIn),this.addEventListener(`focusout`,this.onFocusOut),!this.hasUpdated){if(this.returnFocusTo!==void 0)this.opener=this.returnFocusTo;else{let e=f();this.opener=e instanceof HTMLElement&&!p()?e:null}}}disconnectedCallback(){super.disconnectedCallback(),document.removeEventListener(`keydown`,this.onDocumentKeydown),this.removeEventListener(`focusin`,this.onFocusIn),this.removeEventListener(`focusout`,this.onFocusOut);let e=this.opener;e?.isConnected&&(this.focusInside||p())&&!d(e)&&e.focus(),this.focusInside=!1}hasSlottedCenter(){let e=this.renderRoot.querySelector(`slot[name="center"]`);return e?e.assignedElements({flatten:!0}).length>0:[...this.children].some(e=>e.getAttribute(`slot`)===`center`&&(e instanceof HTMLSlotElement?e.assignedElements({flatten:!0}).length>0:!0))}willUpdate(e){this.hasUpdated||(this.hasCenter=this.hasSlottedCenter()),e.has(`returnFocusTo`)&&this.returnFocusTo!==void 0&&(this.opener=this.returnFocusTo)}firstUpdated(){let e=this.back?this.renderRoot.querySelector(`.back-btn`):null;e&&e.updateComplete.then(()=>{this.focusInside||e.focus()})}render(){return e`
      <alps-toolbar ?scrolled=${this.scrolled} class=${this.hasCenter?`has-center`:``}>
        <div class="start">
          ${this.back?e`
            <alps-icon-btn class="back-btn" icon="arrowLeft" title=${this.backLabel} @click=${this.handleBack}></alps-icon-btn>
            <div class="separator"></div>
          `:n}
          <slot name="actions"></slot>
        </div>
        <div class="center" ?hidden=${!this.hasCenter}>
          <slot name="center" @slotchange=${this.handleCenterChange}></slot>
        </div>
        <div class="end">
          <slot name="end"></slot>
        </div>
      </alps-toolbar>
      <div class="body" part="body" @scroll=${this.handleScroll}>
        <slot></slot>
      </div>
      <div class="footer" ?hidden=${!this.hasFooter}>
        <slot name="footer" @slotchange=${this.handleFooterChange}></slot>
      </div>
    `}};l([r({type:Boolean})],h.prototype,`back`,void 0),l([r()],h.prototype,`backLabel`,void 0),l([r({attribute:!1})],h.prototype,`returnFocusTo`,void 0),l([a()],h.prototype,`scrolled`,void 0),l([a()],h.prototype,`hasCenter`,void 0),l([a()],h.prototype,`hasFooter`,void 0),h=l([i(`alps-detail-panel`)],h);