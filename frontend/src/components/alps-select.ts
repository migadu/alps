import { LitElement, html, css, nothing, type PropertyValues } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { renderIcon } from '../utils/ui';
import { focusOnLabelClick } from '../utils/label-focus';
import { motionStyles } from '../utils/motion';

@customElement('alps-select')
export class AlpsSelect extends LitElement {
	@property({ type: String }) value = '';
	/** `lang` marks an option written in another language than the page, as the
	 * language picker's names are, so a screen reader reads it in that language
	 * rather than the page's. Omitted, the option inherits the page's. */
	@property({ type: Array }) options: Array<{label: string, value: string, disabled?: boolean, lang?: string}> = [];
	/**
	 * The select's accessible name, given to it as its aria-label.
	 *
	 * A `<label>` beside this element cannot name the select: the select is in
	 * this shadow root. So a form passes the text of its label here as well.
	 */
	@property({ type: String }) label = '';
	/**
	 * Passed on to the select, which is in this shadow root: set on this
	 * element alone, `disabled` left the select as usable as ever.
	 */
	@property({ type: Boolean }) disabled = false;
	/**
	 * No box of its own, for a field that sits in a row which draws one: the
	 * composer's From. The row shows where the focus is.
	 */
	@property({ type: Boolean, reflect: true }) plain = false;

	static styles = [motionStyles, css`
		:host {
			display: block;
			position: relative;
		}

		.select-wrapper {
			position: relative;
			display: flex;
			align-items: center;
			width: 100%;
		}

		select {
			width: 100%;
			height: 36px;
			padding-block: 0;
			padding-inline: 12px 36px; /* Room at the inline end for the custom caret */
			background: var(--alps-input-bg, var(--bg-primary, #ffffff));
			border: var(--input-border-width, 1px) solid var(--input-border-color, var(--border-color, #e5e7eb));
			border-radius: var(--input-radius, 6px);
			color: var(--text-primary, #111827);
			font-family: var(--font-base, 'Inter', sans-serif);
			font-size: var(--input-font-size, 14px);
			transition: all 0.2s ease;
			box-sizing: border-box;
			outline: none;
			appearance: none;
			-webkit-appearance: none;
			-moz-appearance: none;
			cursor: pointer;
		}

		/* The transparent outline paints nothing here; forced colors, which drop
		   the border colour and the shadow, give it a system colour. */
		select:focus {
			border-color: var(--accent-color, #005A9E);
			box-shadow: 0 0 0 2px rgba(0, 90, 158, 0.2);
			outline: 2px solid transparent;
		}

		select:disabled {
			background: var(--bg-tertiary, #f3f4f6);
			cursor: not-allowed;
			opacity: 0.7;
		}

		:host([plain]) select,
		:host([plain]) select:focus,
		:host([plain]) select:disabled {
			height: auto;
			padding-block: 8px;
			padding-inline: 0 var(--select-caret-width, 24px);
			transition: none;
			background: transparent;
			border: none;
			border-radius: 0;
			box-shadow: none;
			outline: none;
		}

		:host([plain]) .caret {
			inset-inline-end: 0;
			width: var(--select-caret-width, 16px);
			height: 100%;
		}

		:host([plain]) select:focus-visible + .caret {
			color: var(--accent-color, #005A9E);
			outline: var(--select-caret-focus-outline, none);
			outline-offset: -2px;
			border-radius: var(--radius-sm, 4px);
		}

		.caret {
			position: absolute;
			inset-inline-end: 12px;
			display: flex;
			align-items: center;
			justify-content: center;
			width: 16px;
			height: 16px;
			color: var(--text-muted, #9ca3af);
			pointer-events: none;
		}

		.caret svg {
			width: 16px;
			height: 16px;
		}
	`];

	/** Focuses the select inside: once it is drawn, where the page asks in the
	 * update that adds the field. */
	public focus(options?: FocusOptions) {
		const select = this.shadowRoot?.querySelector('select');
		if (select) select.focus(options);
		else void this.updateComplete.then(() => this.shadowRoot?.querySelector('select')?.focus(options));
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

	private handleChange(e: Event) {
		const target = e.target as HTMLSelectElement;
		this.value = target.value;
		this.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
	}

	/**
	 * Puts the select on the entry that carries `value`, once the entries or
	 * the value have changed.
	 *
	 * The template hands the select its value before it redraws the entries,
	 * so a value that came together with new entries found the old ones, none
	 * of them its own, and the select chose none. The entry then drawn for it,
	 * in the place of another, was not chosen either: `selected` is an
	 * attribute, written only when it changes, and a select does not heed it
	 * on an entry that was picked before. The select was left on no entry, or
	 * on the one beside it, while this element held the value.
	 *
	 * A value no entry carries is left as the select has it.
	 */
	protected updated(changed: PropertyValues<this>) {
		if (!changed.has('value') && !changed.has('options')) return;
		const select = this.shadowRoot?.querySelector('select');
		if (!select || select.value === this.value) return;
		if (this.options.some(option => option.value === this.value)) select.value = this.value;
	}

	render() {
		return html`
			<div class="select-wrapper">
				<select part="control" .value=${this.value} aria-label=${this.label || nothing} ?disabled=${this.disabled} @change=${this.handleChange}>
					${this.options.map(opt => html`<option value=${opt.value} lang=${opt.lang ?? nothing} ?selected=${opt.value === this.value} ?disabled=${opt.disabled}>${opt.label}</option>`)}
				</select>
				<span class="caret">
					${renderIcon('caret-down')}
				</span>
			</div>
		`;
	}
}
