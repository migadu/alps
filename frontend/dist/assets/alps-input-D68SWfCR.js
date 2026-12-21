import{S as e,T as t,b as n,d as r,f as i,h as a,u as o,y as s}from"./lit-B0-dox5c.js";import{a as c,n as l,t as u,x as d}from"./alps-button-BH7gSkeL.js";import{t as f}from"./label-focus-CD9cNhhf.js";var p=t`
  .field {
    box-sizing: border-box;
    background: var(--alps-input-bg, var(--bg-primary, #ffffff));
    border: var(--input-border-width, 1px) solid var(--input-border-color, var(--border-color, #e5e7eb));
    border-radius: var(--input-radius, 6px);
    color: var(--text-primary, #111827);
    font-family: var(--font-base, 'Inter', sans-serif);
    font-size: var(--input-font-size, 14px);
    outline: none;
    transition: border-color 0.2s ease, box-shadow 0.2s ease;
  }

  .field::placeholder {
    color: var(--text-muted, #9ca3af);
  }

  .field[aria-invalid='true'] {
    border-color: var(--error, #ef4444);
  }

  /* As alps-select shows a field that cannot be changed. */
  .field:disabled {
    background: var(--bg-tertiary, #f3f4f6);
    cursor: not-allowed;
    opacity: 0.7;
  }

  /* The transparent outline paints nothing here; forced colors, which drop
     the border colour and the shadow, give it a system colour. */
  .field:focus {
    border-color: var(--accent-color, #005A9E);
    box-shadow: 0 0 0 2px rgba(0, 90, 158, 0.2);
    outline: 2px solid transparent;
  }

  .field-error {
    color: var(--error-text, var(--text-primary));
    font-size: 13px;
    margin-block: 4px 0;
    overflow-wrap: anywhere;
  }
`,m=new Set([``,`text`,`search`,`url`,`email`,`password`,`tel`,`number`]);function h(e){if(!e)return!1;if(e.isContentEditable)return!0;let t=e.tagName;if(t===`TEXTAREA`||t===`SELECT`)return!0;if(t===`INPUT`)return m.has((e.type||``).toLowerCase());let n=e.getAttribute(`role`);return n===`textbox`||n===`searchbox`}function g(e){return e?e.tagName===`TEXTAREA`||e.isContentEditable:!1}function _(e){return e.isComposing||e.keyCode===229}function v(){let e=document.activeElement;for(;e?.shadowRoot?.activeElement;)e=e.shadowRoot.activeElement;return e}function y(e){for(let t=v();t;t=t instanceof ShadowRoot?t.host:t.parentNode)if(t===e)return!0;return!1}function b(){let e=v();return!e||e===document.body||e===document.documentElement}var x=new Set([`password`,`email`,`url`,`number`,`tel`,`date`,`datetime-local`,`time`,`month`,`week`]),S=class extends s{constructor(...e){super(...e),this._handleI18nChange=()=>this.requestUpdate(),this.type=`text`,this.inputDir=``,this.value=``,this.name=``,this.placeholder=``,this.required=!1,this.disabled=!1,this.maxLength=-1,this.autocomplete=``,this.inputModeHint=``,this.enterKeyHint=``,this.inputId=``,this.label=``,this.icon=``,this.clearable=!1,this.autofocus=!1,this.min=``,this.max=``,this.step=``,this.suggestions=[],this.plain=!1,this.showPassword=!1,this.stopLabelWatch=null}static{this.styles=[l,p,t`
    :host {
      display: block;
      width: 100%;
      position: relative;
    }

    .input-wrapper {
      position: relative;
      display: flex;
      align-items: center;
      width: 100%;
      --input-leading-space: 12px;
      --input-trailing-space: 12px;
    }

    /* The field's edge, ground, type and states are fieldStyles'. */
    input {
      width: 100%;
      height: 36px;
      padding-block: 0;
      padding-left: var(--input-leading-space);
      padding-right: var(--input-trailing-space);
    }

    /* Room for the icon and the action button, on the sides the INTERFACE
       puts them. Taken from the host's direction, not the input's: the input
       carries its value's direction, and logical padding there would put an
       address's room on the wrong side of a right-to-left field. */
    :host(:dir(rtl)) input {
      padding-left: var(--input-trailing-space);
      padding-right: var(--input-leading-space);
    }

    :host([plain]) .input-wrapper {
      --input-leading-space: 0px;
      --input-trailing-space: 0px;
    }

    :host([plain]) input,
    :host([plain]) input:focus,
    :host([plain]) input:disabled {
      height: auto;
      padding-block: 8px;
      background: transparent;
      border: none;
      border-radius: 0;
      box-shadow: none;
      outline: none;
    }

    .has-left-icon { --input-leading-space: 36px; }
    .has-right-icon { --input-trailing-space: 36px; }

    /* An empty left-to-right field still shows the interface's placeholder,
       on the interface's side. */
    :host(:dir(rtl)) input[dir='ltr']:placeholder-shown {
      text-align: right;
    }

    .icon-left {
      position: absolute;
      inset-inline-start: 10px;
      display: flex;
      align-items: center;
      justify-content: center;
      width: 16px;
      height: 16px;
      color: var(--text-muted, #9ca3af);
      pointer-events: none;
    }

    .icon-left svg {
      width: 100%;
      height: 100%;
      fill: currentColor;
    }

    .action-btn {
      position: absolute;
      inset-inline-end: 6px;
      display: flex;
      align-items: center;
      justify-content: center;
      width: 24px;
      height: 24px;
      color: var(--text-muted, #9ca3af);
      cursor: pointer;
      background: transparent;
      border: none;
      padding: 0;
      border-radius: var(--radius-sm, 4px);
      transition: color 0.2s ease, background 0.2s ease;
      outline: none;
    }

    .action-btn:focus-visible {
      outline: 2px solid var(--accent-color, #005A9E);
      outline-offset: 2px;
    }

    .action-btn:hover {
      color: var(--text-primary, #111827);
      background: var(--bg-tertiary, #f3f4f6);
    }

    .action-btn svg {
      width: 16px;
      height: 16px;
      fill: currentColor;
    }
  `]}handleInput(e){let t=e.target;this.value=t.value}handleChange(e){let t=e.target;this.value=t.value,this.dispatchEvent(new Event(`change`,{bubbles:!0,composed:!0}))}togglePassword(){this.disabled||(this.showPassword=!this.showPassword)}handleClear(){this.disabled||(this.value=``,this.dispatchEvent(new Event(`input`,{bubbles:!0,composed:!0})),this.dispatchEvent(new Event(`change`,{bubbles:!0,composed:!0})),this.dispatchEvent(new Event(`clear`,{bubbles:!0,composed:!0})))}handleKeyDown(e){if(!this.disabled&&e.key===`Enter`&&!_(e)){let t=this.closest(`form`);t&&(e.preventDefault(),t.requestSubmit())}}checkValidity(){let e=this.shadowRoot?.querySelector(`input`);return!e||e.checkValidity()}reportValidity(){let e=this.shadowRoot?.querySelector(`input`);return!e||e.reportValidity()}setCustomValidity(e){this.shadowRoot?.querySelector(`input`)?.setCustomValidity(e)}get valueAsNumber(){let e=this.shadowRoot?.querySelector(`input`);return e?e.valueAsNumber:this.value===``?NaN:Number(this.value)}focus(e){let t=this.shadowRoot?.querySelector(`input`);t?t.focus(e):this.updateComplete.then(()=>this.shadowRoot?.querySelector(`input`)?.focus(e))}connectedCallback(){super.connectedCallback(),this.i18nStore?.addEventListener(`change`,this._handleI18nChange),this.stopLabelWatch=f(this)}disconnectedCallback(){super.disconnectedCallback(),this.i18nStore?.removeEventListener(`change`,this._handleI18nChange),this.stopLabelWatch?.(),this.stopLabelWatch=null,this.showPassword=!1}willUpdate(e){e.has(`value`)&&!this.value&&(this.showPassword=!1)}render(){let t=this.type===`password`,r=t&&this.showPassword?`text`:this.type,i=this.icon||(this.type===`email`?`at`:``),a=this.inputDir||(x.has(this.type)?`ltr`:`auto`),o=this.autocomplete.split(/\s+/),s=[`url`,`email`,`password`].includes(this.type)||o.includes(`username`)||o.includes(`one-time-code`);return e`
      <div class="input-wrapper ${i?`has-left-icon`:``} ${(t||this.clearable)&&this.value?`has-right-icon`:``}">
        ${i?e`
          <span class="icon-left">
            ${d(i)}
          </span>
        `:``}

        <input
          class="field"
          id=${this.inputId||``}
          type=${r} 
          dir=${a}
          .value=${this.value}
          name=${this.name||n}
          placeholder=${this.placeholder}
          aria-label=${this.label||n}
          aria-invalid=${this.errorMessage===void 0?n:String(!!this.errorMessage)}
          aria-describedby=${this.errorMessage?`field-error`:n}
          inputmode=${this.inputModeHint||n}
          enterkeyhint=${this.enterKeyHint||n}
          ?required=${this.required}
          ?disabled=${this.disabled}
          maxlength=${this.maxLength>=0?this.maxLength:n}
          min=${this.min||n}
          max=${this.max||n}
          step=${this.step||n}
          list=${this.suggestions.length?`suggestions`:n}
          ?autofocus=${this.autofocus}
          autocomplete=${this.autocomplete}
          autocorrect=${s?`off`:n}
          autocapitalize=${s?`none`:n}
          spellcheck=${s?`false`:n}
          @input=${this.handleInput}
          @change=${this.handleChange}
          @keydown=${this.handleKeyDown}
        />

        ${t&&this.value?e`
          <button 
            type="button" 
            class="action-btn" 
            @click=${this.togglePassword}
            ?disabled=${this.disabled}
            aria-pressed=${this.showPassword}
            title=${this.showPassword?this.i18nStore?.t(`general.hidePassword`)||`Hide password`:this.i18nStore?.t(`general.showPassword`)||`Show password`}
            tabindex="-1"
          >
            ${d(this.showPassword?`eyeSlash`:`eye`)}
          </button>
        `:this.clearable&&this.value?e`
          <button 
            type="button" 
            class="action-btn" 
            @click=${this.handleClear}
            ?disabled=${this.disabled}
            title=${this.i18nStore?.t(`general.clear`)||`Clear`}
            tabindex="-1"
          >
            ${d(`x`)}
          </button>
        `:``}
      </div>
      ${this.suggestions.length?e`
        <datalist id="suggestions">
          ${this.suggestions.map(t=>e`<option value=${t}></option>`)}
        </datalist>
      `:n}
      ${this.errorMessage?e`<p id="field-error" class="field-error">${this.errorMessage}</p>`:n}
    `}};u([a({context:c})],S.prototype,`i18nStore`,void 0),u([r({type:String})],S.prototype,`type`,void 0),u([r({type:String,attribute:`input-dir`})],S.prototype,`inputDir`,void 0),u([r({type:String})],S.prototype,`value`,void 0),u([r({type:String})],S.prototype,`name`,void 0),u([r({type:String})],S.prototype,`placeholder`,void 0),u([r({type:Boolean})],S.prototype,`required`,void 0),u([r({type:Boolean,reflect:!0})],S.prototype,`disabled`,void 0),u([r({type:Number,attribute:`maxlength`})],S.prototype,`maxLength`,void 0),u([r({type:String})],S.prototype,`autocomplete`,void 0),u([r({type:String,attribute:`input-mode`})],S.prototype,`inputModeHint`,void 0),u([r({type:String,attribute:`enterkeyhint`})],S.prototype,`enterKeyHint`,void 0),u([r({type:String,attribute:`error-message`})],S.prototype,`errorMessage`,void 0),u([r({type:String})],S.prototype,`inputId`,void 0),u([r({type:String})],S.prototype,`label`,void 0),u([r({type:String})],S.prototype,`icon`,void 0),u([r({type:Boolean})],S.prototype,`clearable`,void 0),u([r({type:Boolean})],S.prototype,`autofocus`,void 0),u([r({type:String})],S.prototype,`min`,void 0),u([r({type:String})],S.prototype,`max`,void 0),u([r({type:String})],S.prototype,`step`,void 0),u([r({attribute:!1})],S.prototype,`suggestions`,void 0),u([r({type:Boolean,reflect:!0})],S.prototype,`plain`,void 0),u([o()],S.prototype,`showPassword`,void 0),S=u([i(`alps-input`)],S);export{_ as a,y as i,v as n,g as o,b as r,p as s,h as t};