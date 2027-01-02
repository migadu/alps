import { LitElement, html, css, nothing } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { repeat } from 'lit/directives/repeat.js';
import { consume } from '@lit/context';
import { i18nContext, I18nStore } from '../store/i18n-store';
import { trustedSendersStore, type TrustedSender } from '../store/trusted-senders-store';
import { addressText, displayAddress, mixedScriptStyles, parseWrittenAddress } from '../utils/address-display';
import { identityAddress, sameAddress } from '../utils/identities';
import { trustedSenderName } from '../utils/remote-content';
import { isComposingKey } from '../utils/active-element';
import type { UnsavedChanges } from './settings-window';
import './alps-setting-group';
import './alps-icon-btn';
import './alps-input';
import './alps-button';
import './alps-banner';
import './alps-loader';

/** Above this many senders, a filter field shows above the list. */
const FILTER_ABOVE = 10;

/** The words for each refusal the server answers with. */
const PROBLEMS: Record<string, string> = {
  trusted_sender_invalid: 'settings.reading.trustedSenderInvalid',
  trusted_sender_exists: 'settings.reading.trustedSenderExists',
  trusted_senders_full: 'settings.reading.trustedSendersFull',
};
const SAVE_FAILED = 'settings.reading.trustedSendersError';

/**
 * Settings › Reading › Trusted senders: the senders whose remote content
 * loads without asking (see trusted-senders-store). Shown while "Load from
 * trusted senders" is chosen.
 *
 * Each sender is added or removed on the server as its Save or its bin is
 * pressed. Only what is typed in the form before its Save is unsaved, and the
 * window asks before it is dropped (UnsavedChanges).
 */
@customElement('alps-trusted-senders-settings')
export class AlpsTrustedSendersSettings extends LitElement implements UnsavedChanges {
  @consume({ context: i18nContext })
  i18nStore!: I18nStore;

  @state() private adding = false;
  @state() private draft = '';
  @state() private filter = '';
  @state() private saving = false;
  /** The dictionary key of what went wrong, shown in the form or under the list. */
  @state() private problem: string | null = null;
  private removing = new Set<string>();
  /** Once shown, the filter stays while this is connected: removals that take
   * the list to ten would otherwise move every row up under the pointer, and
   * drop what was typed. */
  private filterShown = false;

  static styles = [mixedScriptStyles, css`
    :host {
      display: block;
    }

    .filter {
      margin-block-end: 8px;
    }

    /* About eight rows; a longer list scrolls inside. */
    .senders {
      list-style: none;
      margin: 0;
      padding: 0;
      max-block-size: 440px;
      overflow-y: auto;
    }

    .setting-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
      padding: 8px 16px;
      background: var(--bg-secondary);
      border-radius: var(--radius-lg, 8px);
      margin-block-end: 8px;
    }

    .row-main {
      display: flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
    }
    .row-names {
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
      overflow-wrap: anywhere;
    }
    .row-sub {
      font-size: 13px;
      color: var(--text-secondary);
    }
    .row-end {
      display: flex;
      align-items: center;
      gap: 16px;
    }

    .empty-state {
      color: var(--text-muted);
      font-style: italic;
      padding: 16px 0;
      text-align: start;
    }

    .add-form {
      display: flex;
      flex-direction: column;
      gap: 12px;
      padding: 12px;
      border: 1px solid var(--border-color);
      border-radius: var(--radius-lg, 8px);
    }

    .field {
      display: flex;
      flex-direction: column;
      gap: 4px;
      font-size: 13px;
      font-weight: 500;
      color: var(--text-primary);
    }

    .problem {
      color: var(--danger-color, #dc2626);
      font-size: 13px;
    }

    .actions {
      display: flex;
      gap: 8px;
    }

    .add {
      align-self: flex-start;
    }
  `];

  private _handleChange = () => this.requestUpdate();

  connectedCallback() {
    super.connectedCallback();
    this.i18nStore?.addEventListener('change', this._handleChange);
    trustedSendersStore.addEventListener('change', this._handleChange);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.filterShown = false;
    this.filter = '';
    this.i18nStore?.removeEventListener('change', this._handleChange);
    trustedSendersStore.removeEventListener('change', this._handleChange);
  }

  get hasUnsavedChanges(): boolean {
    return this.adding && this.draft.trim() !== '';
  }

  discardUnsavedChanges() {
    this.adding = false;
    this.draft = '';
    this.problem = null;
  }

  private t(key: string, params?: Record<string, unknown>): string {
    return this.i18nStore?.t(key, params) ?? key;
  }

  private openForm() {
    this.adding = true;
    this.draft = '';
    this.problem = null;
    void this.updateComplete.then(() => this.shadowRoot?.querySelector<HTMLElement>('.add-form alps-input')?.focus());
  }

  /** Closes the form, and puts the focus back on Add. */
  private closeForm() {
    this.discardUnsavedChanges();
    void this.updateComplete.then(() => this.focusAdd());
  }

  private focusAdd() {
    this.shadowRoot?.querySelector('alps-button.add')?.shadowRoot?.querySelector<HTMLElement>('button')?.focus();
  }

  private async save(e?: Event) {
    e?.preventDefault();
    if (this.saving) return;
    const written = parseWrittenAddress(this.draft);
    const address = identityAddress(written.email);
    if (!address) {
      this.problem = 'settings.reading.trustedSenderInvalid';
      return;
    }
    if (trustedSendersStore.getState().senders.some(sender => sameAddress(sender.address, address))) {
      this.problem = 'settings.reading.trustedSenderExists';
      return;
    }
    this.saving = true;
    this.problem = null;
    try {
      await trustedSendersStore.add({ address, name: trustedSenderName(written.name, address) });
      this.closeForm();
    } catch (err) {
      this.problem = PROBLEMS[(err as Error).message] ?? SAVE_FAILED;
    } finally {
      this.saving = false;
    }
  }

