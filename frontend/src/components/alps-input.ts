import { LitElement, html, css, nothing, type PropertyValues } from 'lit';
import { i18nContext, I18nStore } from '../store/i18n-store';
import { consume } from '@lit/context';
import { customElement, property, state } from 'lit/decorators.js';
import { renderIcon } from '../utils/ui';
import { focusOnLabelClick } from '../utils/label-focus';
import { motionStyles } from '../utils/motion';
import { isComposingKey } from '../utils/active-element';

/** Values written left to right whatever the interface language: addresses,
 * passwords, numbers, dates. */
const LTR_INPUT_TYPES = new Set([
  'password', 'email', 'url', 'number', 'tel',
  'date', 'datetime-local', 'time', 'month', 'week',
]);

@customElement('alps-input')
export class AlpsInput extends LitElement {
  // Consumed rather than passed in, as alps-pagination does: this primitive is
  // used from many places, and its own labels were English in every locale.
  @consume({ context: i18nContext })
  i18nStore!: I18nStore;

  private _handleI18nChange = () => this.requestUpdate();

  @property({ type: String }) type = 'text';
  /** The direction of the VALUE; the icon and the action button follow the
   * interface. Empty means left to right for the types above and the text's
   * own direction otherwise. */
  @property({ type: String, attribute: 'input-dir' }) inputDir: 'auto' | 'ltr' | 'rtl' | '' = '';
  @property({ type: String }) value = '';
  @property({ type: String }) name = '';
  @property({ type: String }) placeholder = '';
  @property({ type: Boolean }) required = false;
  @property({ type: Boolean, reflect: true }) disabled = false;
  @property({ type: Number, attribute: 'maxlength' }) maxLength = -1;
  @property({ type: String }) autocomplete = '';
  @property({ type: String, attribute: 'input-mode' }) inputModeHint = '';
  @property({ type: String, attribute: 'error-message' }) errorMessage?: string;
  @property({ type: String }) inputId = '';
  /**
   * The field's accessible name, given to the input as its aria-label.
   *
   * A `<label for>` outside this element cannot name the input: `for` looks
   * for the id in the label's own tree, and the input is in this shadow root.
   * So a form passes the text of its label here as well.
   */
  @property({ type: String }) label = '';
  @property({ type: String }) icon = '';
  @property({ type: Boolean }) clearable = false;
  @property({ type: Boolean }) autofocus = false;
  /** The bounds and the step of a number, date or time, as the input's own. */
  @property({ type: String }) min = '';
  @property({ type: String }) max = '';
  @property({ type: String }) step = '';
  /** Values offered as the field is typed in, which it still accepts others
   * than: the input's list of suggestions. */
  @property({ attribute: false }) suggestions: string[] = [];
  /**
   * No box of its own, for a field that sits in a row which draws one: the
   * composer's subject. The row shows where the focus is.
   */
  @property({ type: Boolean, reflect: true }) plain = false;

  @state() private showPassword = false;

  static styles = [motionStyles, css`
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

    input {
      width: 100%;
      height: 36px;
      padding-block: 0;
      padding-left: var(--input-leading-space);
      padding-right: var(--input-trailing-space);
      background: var(--alps-input-bg, var(--bg-primary, #ffffff));
      border: var(--input-border-width, 1px) solid var(--input-border-color, var(--border-color, #e5e7eb));
      border-radius: var(--input-radius, 6px);
      color: var(--text-primary, #111827);
      font-family: var(--font-base, 'Inter', sans-serif);
      font-size: var(--input-font-size, 14px);
      transition: all 0.2s ease;
      box-sizing: border-box;
      outline: none;
    }

    /* Room for the icon and the action button, on the sides the INTERFACE
       puts them. Taken from the host's direction, not the input's: the input
       carries its value's direction, and logical padding there would put an
       address's room on the wrong side of a right-to-left field. */
    :host(:dir(rtl)) input {
      padding-left: var(--input-trailing-space);
      padding-right: var(--input-leading-space);
    }

    input[aria-invalid='true'] {
      border-color: var(--error, #ef4444);
    }

    /* As alps-select shows a field that cannot be changed. */
    input:disabled {
      background: var(--bg-tertiary, #f3f4f6);
      cursor: not-allowed;
      opacity: 0.7;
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

    .field-error {
      color: var(--error-text, var(--text-primary));
      font-size: 13px;
      margin-block: 4px 0;
      overflow-wrap: anywhere;
    }

    .has-left-icon { --input-leading-space: 36px; }
    .has-right-icon { --input-trailing-space: 36px; }

    /* An empty left-to-right field still shows the interface's placeholder,
       on the interface's side. */
    :host(:dir(rtl)) input[dir='ltr']:placeholder-shown {
      text-align: right;
    }

    /* The transparent outline paints nothing here; forced colors, which drop
       the border colour and the shadow, give it a system colour. */
    input:focus {
      border-color: var(--accent-color, #005A9E);
      box-shadow: 0 0 0 2px rgba(0, 90, 158, 0.2);
      outline: 2px solid transparent;
    }

    input::placeholder {
      color: var(--text-muted, #9ca3af);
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
  `];

  /** The inner input's own `input` is composed, and reaches whoever listens
   * on this element after the value is taken here: one for each key, so none
   * is sent of its own. */
  private handleInput(e: Event) {
    const target = e.target as HTMLInputElement;
    this.value = target.value;
  }

