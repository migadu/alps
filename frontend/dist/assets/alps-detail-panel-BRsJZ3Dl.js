import{S as e,_ as t,b as n,d as r,f as i,u as a,v as o}from"./lit-C1JpwTAY.js";import"./index-D5vjPDVh.js";import"./alps-icon-btn-m8LAztUH.js";import{n as s,t as c}from"./alps-button-DJ1vDbva.js";var l=class extends t{constructor(...e){super(...e),this.back=!1,this.backLabel=``,this.scrolled=!1,this.hasFooter=!1,this.handleScroll=e=>{let t=e.currentTarget.scrollTop>0;this.scrolled!==t&&(this.scrolled=t)},this.handleFooterChange=e=>{this.hasFooter=e.target.assignedElements().length>0},this.handleBack=()=>{this.dispatchEvent(new CustomEvent(`panel-back`))}}static{this.styles=[s,e`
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
  `]}render(){return n`
      <alps-toolbar ?scrolled=${this.scrolled}>
        ${this.back?n`
          <alps-icon-btn icon="arrowLeft" title=${this.backLabel} @click=${this.handleBack}></alps-icon-btn>
          <div class="separator"></div>
        `:o}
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
    `}};c([r({type:Boolean})],l.prototype,`back`,void 0),c([r()],l.prototype,`backLabel`,void 0),c([a()],l.prototype,`scrolled`,void 0),c([a()],l.prototype,`hasFooter`,void 0),l=c([i(`alps-detail-panel`)],l);