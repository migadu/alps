import{S as e,T as t,b as n,d as r,f as i,h as a,u as o,y as s}from"./lit-B0-dox5c.js";import{a as c,n as l,t as u,x as d}from"./alps-loader-BF3wDTYW.js";import{t as f}from"./label-focus-CD9cNhhf.js";import{_ as p,f as m,g as h,h as g,p as _,v}from"./flags-C3IKnloJ.js";import{i as y}from"./plugin-registry-DaCKdhBz.js";import{C as b}from"./index-B8gRHVrH.js";import{a as x}from"./alps-input-DwZo-F5j.js";var S=class extends s{constructor(...e){super(...e),this.addresses=[],this.disabled=!1,this.contactGroups=!1,this.label=``,this.outlined=!1,this.inputText=``,this.suggestions=[],this.focusedSuggestionIndex=-1,this._suggestionTimeout=null,this._suggestionSeq=0,this._hideTimeout=null,this.stopLabelWatch=null,this._handleI18nChange=()=>this.requestUpdate()}focus(){let e=this.shadowRoot?.querySelector(`input`);e&&e.focus()}connectedCallback(){super.connectedCallback(),this.i18nStore?.addEventListener(`change`,this._handleI18nChange),this.stopLabelWatch=f(this)}disconnectedCallback(){super.disconnectedCallback(),this.i18nStore?.removeEventListener(`change`,this._handleI18nChange),this.stopLabelWatch?.(),this.stopLabelWatch=null,this._cancelSuggestions(),this._hideTimeout!==null&&(window.clearTimeout(this._hideTimeout),this._hideTimeout=null)}get hasPendingAddress(){let e=this.inputText.trim();return!!e&&this._isValidEmail(e)}commitPending(){this.hasPendingAddress&&this._addAddress(this.inputText.trim(),!1)}updated(e){if(super.updated(e),e.has(`focusedSuggestionIndex`)&&this.focusedSuggestionIndex>=0){let e=this.shadowRoot?.querySelector(`.dropdown-item.active`);e&&e.scrollIntoView({block:`nearest`})}}_isBlockedAddress(e){let t=e.trim();if(t.endsWith(`>`)){let e=t.lastIndexOf(`<`);e!==-1&&(t=t.substring(e+1,t.length-1))}let n=t.toLowerCase();return n.startsWith(`noreply`)||n.startsWith(`no-reply`)||n.startsWith(`mailer-daemon`)}_isValidEmail(e){if(this._isBlockedAddress(e))return!1;let t=e.trim();return!!(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t)||/^.*?<[^\s@]+@[^\s@]+\.[^\s@]+>$/.test(t))}_displayAddr(t){let{name:n,email:r}=p(t);return g(r).warning?e`${n?e`<bdi>${n}</bdi> &lt;`:``}${m(r)}${n?`>`:``}${_(r,this.i18nStore)}`:n?e`<bdi>${n}</bdi>`:m(r)}_cancelSuggestions(){this._suggestionTimeout!==null&&(window.clearTimeout(this._suggestionTimeout),this._suggestionTimeout=null),this._suggestionSeq++}_handleInput(e){let t=e.target;if(this.inputText=t.value,this._cancelSuggestions(),this.inputText.trim().length>1){let e=this._suggestionSeq,t=this.inputText.trim(),n=this.extraSuggestions;n&&(this.suggestions=[],this.focusedSuggestionIndex=-1),this._suggestionTimeout=window.setTimeout(async()=>{this._suggestionTimeout=null,n&&n(t).then(t=>this._appendSuggestions(e,t),()=>{});try{let r=await y.invokeHookAsync(`composer:suggest`,this.contactGroups?{query:t,contactGroups:!0}:{query:t});if(e!==this._suggestionSeq)return;n?this._appendSuggestions(e,r.flat()):(this.suggestions=r.flat(),this.focusedSuggestionIndex=-1)}catch(t){if(e!==this._suggestionSeq)return;console.error(`Failed to get suggestions`,t),n||(this.suggestions=[],this.focusedSuggestionIndex=-1)}},300)}else this.suggestions=[],this.focusedSuggestionIndex=-1}_appendSuggestions(e,t){if(e!==this._suggestionSeq)return;let n=new Set(this.suggestions.flatMap(e=>`address`in e?[e.address.toLowerCase()]:[])),r=[];for(let e of t){if(`address`in e){let t=e.address.toLowerCase();if(n.has(t))continue;n.add(t)}r.push(e)}this.suggestions=[...this.suggestions,...r]}_handleKeyDown(e){if(x(e))return;let t=this.inputText.trim();if(this.suggestions.length>0){if(e.key===`ArrowDown`){e.preventDefault(),this._cancelSuggestions(),this.focusedSuggestionIndex=Math.min(this.focusedSuggestionIndex+1,this.suggestions.length-1);return}if(e.key===`ArrowUp`){e.preventDefault(),this._cancelSuggestions(),this.focusedSuggestionIndex=Math.max(this.focusedSuggestionIndex-1,-1);return}if(e.key===`Enter`&&this.focusedSuggestionIndex>=0){e.preventDefault(),this._chooseSuggestion(this.suggestions[this.focusedSuggestionIndex]);return}if(e.key===`Escape`){e.preventDefault(),this._cancelSuggestions(),this.suggestions=[],this.focusedSuggestionIndex=-1;return}}if(e.key===`Enter`&&t)e.preventDefault(),this._isValidEmail(t)&&this._addAddress(t);else if((e.key===` `||e.key===`,`)&&t)this._isValidEmail(t)&&(e.preventDefault(),this._addAddress(t));else if(e.key===`Backspace`&&!this.inputText&&this.addresses.length>0){let e=this.addresses[this.addresses.length-1];this._removeAddress(e),this.inputText=e+` `}}_addAddress(e,t=!0){let n=!this.addresses.includes(e);return n&&(this.addresses=[...this.addresses,e],this._notifyChange()),this._finishAddressEntry(t),n}_chooseSuggestion(e){if(`address`in e){this._addAddress(v(e.name,e.address))&&this.dispatchEvent(new CustomEvent(`suggestion-selected`,{detail:e}));return}let t=new Set(this.addresses.map(e=>p(e).email.toLowerCase())),n=[];for(let r of e.members){let e=r.address.toLowerCase();t.has(e)||(t.add(e),n.push(v(r.name,r.address)))}n.length>0&&(this.addresses=[...this.addresses,...n],this._notifyChange()),this._finishAddressEntry()}_finishAddressEntry(e=!0){this.inputText=``,this._cancelSuggestions(),this.suggestions=[],this.focusedSuggestionIndex=-1,e&&this.focus()}_removeAddress(e){this.addresses=this.addresses.filter(t=>t!==e),this._notifyChange()}_notifyChange(){this.dispatchEvent(new CustomEvent(`addresses-changed`,{detail:{addresses:this.addresses},bubbles:!0,composed:!0}))}_handleBlur(){this.commitPending(),this._hideTimeout!==null&&window.clearTimeout(this._hideTimeout),this._hideTimeout=window.setTimeout(()=>{this._hideTimeout=null,this.suggestions=[],this.focusedSuggestionIndex=-1},150)}static{this.styles=[l,b,h,t`
    :host {
      display: block;
      width: 100%;
      position: relative;
      font-family: inherit;
    }

    .address-container {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      min-height: 32px;
      cursor: text;
    }

    /* alps-input's box, from the field tokens fieldStyles reads, its focus
       ring included: shown while the focus is anywhere in the box. */
    :host([outlined]) .address-container {
      min-height: 36px;
      box-sizing: border-box;
      padding-block: 3px;
      padding-inline: 8px;
      gap: 6px;
      background: var(--alps-input-bg, var(--bg-primary, #ffffff));
      border: var(--input-border-width, 1px) solid var(--input-border-color, var(--border-color, #e5e7eb));
      border-radius: var(--input-radius, 6px);
    }

    :host([outlined]) .address-container:focus-within {
      border-color: var(--accent-color, #005A9E);
      box-shadow: 0 0 0 2px rgba(0, 90, 158, 0.2);
    }

    .pill {
      display: flex;
      align-items: center;
      background: var(--bg-selected);
      border: none;
      border-radius: var(--radius-sm, 4px);
      padding-block: 2px;
      padding-inline: 6px 2px;
      font-size: 13px;
      font-weight: 600;
      color: var(--accent-hover);
      gap: 4px;
    }

    .pill-addr {
      font-size: 13px;
      line-height: 1;
    }

    .pill-note {
      border-inline-start: 1px solid currentColor;
      padding-inline-start: 4px;
      font-weight: normal;
      overflow-wrap: anywhere;
    }

    .pill-remove {
      background: none;
      border: none;
      color: var(--accent-hover);
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 2px;
      border-radius: var(--radius-sm, 4px);
    }

    .pill-remove svg {
      width: 14px;
      height: 14px;
    }

    .pill-remove:hover {
      color: var(--text-color);
    }

    .input-container {
      flex: 1;
      min-width: 8px;
      position: relative;
    }

    .input-wrapper {
      width: 100%;
      display: flex;
    }

    .input-container:focus-within,
    .input-container.has-value {
      min-width: 144px;
    }

    .suggestions-dropdown {
      position: absolute;
      top: 100%;
      inset-inline-start: 0;
      z-index: 40010;
      min-width: 200px;
      max-width: 320px;
      background: var(--bg-primary, #ffffff);
      border: var(--raised-border-width, 1px) solid var(--raised-border-color, var(--border-color, #e5e7eb));
      border-radius: var(--raised-radius, 6px);
      box-shadow: var(--raised-shadow, rgba(95, 95, 95, 0.15) 0 4px 12px 0px);
      padding: 4px 0;
      display: flex;
      flex-direction: column;
      margin-top: 4px;
      max-height: 250px;
      overflow-y: auto;
    }

    input {
      width: 100%;
      border: none;
      outline: none;
      font-size: 14px;
      color: var(--text-color);
      background: transparent;
      padding: 4px 0;
    }
  `]}render(){return e`
      <div class="address-container" @click=${this.focus}>
        ${this.addresses.map(t=>{let r=this.addressNotes?.get(p(t).email.toLowerCase());return e`
            <div class="pill" title=${t}>
              <span class="pill-addr">${this._displayAddr(t)}</span>
              ${r?e`<span class="pill-note">${r}</span>`:n}
              <button class="pill-remove" @click=${()=>this._removeAddress(t)} ?disabled=${this.disabled}>
                ${d(`x`)}
              </button>
            </div>
          `})}
        
        <div class="input-container ${this.inputText.length>0?`has-value`:``}">
          <div class="input-wrapper">
            <input
              type="text"
              aria-label=${this.label||n}
              .value=${this.inputText}
              @input=${this._handleInput}
              @keydown=${this._handleKeyDown}
              @blur=${this._handleBlur}
              @click=${e=>e.stopPropagation()}
              ?disabled=${this.disabled}
            />
          </div>
          ${this.suggestions.length>0?e`
            <div class="suggestions-dropdown">
              ${this.suggestions.map((t,r)=>e`
                <button type="button" class="dropdown-item ${r===this.focusedSuggestionIndex?`active`:``}"
                  @mousedown=${e=>{e.preventDefault()}}
                  @click=${e=>{e.preventDefault(),e.stopPropagation(),this._chooseSuggestion(t)}}>
                  <span class="item-text"><b><bdi>${t.name}</bdi></b>
                    ${`address`in t?e` &lt;${m(t.address)}&gt;${_(t.address,this.i18nStore)}${t.description?e` · ${t.description}`:n}`:e` · ${this.i18nStore?.t(`contacts.contactGroup`)}`}
                  </span>
                </button>
              `)}
            </div>
          `:``}
        </div>
      </div>
    `}};u([a({context:c})],S.prototype,`i18nStore`,void 0),u([r({type:Array})],S.prototype,`addresses`,void 0),u([r({attribute:!1})],S.prototype,`addressNotes`,void 0),u([r({type:Boolean})],S.prototype,`disabled`,void 0),u([r({type:Boolean,attribute:`contact-groups`})],S.prototype,`contactGroups`,void 0),u([r({attribute:!1})],S.prototype,`extraSuggestions`,void 0),u([r({type:String})],S.prototype,`label`,void 0),u([r({type:Boolean,reflect:!0})],S.prototype,`outlined`,void 0),u([o()],S.prototype,`inputText`,void 0),u([o()],S.prototype,`suggestions`,void 0),u([o()],S.prototype,`focusedSuggestionIndex`,void 0),S=u([i(`alps-address-input`)],S);