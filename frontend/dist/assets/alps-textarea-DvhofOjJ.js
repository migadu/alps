import{_ as e,d as t,g as n,u as r,x as i,y as a}from"./lit-l8X9rfR5.js";import{t as o}from"./label-focus-CD9cNhhf.js";import{n as s,t as c}from"./alps-button-DhD55shp.js";var l=class extends n{constructor(...e){super(...e),this.value=``,this.placeholder=``,this.label=``,this.inputDir=`auto`,this.rows=0,this.required=!1,this.disabled=!1,this.readOnly=!1,this.autofocus=!1,this.code=!1,this.stopLabelWatch=null}static{this.styles=[s,i`
    :host {
      display: block;
      inline-size: 100%;
    }

    textarea {
      display: block;
      box-sizing: border-box;
      inline-size: 100%;
      min-block-size: var(--textarea-min-height, 80px);
      margin: 0;
      padding: 8px 12px;
      background: var(--alps-input-bg, var(--bg-primary, #ffffff));
      border: 1px solid var(--border-color, #e5e7eb);
      border-radius: var(--input-radius, 6px);
      color: var(--text-primary, #111827);
      font-family: var(--font-base, 'Inter', sans-serif);
      font-size: var(--input-font-size, 14px);
      line-height: 1.5;
      resize: vertical;
      outline: none;
      transition: border-color 0.2s ease, box-shadow 0.2s ease;
    }

    :host([code]) textarea {
      font-family: var(--font-mono, ui-monospace, monospace);
      font-size: 12px;
      white-space: pre;
      overflow-wrap: normal;
    }

    textarea::placeholder {
      color: var(--text-muted, #9ca3af);
    }

    /* The transparent outline paints nothing here; forced colors, which drop
       the border colour and the shadow, give it a system colour. */
    textarea:focus {
      border-color: var(--accent-color, #005A9E);
      box-shadow: 0 0 0 2px rgba(0, 90, 158, 0.2);
      outline: 2px solid transparent;
    }

    textarea[aria-invalid='true'] {
      border-color: var(--error, #ef4444);
    }

    textarea:disabled {
      background: var(--bg-tertiary, #f3f4f6);
      cursor: not-allowed;
      opacity: 0.7;
    }

    .field-error {
      color: var(--error-text, var(--text-primary));
      font-size: 13px;
      margin-block: 4px 0;
      overflow-wrap: anywhere;
    }
  `]}handleInput(e){this.value=e.target.value}handleChange(e){this.value=e.target.value,this.dispatchEvent(new Event(`change`,{bubbles:!0,composed:!0}))}get textarea(){return this.shadowRoot?.querySelector(`textarea`)??null}checkValidity(){return this.textarea?.checkValidity()??!0}reportValidity(){return this.textarea?.reportValidity()??!0}setCustomValidity(e){this.textarea?.setCustomValidity(e)}focus(e){let t=this.textarea;t?t.focus(e):this.updateComplete.then(()=>this.textarea?.focus(e))}connectedCallback(){super.connectedCallback(),this.stopLabelWatch=o(this)}disconnectedCallback(){super.disconnectedCallback(),this.stopLabelWatch?.(),this.stopLabelWatch=null}render(){return a`
      <textarea
        dir=${this.inputDir}
        .value=${this.value}
        placeholder=${this.placeholder||e}
        aria-label=${this.label||e}
        aria-invalid=${this.errorMessage===void 0?e:String(!!this.errorMessage)}
        aria-describedby=${this.errorMessage?`field-error`:e}
        rows=${this.rows||e}
        ?required=${this.required}
        ?disabled=${this.disabled}
        ?readonly=${this.readOnly}
        ?autofocus=${this.autofocus}
        spellcheck=${this.code?`false`:e}
        autocapitalize=${this.code?`none`:e}
        autocorrect=${this.code?`off`:e}
        @input=${this.handleInput}
        @change=${this.handleChange}
      ></textarea>
      ${this.errorMessage?a`<p id="field-error" class="field-error">${this.errorMessage}</p>`:e}
    `}};c([r({type:String})],l.prototype,`value`,void 0),c([r({type:String})],l.prototype,`placeholder`,void 0),c([r({type:String})],l.prototype,`label`,void 0),c([r({type:String,attribute:`input-dir`})],l.prototype,`inputDir`,void 0),c([r({type:Number})],l.prototype,`rows`,void 0),c([r({type:Boolean})],l.prototype,`required`,void 0),c([r({type:Boolean,reflect:!0})],l.prototype,`disabled`,void 0),c([r({type:Boolean,attribute:`readonly`})],l.prototype,`readOnly`,void 0),c([r({type:Boolean})],l.prototype,`autofocus`,void 0),c([r({type:Boolean,reflect:!0})],l.prototype,`code`,void 0),c([r({type:String,attribute:`error-message`})],l.prototype,`errorMessage`,void 0),l=c([t(`alps-textarea`)],l);