  private async removeSender(address: string, index: number) {
    if (this.removing.has(address)) return;
    this.removing.add(address);
    if (!this.adding) this.problem = null;
    try {
      await trustedSendersStore.remove(address);
      await this.updateComplete;
      // Focus went with the row: onto the bin of the row that took its
      // place, or Add. Not when the user has moved on meanwhile.
      if (this.shadowRoot?.activeElement) return;
      const bins = [...(this.shadowRoot?.querySelectorAll('.setting-row alps-icon-btn') ?? [])];
      const next = bins[Math.min(index, bins.length - 1)];
      if (next) next.shadowRoot?.querySelector<HTMLElement>('button')?.focus();
      else this.focusAdd();
    } catch {
      this.problem = SAVE_FAILED;
    } finally {
      this.removing.delete(address);
    }
  }

  private onFormKeydown = (e: KeyboardEvent) => {
    // The form's, not the window's: Escape closes the form and leaves the
    // window open.
    if (e.key !== 'Escape' || isComposingKey(e)) return;
    e.preventDefault();
    this.closeForm();
  };

  private shown(senders: TrustedSender[]): TrustedSender[] {
    const query = this.filterShown ? this.filter.trim().toLowerCase() : '';
    if (!query) return senders;
    return senders.filter(sender =>
      sender.address.toLowerCase().includes(query)
      || displayAddress(sender.address).text.toLowerCase().includes(query)
      || !!sender.name?.toLowerCase().includes(query));
  }

  private renderRow(sender: TrustedSender, index: number) {
    return html`
      <li class="setting-row">
        <div class="row-main">
          <div class="row-names">
            <strong>${sender.name ? html`<bdi>${sender.name}</bdi>` : addressText(sender.address)}</strong>
            ${sender.name ? html`<div class="row-sub">${addressText(sender.address)}</div>` : nothing}
          </div>
        </div>
        <div class="row-end">
          <alps-icon-btn
            icon="trash"
            title=${this.t('settings.reading.trustedSenderRemove', { address: displayAddress(sender.address).text })}
            @click=${() => this.removeSender(sender.address, index)}
          ></alps-icon-btn>
        </div>
      </li>
    `;
  }

  private renderProblem() {
    return this.problem ? html`<div class="problem" role="alert">${this.t(this.problem)}</div>` : nothing;
  }

  private renderForm() {
    const label = this.t('settings.reading.trustedSenderAddress');
    return html`
      <form class="add-form" novalidate @submit=${this.save} @keydown=${this.onFormKeydown}>
        <label class="field">
          ${label}
          <alps-input
            type="text"
            label=${label}
            placeholder=${this.t('settings.reading.trustedSenderPlaceholder')}
            autocomplete="off"
            .value=${this.draft}
            @input=${(e: Event) => { this.draft = (e.target as HTMLInputElement).value; this.problem = null; }}
          ></alps-input>
        </label>
        ${this.renderProblem()}
        <div class="actions">
          <alps-button variant="primary" ?busy=${this.saving} @click=${this.save}>${this.t('general.save')}</alps-button>
          <alps-button variant="text" @click=${() => this.closeForm()}>${this.t('general.cancel')}</alps-button>
        </div>
      </form>
    `;
  }

  render() {
    const { senders, loaded, limit } = trustedSendersStore.getState();
    const { loading, failed } = trustedSendersStore.getLoadState();
    if (senders.length > FILTER_ABOVE) this.filterShown = true;
    const shown = this.shown(senders);
    return html`
      <alps-setting-group label=${this.t('settings.reading.trustedSenders')} description=${this.t('settings.reading.trustedSendersDesc')}>
        ${failed ? html`<alps-banner boxed variant="error">${this.t('settings.reading.trustedSendersLoadError')}</alps-banner>` : nothing}
        ${!loaded && loading ? html`<alps-loader .text=${this.t('settings.loading')}></alps-loader>` : nothing}
        ${this.filterShown ? html`
          <alps-input
            class="filter"
            type="search"
            icon="magnifyingGlass"
            label=${this.t('settings.reading.trustedSendersFilter')}
            placeholder=${this.t('settings.reading.trustedSendersFilter')}
            .value=${this.filter}
            @input=${(e: Event) => { this.filter = (e.target as HTMLInputElement).value; }}
          ></alps-input>
        ` : nothing}
        ${shown.length > 0 ? html`
          <ul class="senders" aria-label=${this.t('settings.reading.trustedSenders')}>
            ${repeat(shown, sender => sender.address, (sender, index) => this.renderRow(sender, index))}
          </ul>
        ` : senders.length > 0 ? html`
          <div class="empty-state">${this.t('settings.reading.trustedSendersNoMatch')}</div>
        ` : loaded ? html`
          <div class="empty-state">${this.t('settings.reading.trustedSendersEmpty')}</div>
        ` : nothing}
        ${this.adding ? this.renderForm() : html`
          ${this.renderProblem()}
          <alps-button class="add" variant="normal" icon="plusBold" ?disabled=${senders.length >= limit} @click=${() => this.openForm()}>
            ${this.t('settings.reading.trustedSenderAdd')}
          </alps-button>
        `}
      </alps-setting-group>
    `;
  }
}
