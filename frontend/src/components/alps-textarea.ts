import { LitElement, html, css, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { focusOnLabelClick } from '../utils/label-focus';
import { motionStyles } from '../utils/motion';

/**
 * A field for text of more than one line: a signature, notes, a description,
 * a key block.
 *
 * It looks and behaves as alps-input does: the same border, focus ring and
 * error line, `input` on every key and `change` when the value is committed.
 */
@customElement('alps-textarea')
export class AlpsTextarea extends LitElement {
  @property({ type: String }) value = '';
  @property({ type: String }) placeholder = '';
  /**
   * The field's accessible name, given to the textarea as its aria-label.
   *
   * A `<label>` outside this element cannot name the textarea, which is in
   * this shadow root. So a form passes the text of its label here as well.
   */
  @property({ type: String }) label = '';
  /** The direction of the value: by default its own text's. */
  @property({ type: String, attribute: 'input-dir' }) inputDir: 'auto' | 'ltr' | 'rtl' = 'auto';
  /** The height in lines, where the default of a few is too short. */
  @property({ type: Number }) rows = 0;
  @property({ type: Boolean }) required = false;
  @property({ type: Boolean, reflect: true }) disabled = false;
  /** Shown and selectable but not changed, as while a form is being sent. */
  @property({ type: Boolean, attribute: 'readonly' }) readOnly = false;
  @property({ type: Boolean }) autofocus = false;
  /**
   * Text that is code rather than prose, as a key block is: set in a
   * fixed-width face, its lines kept whole, and not spell-checked.
   */
  @property({ type: Boolean, reflect: true }) code = false;
  @property({ type: String, attribute: 'error-message' }) errorMessage?: string;

  static styles = [motionStyles, css`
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
  `];

  /** The inner textarea's own `input` is composed, and reaches whoever
   * listens on this element after the value is taken here. */
  private handleInput(e: Event) {
    this.value = (e.target as HTMLTextAreaElement).value;
  }

  /** `change` when the value is committed, as alps-input sends it: the
   * textarea's own is not composed, and stops at the shadow root. */
  private handleChange(e: Event) {
    this.value = (e.target as HTMLTextAreaElement).value;
    this.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
  }

  private get textarea() {
    return this.shadowRoot?.querySelector('textarea') ?? null;
  }

  public checkValidity(): boolean {
    return this.textarea?.checkValidity() ?? true;
  }

  public reportValidity(): boolean {
    return this.textarea?.reportValidity() ?? true;
  }

  public setCustomValidity(message: string): void {
    this.textarea?.setCustomValidity(message);
  }

  /** Focuses the textarea inside: once it is drawn, where the page asks in
   * the update that adds the field. */
  public focus(options?: FocusOptions) {
    const textarea = this.textarea;
    if (textarea) textarea.focus(options);
    else void this.updateComplete.then(() => this.textarea?.focus(options));
  }

  /** Stops the watch for a click on this field's label (see focusOnLabelClick). */
  private stopLabelWatch: (() => void) | null = null;

  connectedCallback() {
    super.connectedCallback();
    this.stopLabelWatch = focusOnLabelClick(this);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.stopLabelWatch?.();
    this.stopLabelWatch = null;
  }

  render() {
    return html`
      <textarea
        dir=${this.inputDir}
        .value=${this.value}
        placeholder=${this.placeholder || nothing}
        aria-label=${this.label || nothing}
        aria-invalid=${this.errorMessage === undefined ? nothing : String(!!this.errorMessage)}
        aria-describedby=${this.errorMessage ? 'field-error' : nothing}
        rows=${this.rows || nothing}
        ?required=${this.required}
        ?disabled=${this.disabled}
        ?readonly=${this.readOnly}
        ?autofocus=${this.autofocus}
        spellcheck=${this.code ? 'false' : nothing}
        autocapitalize=${this.code ? 'none' : nothing}
        autocorrect=${this.code ? 'off' : nothing}
        @input=${this.handleInput}
        @change=${this.handleChange}
      ></textarea>
      ${this.errorMessage ? html`<p id="field-error" class="field-error">${this.errorMessage}</p>` : nothing}
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'alps-textarea': AlpsTextarea;
  }
}
