import{S as e,b as t,d as n,f as r,w as i,y as a}from"./lit-DtMl9kg-.js";import{t as o}from"./label-focus-CD9cNhhf.js";import{n as s,t as c}from"./alps-button-DzuRzTt9.js";import{s as l}from"./alps-input-eSWcqwid.js";var u=class extends a{constructor(...e){super(...e),this.value=``,this.placeholder=``,this.label=``,this.inputDir=`auto`,this.rows=0,this.required=!1,this.disabled=!1,this.readOnly=!1,this.autofocus=!1,this.code=!1,this.stopLabelWatch=null}static{this.styles=[s,l,i`
    :host {
      display: block;
      inline-size: 100%;
    }

    /* The field's edge, ground, type and states are fieldStyles'. */
    textarea {
      display: block;
      inline-size: 100%;
      min-block-size: var(--textarea-min-height, 80px);
      margin: 0;
      padding: 8px 12px;
      line-height: 1.5;
      resize: vertical;
    }

    :host([code]) textarea {
      font-family: var(--font-mono, ui-monospace, monospace);
      font-size: 12px;
      white-space: pre;
      overflow-wrap: normal;
    }

  `]}handleInput(e){this.value=e.target.value}handleChange(e){this.value=e.target.value,this.dispatchEvent(new Event(`change`,{bubbles:!0,composed:!0}))}get textarea(){return this.shadowRoot?.querySelector(`textarea`)??null}checkValidity(){return this.textarea?.checkValidity()??!0}reportValidity(){return this.textarea?.reportValidity()??!0}setCustomValidity(e){this.textarea?.setCustomValidity(e)}focus(e){let t=this.textarea;t?t.focus(e):this.updateComplete.then(()=>this.textarea?.focus(e))}connectedCallback(){super.connectedCallback(),this.stopLabelWatch=o(this)}disconnectedCallback(){super.disconnectedCallback(),this.stopLabelWatch?.(),this.stopLabelWatch=null}render(){return e`
      <textarea
        class="field"
        dir=${this.inputDir}
        .value=${this.value}
        placeholder=${this.placeholder||t}
        aria-label=${this.label||t}
        aria-invalid=${this.errorMessage===void 0?t:String(!!this.errorMessage)}
        aria-describedby=${this.errorMessage?`field-error`:t}
        rows=${this.rows||t}
        ?required=${this.required}
        ?disabled=${this.disabled}
        ?readonly=${this.readOnly}
        ?autofocus=${this.autofocus}
        spellcheck=${this.code?`false`:t}
        autocapitalize=${this.code?`none`:t}
        autocorrect=${this.code?`off`:t}
        @input=${this.handleInput}
        @change=${this.handleChange}
      ></textarea>
      ${this.errorMessage?e`<p id="field-error" class="field-error">${this.errorMessage}</p>`:t}
    `}};c([n({type:String})],u.prototype,`value`,void 0),c([n({type:String})],u.prototype,`placeholder`,void 0),c([n({type:String})],u.prototype,`label`,void 0),c([n({type:String,attribute:`input-dir`})],u.prototype,`inputDir`,void 0),c([n({type:Number})],u.prototype,`rows`,void 0),c([n({type:Boolean})],u.prototype,`required`,void 0),c([n({type:Boolean,reflect:!0})],u.prototype,`disabled`,void 0),c([n({type:Boolean,attribute:`readonly`})],u.prototype,`readOnly`,void 0),c([n({type:Boolean})],u.prototype,`autofocus`,void 0),c([n({type:Boolean,reflect:!0})],u.prototype,`code`,void 0),c([n({type:String,attribute:`error-message`})],u.prototype,`errorMessage`,void 0),u=c([r(`alps-textarea`)],u);