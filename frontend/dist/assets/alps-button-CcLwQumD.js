import{S as e,T as t,b as n,d as r,f as i,y as a}from"./lit-B0-dox5c.js";import{n as o,t as s,x as c}from"./alps-loader-BF3wDTYW.js";var l=class extends a{focus(e){let t=this.renderRoot?.querySelector(`button`);t?t.focus(e):this.updateComplete.then(()=>this.renderRoot.querySelector(`button`)?.focus(e))}constructor(){super(),this.variant=`normal`,this.icon=``,this.disabled=!1,this.spinning=!1,this.busy=!1,this.type=`button`,this.title=``,this.fullWidth=!1,this.label=``,this.haspopup=``,this.caret=!1,this.form=``,this.handleClick=e=>{if(this.disabled||this.spinning||this.busy)e.preventDefault(),e.stopImmediatePropagation();else if(this.type===`submit`){let t=this.form?this.getRootNode().getElementById(this.form):this.closest(`form`);t&&(e.preventDefault(),t.requestSubmit())}else if(this.type===`reset`){let t=this.closest(`form`);t&&(e.preventDefault(),t.reset())}},this.addEventListener(`click`,this.handleClick)}static{this.styles=[o,t`
    /* It can be narrower than its text, which then ends as the page's own
       rule for it says, an ellipsis for one. */
    :host {
      display: inline-flex;
      min-inline-size: 0;
      max-inline-size: 100%;
    }

    :host([full-width]) {
      display: flex;
      width: 100%;
    }

    :host([full-width]) button {
      width: 100%;
    }

    button {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: var(--btn-gap, 8px);
      font-family: inherit;
      font-size: var(--btn-font-size, 14px);
      font-weight: 500;
      border-radius: var(--btn-radius, 4px);
      corner-shape: var(--btn-corner-shape, round);
      padding: var(--btn-padding, 8px 16px);
      cursor: pointer;
      transition: background-color 0.2s ease, border-color 0.2s ease, color 0.2s ease, transform 0.2s ease;
      box-sizing: border-box;
      line-height: normal;
      outline: none;
      min-inline-size: 0;
      max-inline-size: 100%;
    }

    /* Keyboard focus, in the accent the list rows' cursor is drawn in. Not on
       a pointer press, which :focus would ring too. */
    button:focus-visible {
      outline: 2px solid var(--accent-color, #005A9E);
      outline-offset: 2px;
    }

    button:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }

    /* Busy: drawn as turned off, with its spinner, and still focusable. */
    :host([busy]) {
      cursor: progress;
    }

    :host([busy]) button {
      opacity: 0.5;
      pointer-events: none;
    }

    button:active:not(:disabled) {
      transform: var(--btn-pressed, scale(0.98));
    }

    /* Variant: Normal (Default) */
    :host([variant="normal"]) button {
      background-color: var(--btn-normal-bg, transparent);
      color: var(--text-primary, #111827);
      border: var(--btn-border-width, 1px) solid var(--btn-border-color, var(--border-color, #e5e7eb));
      box-shadow: var(--btn-shadow, none);
    }
    
    @media (hover: hover) {
      :host([variant="normal"]) button:hover:not(:disabled) {
        background-color: var(--bg-tertiary, #f3f4f6);
      }
    }

    /* Variant: Primary */
    :host([variant="primary"]) button {
      background-color: var(--accent-fill, #3b82f6);
      color: #ffffff;
      border: var(--btn-border-width, 1px) solid var(--accent-fill-border, transparent);
      box-shadow: var(--btn-shadow, none);
    }
    
    @media (hover: hover) {
      :host([variant="primary"]) button:hover:not(:disabled) {
        background-color: var(--accent-fill-hover, #2563eb);
      }
    }

    @supports (color: color(from red xyz x y z)) and (opacity: sign(1)) {
      :host([variant="primary"]) button {
        --wcag-y-threshold: 0.17913;
        --y: max(0, sign(var(--wcag-y-threshold) - y));
        color: color(from var(--accent-fill, #3b82f6) xyz calc(var(--y) * 0.9505) var(--y) calc(var(--y) * 1.089));
      }

      @media (hover: hover) {
        :host([variant="primary"]) button:hover:not(:disabled) {
          color: color(from var(--accent-fill-hover, #2563eb) xyz calc(var(--y) * 0.9505) var(--y) calc(var(--y) * 1.089));
        }
      }
    }

    @supports (color: contrast-color(red)) {
      :host([variant="primary"]) button {
        color: contrast-color(var(--accent-fill, #3b82f6));
      }

      @media (hover: hover) {
        :host([variant="primary"]) button:hover:not(:disabled) {
          color: contrast-color(var(--accent-fill-hover, #2563eb));
        }
      }
    }

    /* Variant: Danger */
    :host([variant="danger"]) button {
      background-color: transparent;
      color: var(--error, #ef4444);
      border: var(--btn-border-width, 1px) solid var(--btn-border-color, var(--border-color, #e5e7eb));
      box-shadow: var(--btn-shadow, none);
    }
    
    @media (hover: hover) {
      :host([variant="danger"]) button:hover:not(:disabled) {
        background-color: var(--hover-color, rgba(0, 0, 0, 0.05));
      }
    }

    /* Variant: Text */
    :host([variant="text"]) button {
      background-color: transparent;
      color: var(--text-muted, #6b7280);
      border: var(--btn-border-width, 1px) solid transparent;
    }
    
    @media (hover: hover) {
      :host([variant="text"]) button:hover:not(:disabled) {
        color: var(--text-primary, #111827);
        background-color: var(--hover-color, rgba(0, 0, 0, 0.05));
      }
    }

    /* A theme whose buttons cast a shadow presses them into it, and lays a
       disabled one flat. After the variants, which cast the shadow. */
    :host button:active:not(:disabled),
    :host button:disabled {
      box-shadow: none;
    }

    /* Icons and Spinners */
    .icon-container {
      display: flex;
      align-items: center;
      justify-content: center;
      width: var(--btn-icon-size, 18px);
      height: var(--btn-icon-size, 18px);
    }

    .icon-container svg {
      width: 100%;
      height: 100%;
      fill: currentColor;
    }

    /* At work, the app's spinner takes the icon's place, at the icon's size. */
    .icon-container alps-loader {
      --loader-size: var(--btn-icon-size, 18px);
    }

    /* A spinner no icon made room for does not make the button taller. Where
       the button is to keep its width too, as in a bar whose text would wrap
       anew, --btn-spinner-position: absolute puts it in the middle, over the
       text that --btn-busy-text: transparent hides. */
    .icon-container.added {
      position: var(--btn-spinner-position, static);
      margin-block: -4px;
    }

    .icon-container.added + .content {
      color: var(--btn-busy-text, inherit);
    }

    /* On the accent fill the logo colour would vanish: the spinner takes the
       button's white text instead. */
    :host([variant="primary"]) alps-loader {
      --logo-color: currentColor;
    }
    
    /* Slot wrapper for proper alignment */
    .content {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      white-space: nowrap;
      min-inline-size: 0;
    }

    /* A toggle switched on: in the accent, as a selected choice is, over
       whichever variant it has. */
    :host([variant]) button[aria-pressed="true"] {
      color: var(--accent-color, #005a9e);
      border-color: currentColor;
    }

    .caret {
      display: flex;
      flex: none;
      color: var(--btn-caret-color, var(--text-muted, #6b7280));
    }

    .caret svg {
      width: var(--btn-caret-size, 16px);
      height: var(--btn-caret-size, 16px);
      fill: currentColor;
    }
  `]}render(){return e`
      <button 
        type=${this.type}
        title=${this.title}
        ?disabled=${this.disabled||this.spinning}
        aria-disabled=${this.busy?`true`:n}
        aria-label=${this.label||n}
        aria-expanded=${this.expanded===void 0?n:String(this.expanded)}
        aria-haspopup=${this.haspopup||n}
        aria-pressed=${this.pressed===void 0?n:String(this.pressed)}
        part="button"
      >
        ${this.spinning||this.busy?e`
          <span class="icon-container ${this.icon?``:`added`}"><alps-loader></alps-loader></span>
        `:this.icon?e`
          <span class="icon-container">
            ${c(this.icon)}
          </span>
        `:``}
        <span class="content"><slot></slot></span>
        ${this.caret?e`<span class="caret" part="caret" aria-hidden="true">${c(`caretDown`)}</span>`:n}
      </button>
    `}};s([r({type:String,reflect:!0})],l.prototype,`variant`,void 0),s([r({type:String})],l.prototype,`icon`,void 0),s([r({type:Boolean,reflect:!0})],l.prototype,`disabled`,void 0),s([r({type:Boolean,reflect:!0})],l.prototype,`spinning`,void 0),s([r({type:Boolean,reflect:!0})],l.prototype,`busy`,void 0),s([r({type:String})],l.prototype,`type`,void 0),s([r({type:String})],l.prototype,`title`,void 0),s([r({type:Boolean,attribute:`full-width`,reflect:!0})],l.prototype,`fullWidth`,void 0),s([r({type:String})],l.prototype,`label`,void 0),s([r({attribute:!1})],l.prototype,`expanded`,void 0),s([r({type:String})],l.prototype,`haspopup`,void 0),s([r({type:Boolean,reflect:!0})],l.prototype,`caret`,void 0),s([r({attribute:!1})],l.prototype,`pressed`,void 0),s([r({type:String})],l.prototype,`form`,void 0),l=s([i(`alps-button`)],l);