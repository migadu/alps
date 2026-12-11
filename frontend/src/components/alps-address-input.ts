import { LitElement, html, css, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { consume } from '@lit/context';
import { renderIcon } from '../utils/ui';
import { focusOnLabelClick } from '../utils/label-focus';
import { addressText, addressWarning, displayAddress, mixedScriptStyles, parseWrittenAddress, writtenAddress } from '../utils/address-display';
import { i18nContext, I18nStore } from '../store/i18n-store';
import { registry } from '../plugin-registry';
import { popupStyles } from './alps-popup.js';
import { motionStyles } from '../utils/motion';
import { isComposingKey } from '../utils/active-element';

export interface AddressSuggestion {
  name: string;
  address: string;
  description?: string;
}

export interface ContactGroupSuggestion {
  name: string;
  members: AddressSuggestion[];
}

type Suggestion = AddressSuggestion | ContactGroupSuggestion;

@customElement('alps-address-input')
export class AlpsAddressInput extends LitElement {
  /** For the warning beside a lookalike address, the field's one string. */
  @consume({ context: i18nContext })
  i18nStore!: I18nStore;

  @property({ type: Array }) addresses: string[] = [];
  /** Optional visible context for a pill, keyed by its lower-case email address. */
  @property({ attribute: false }) addressNotes?: ReadonlyMap<string, string>;
  @property({ type: Boolean }) disabled = false;
  @property({ type: Boolean, attribute: 'contact-groups' }) contactGroups = false;
  @property({ attribute: false }) extraSuggestions?: (query: string) => Promise<AddressSuggestion[]>;
  /**
   * The field's accessible name, given to its input as its aria-label: a
   * caption beside this element cannot name the input in this shadow root.
   */
  @property({ type: String }) label = '';
  /**
   * Drawn in a field's box, as alps-input is, for a form: its border, its
   * corners and its focus ring. Without it the field has no box of its own,
   * for the composer, whose header rows draw the lines between its fields.
   */
  @property({ type: Boolean, reflect: true }) outlined = false;
  
  @state() private inputText = '';
  @state() private suggestions: Suggestion[] = [];
  @state() private focusedSuggestionIndex = -1;
  private _suggestionTimeout: number | null = null;
  private _suggestionSeq = 0;
  /** The suggestions' hiding after a blur (see _handleBlur). */
  private _hideTimeout: number | null = null;

  public focus() {
    const input = this.shadowRoot?.querySelector('input');
    if (input) {
      input.focus();
    }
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
    // A field taken away, with the composer it was in, has nothing to
    // suggest to: a lookup still waiting out its pause would ask the plugins
    // all the same.
    this._cancelSuggestions();
    if (this._hideTimeout !== null) {
      window.clearTimeout(this._hideTimeout);
      this._hideTimeout = null;
    }
  }

  /**
   * Whether what is typed is an address, which leaving the field, or
   * {@link commitPending}, makes a pill. Send can be pressed for it.
   */
  get hasPendingAddress(): boolean {
    const inputVal = this.inputText.trim();
    return !!inputVal && this._isValidEmail(inputVal);
  }

  /**
   * Makes what is typed a pill now, when it is an address. Close and Send call
   * it before they read the composer, so that an address typed and not yet a
   * pill is saved and sent with the rest, whatever has the focus.
   */
  commitPending() {
    if (this.hasPendingAddress) this._addAddress(this.inputText.trim(), false);
  }

  private _handleI18nChange = () => this.requestUpdate();

  updated(changedProperties: Map<string, any>) {
    super.updated(changedProperties);
    if (changedProperties.has('focusedSuggestionIndex') && this.focusedSuggestionIndex >= 0) {
      const activeBtn = this.shadowRoot?.querySelector('.dropdown-item.active') as HTMLElement;
      if (activeBtn) {
        activeBtn.scrollIntoView({ block: 'nearest' });
      }
    }
  }

  private _isBlockedAddress(email: string): boolean {
    let rawEmail = email.trim();
    if (rawEmail.endsWith('>')) {
      const startObj = rawEmail.lastIndexOf('<');
      if (startObj !== -1) {
        rawEmail = rawEmail.substring(startObj + 1, rawEmail.length - 1);
      }
    }
    const lowerEmail = rawEmail.toLowerCase();
    return lowerEmail.startsWith('noreply') || 
           lowerEmail.startsWith('no-reply') || 
           lowerEmail.startsWith('mailer-daemon');
  }

  private _isValidEmail(email: string) {
    if (this._isBlockedAddress(email)) return false;

    const trimmed = email.trim();
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return true;
    if (/^.*?<[^\s@]+@[^\s@]+\.[^\s@]+>$/.test(trimmed)) return true;
    return false;
  }

  /**
   * The pill's caption: the name, or the address when there is none. An
   * address that may not be the one it looks like is shown beside the name
   * all the same, with its warning, since the name alone would hide what the
   * warning is about.
   */
  private _displayAddr(addr: string) {
    const { name, email } = parseWrittenAddress(addr);
    if (!displayAddress(email).warning) return name ? html`<bdi>${name}</bdi>` : addressText(email);
    return html`${name ? html`<bdi>${name}</bdi> &lt;` : ''}${addressText(email)}${name ? '>' : ''}${addressWarning(email, this.i18nStore)}`;
  }

  /** Invalidates any lookup still debouncing or in flight, so it cannot land. */
  private _cancelSuggestions() {
    if (this._suggestionTimeout !== null) {
      window.clearTimeout(this._suggestionTimeout);
      this._suggestionTimeout = null;
    }
    this._suggestionSeq++;
  }

  private _handleInput(e: Event) {
    const target = e.target as HTMLInputElement;
    this.inputText = target.value;

    this._cancelSuggestions();

    if (this.inputText.trim().length > 1) {
      // Sequenced. A slow lookup for "al" must not land AFTER the one for
      // "alice" and replace its results, and nothing may land once the user has
      // moved on — arrowed into the list, picked an address, dismissed it. Each
      // landing also reset the highlighted suggestion, so a lookup finishing
      // mid-navigation threw the user's selection away; and one finishing after
      // an address was picked reopened the dropdown. The ticket is taken at the
      // keystroke, so a lookup still waiting out its debounce is superseded too.
      const seq = this._suggestionSeq;
      const query = this.inputText.trim();
      const extra = this.extraSuggestions;
      if (extra) {
        this.suggestions = [];
        this.focusedSuggestionIndex = -1;
      }
      this._suggestionTimeout = window.setTimeout(async () => {
        this._suggestionTimeout = null;
        // Either source can answer first. The ordinary contacts remain
        // usable while the optional directory request is in flight.
        if (extra) void extra(query).then(results => this._appendSuggestions(seq, results), () => {});
        try {
          const results = await registry.invokeHookAsync('composer:suggest',
            this.contactGroups ? { query, contactGroups: true } : { query });
          if (seq !== this._suggestionSeq) return;
          if (extra) {
            this._appendSuggestions(seq, results.flat());
          } else {
            this.suggestions = results.flat();
            this.focusedSuggestionIndex = -1;
          }
        } catch (err) {
          if (seq !== this._suggestionSeq) return;
          console.error('Failed to get suggestions', err);
          if (!extra) {
            this.suggestions = [];
            this.focusedSuggestionIndex = -1;
          }
        }
      }, 300);
    } else {
      this.suggestions = [];
      this.focusedSuggestionIndex = -1;
    }
  }

  private _appendSuggestions(seq: number, results: Suggestion[]) {
    if (seq !== this._suggestionSeq) return;
    const seen = new Set(this.suggestions.flatMap(suggestion =>
      'address' in suggestion ? [suggestion.address.toLowerCase()] : []));
    const additions: Suggestion[] = [];
    for (const suggestion of results) {
      if ('address' in suggestion) {
        const address = suggestion.address.toLowerCase();
        if (seen.has(address)) continue;
        seen.add(address);
      }
      additions.push(suggestion);
    }
    this.suggestions = [...this.suggestions, ...additions];
  }

  private _handleKeyDown(e: KeyboardEvent) {
    // Every key of a composition is the IME's: Enter picks its candidate, the
    // arrows walk its list and Space converts, while the text is not yet the
    // address or the name to look one up by.
    if (isComposingKey(e)) return;
    const inputVal = this.inputText.trim();

    if (this.suggestions.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        this._cancelSuggestions();
        this.focusedSuggestionIndex = Math.min(this.focusedSuggestionIndex + 1, this.suggestions.length - 1);
        return;
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        this._cancelSuggestions();
        this.focusedSuggestionIndex = Math.max(this.focusedSuggestionIndex - 1, -1);
        return;
      } else if (e.key === 'Enter' && this.focusedSuggestionIndex >= 0) {
        e.preventDefault();
        this._chooseSuggestion(this.suggestions[this.focusedSuggestionIndex]);
        return;
      } else if (e.key === 'Escape') {
        e.preventDefault();
        this._cancelSuggestions();
        this.suggestions = [];
        this.focusedSuggestionIndex = -1;
        return;
      }
    }

    if (e.key === 'Enter' && inputVal) {
      e.preventDefault();
      if (this._isValidEmail(inputVal)) {
        this._addAddress(inputVal);
      }
    } else if ((e.key === ' ' || e.key === ',') && inputVal) {
      // Only when it commits. A space or comma that does not end an address is
      // part of one: `Ada Lovelace <ada@example.com>` is typed with spaces and
      // `"Lovelace, Ada" <ada@example.com>` with a comma, and both were swallowed
      // while the text so far was not yet a valid address.
      if (this._isValidEmail(inputVal)) {
        e.preventDefault();
        this._addAddress(inputVal);
      }
    } else if (e.key === 'Backspace' && !this.inputText && this.addresses.length > 0) {
      const lastAddr = this.addresses[this.addresses.length - 1];
      this._removeAddress(lastAddr);
      this.inputText = lastAddr + ' ';
    }
  }

  private _addAddress(addr: string, restoreFocus = true) {
    const added = !this.addresses.includes(addr);
    if (added) {
      this.addresses = [...this.addresses, addr];
      this._notifyChange();
    }
    this._finishAddressEntry(restoreFocus);
    return added;
  }

  private _chooseSuggestion(suggestion: AddressSuggestion | ContactGroupSuggestion) {
    if ('address' in suggestion) {
      if (this._addAddress(writtenAddress(suggestion.name, suggestion.address))) {
        this.dispatchEvent(new CustomEvent('suggestion-selected', { detail: suggestion }));
      }
      return;
    }

    const seen = new Set(this.addresses.map(address => parseWrittenAddress(address).email.toLowerCase()));
    const added: string[] = [];
    for (const member of suggestion.members) {
      const key = member.address.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      added.push(writtenAddress(member.name, member.address));
    }
    if (added.length > 0) {
      this.addresses = [...this.addresses, ...added];
      this._notifyChange();
    }
    this._finishAddressEntry();
  }

  private _finishAddressEntry(restoreFocus = true) {
    this.inputText = '';
    this._cancelSuggestions();
    this.suggestions = [];
    this.focusedSuggestionIndex = -1;
    
    if (restoreFocus) {
      this.focus();
    }
  }

  private _removeAddress(addrToRemove: string) {
    this.addresses = this.addresses.filter(addr => addr !== addrToRemove);
    this._notifyChange();
  }

  private _notifyChange() {
    this.dispatchEvent(new CustomEvent('addresses-changed', {
      detail: { addresses: this.addresses },
      bubbles: true,
      composed: true
    }));
  }

  private _handleBlur() {
    // Taken at once, before whatever took the focus acts on what is here. It
    // was taken 150ms later, and raced the press that left the field: Close
    // saved the draft without it, and Send was still disabled. A click on a
    // suggestion leaves the focus where it is (see its mousedown).
    this.commitPending();
    // Only the suggestions wait, so that a click already on its way to one
    // still lands.
    if (this._hideTimeout !== null) window.clearTimeout(this._hideTimeout);
    this._hideTimeout = window.setTimeout(() => {
      this._hideTimeout = null;
      this.suggestions = [];
      this.focusedSuggestionIndex = -1;
    }, 150);
  }

  static styles = [
    motionStyles,
    popupStyles,
    mixedScriptStyles,
    css`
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
  `];

  render() {
    return html`
      <div class="address-container" @click=${this.focus}>
        ${this.addresses.map(addr => {
          const note = this.addressNotes?.get(parseWrittenAddress(addr).email.toLowerCase());
          return html`
            <div class="pill" title=${addr}>
              <span class="pill-addr">${this._displayAddr(addr)}</span>
              ${note ? html`<span class="pill-note">${note}</span>` : nothing}
              <button class="pill-remove" @click=${() => this._removeAddress(addr)} ?disabled=${this.disabled}>
                ${renderIcon('x')}
              </button>
            </div>
          `;
        })}
        
        <div class="input-container ${this.inputText.length > 0 ? 'has-value' : ''}">
          <div class="input-wrapper">
            <input
              type="text"
              aria-label=${this.label || nothing}
              .value=${this.inputText}
              @input=${this._handleInput}
              @keydown=${this._handleKeyDown}
              @blur=${this._handleBlur}
              @click=${(e: Event) => e.stopPropagation()}
              ?disabled=${this.disabled}
            />
          </div>
          ${this.suggestions.length > 0 ? html`
            <div class="suggestions-dropdown">
              ${this.suggestions.map((s, index) => html`
                <button type="button" class="dropdown-item ${index === this.focusedSuggestionIndex ? 'active' : ''}"
                  @mousedown=${(e: Event) => {
                    // Prevent mousedown from stealing focus from the input
                    e.preventDefault();
                  }}
                  @click=${(e: Event) => {
                    e.preventDefault();
                    e.stopPropagation();
                    this._chooseSuggestion(s);
                  }}>
                  <span class="item-text"><b><bdi>${s.name}</bdi></b>
                    ${'address' in s
                      ? html` &lt;${addressText(s.address)}&gt;${addressWarning(s.address, this.i18nStore)}${s.description ? html` · ${s.description}` : nothing}`
                      : html` · ${this.i18nStore?.t('contacts.contactGroup')}`}
                  </span>
                </button>
              `)}
            </div>
          ` : ''}
        </div>
      </div>
    `;
  }
}