  /** `change` when the value is committed, as a native input says it: what
   * saves on `change` (the settings' display name and Reply-To) must not save
   * every keystroke. The inner input's own is not composed, and stops at the
   * shadow root. */
  private handleChange(e: Event) {
    const target = e.target as HTMLInputElement;
    this.value = target.value;
    this.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
  }

  private togglePassword() {
    if (this.disabled) return;
    this.showPassword = !this.showPassword;
  }

  private handleClear() {
    if (this.disabled) return;
    this.value = '';
    this.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    this.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
    this.dispatchEvent(new Event('clear', { bubbles: true, composed: true }));
  }

  private handleKeyDown(e: KeyboardEvent) {
    if (this.disabled) return;
    if (e.key === 'Enter' && !isComposingKey(e)) {
      const form = this.closest('form');
      if (form) {
        e.preventDefault();
        form.requestSubmit();
      }
    }
  }

  public checkValidity(): boolean {
    const input = this.shadowRoot?.querySelector('input');
    return input ? input.checkValidity() : true;
  }

  public reportValidity(): boolean {
    const input = this.shadowRoot?.querySelector('input');
    return input ? input.reportValidity() : true;
  }

  public setCustomValidity(message: string): void {
    this.shadowRoot?.querySelector('input')?.setCustomValidity(message);
  }

  /** The number in a number field, as the input's own: NaN while it holds none. */
  get valueAsNumber(): number {
    const input = this.shadowRoot?.querySelector('input');
    return input ? input.valueAsNumber : this.value === '' ? NaN : Number(this.value);
  }

  /** Focuses the input inside: once it is drawn, where the page asks in the
   * update that adds the field. */
  public focus(options?: FocusOptions) {
    const input = this.shadowRoot?.querySelector('input');
    if (input) input.focus(options);
    else void this.updateComplete.then(() => this.shadowRoot?.querySelector('input')?.focus(options));
  }

  /** Stops the watch for a click on this field's label (see focusOnLabelClick). */
  private stopLabelWatch: (() => void) | null = null;

  connectedCallback() {
    super.connectedCallback();
    this.i18nStore?.addEventListener('change', this._handleI18nChange);
    this.stopLabelWatch = focusOnLabelClick(this);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.i18nStore?.removeEventListener('change', this._handleI18nChange);
    this.stopLabelWatch?.();
    this.stopLabelWatch = null;
    this.showPassword = false;
  }

  protected willUpdate(changed: PropertyValues<this>) {
    if (changed.has('value') && !this.value) this.showPassword = false;
  }

  render() {
    const isPasswordType = this.type === 'password';
    const currentType = isPasswordType && this.showPassword ? 'text' : this.type;
    const effectiveIcon = this.icon || (this.type === 'email' ? 'at' : '');
    const inputDir = this.inputDir || (LTR_INPUT_TYPES.has(this.type) ? 'ltr' : 'auto');
    const identifier = ['url', 'email', 'password'].includes(this.type)
      || this.autocomplete.split(/\s+/).includes('username');

    return html`
      <div class="input-wrapper ${effectiveIcon ? 'has-left-icon' : ''} ${(isPasswordType || this.clearable) && this.value ? 'has-right-icon' : ''}">
        ${effectiveIcon ? html`
          <span class="icon-left">
            ${renderIcon(effectiveIcon)}
          </span>
        ` : ''}

        <input 
          id=${this.inputId || ''}
          type=${currentType} 
          dir=${inputDir}
          .value=${this.value}
          name=${this.name || nothing}
          placeholder=${this.placeholder}
          aria-label=${this.label || nothing}
          aria-invalid=${this.errorMessage === undefined ? nothing : String(!!this.errorMessage)}
          aria-describedby=${this.errorMessage ? 'field-error' : nothing}
          inputmode=${this.inputModeHint || nothing}
          ?required=${this.required}
          ?disabled=${this.disabled}
          maxlength=${this.maxLength >= 0 ? this.maxLength : nothing}
          min=${this.min || nothing}
          max=${this.max || nothing}
          step=${this.step || nothing}
          list=${this.suggestions.length ? 'suggestions' : nothing}
          ?autofocus=${this.autofocus}
          autocomplete=${this.autocomplete}
          autocorrect=${identifier ? 'off' : nothing}
          autocapitalize=${identifier ? 'none' : nothing}
          spellcheck=${identifier ? 'false' : nothing}
          @input=${this.handleInput}
          @change=${this.handleChange}
          @keydown=${this.handleKeyDown}
        />

        ${isPasswordType && this.value ? html`
          <button 
            type="button" 
            class="action-btn" 
            @click=${this.togglePassword}
            ?disabled=${this.disabled}
            aria-pressed=${this.showPassword}
            title=${this.showPassword ? (this.i18nStore?.t('general.hidePassword') || 'Hide password') : (this.i18nStore?.t('general.showPassword') || 'Show password')}
            tabindex="-1"
          >
            ${renderIcon(this.showPassword ? 'eyeSlash' : 'eye')}
          </button>
        ` : this.clearable && this.value ? html`
          <button 
            type="button" 
            class="action-btn" 
            @click=${this.handleClear}
            ?disabled=${this.disabled}
            title=${this.i18nStore?.t('general.clear') || 'Clear'}
            tabindex="-1"
          >
            ${renderIcon('x')}
          </button>
        ` : ''}
      </div>
      ${this.suggestions.length ? html`
        <datalist id="suggestions">
          ${this.suggestions.map(value => html`<option value=${value}></option>`)}
        </datalist>
      ` : nothing}
      ${this.errorMessage ? html`<p id="field-error" class="field-error">${this.errorMessage}</p>` : nothing}
    `;
  }
}
