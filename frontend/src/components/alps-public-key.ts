import { LitElement, html, css, nothing, type PropertyValues } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { consume } from '@lit/context';
import { i18nContext, I18nStore } from '../store/i18n-store';
import { shownFingerprint } from '../utils/bidi';
import './alps-icon-btn';

/**
 * A public key, as its fingerprint: what two people compare. The key itself
 * is a page of letters nobody reads, so it is there to be copied.
 *
 * What is stored can be something else than an armored key: a contact's card
 * may hold the address of one. That is shown as it is.
 */
@customElement('alps-public-key')
export class AlpsPublicKey extends LitElement {
  @consume({ context: i18nContext })
  i18nStore!: I18nStore;

  /** The key as it is stored. */
  @property({ attribute: false }) value = '';

  /** Empty for a value no key can be read from; null until it is known. */
  @state() private fingerprint: string | null = null;

  static styles = css`
    :host {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      min-block-size: 30px;
    }
    .fingerprint {
      white-space: normal;
    }
    .as-written {
      min-inline-size: 0;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
    alps-icon-btn {
      flex: none;
      color: var(--text-muted, #6b7280);
    }
  `;

  protected willUpdate(changed: PropertyValues<this>) {
    if (!changed.has('value')) return;
    this.fingerprint = null;
    void this.read(this.value);
  }

  private async read(value: string) {
    let fingerprint = '';
    try {
      const openpgp = await import('openpgp');
      fingerprint = (await openpgp.readKey({ armoredKey: value })).getFingerprint();
    } catch {
      // Not an armored key, or a damaged one.
    }
    // Another key may have taken its place meanwhile.
    if (value === this.value) this.fingerprint = fingerprint;
  }

  private async copy() {
    let detail: Record<string, unknown>;
    try {
      await navigator.clipboard.writeText(this.value);
      detail = { message: this.i18nStore?.t('originalMessage.copied'), duration: 3000 };
    } catch {
      detail = { message: this.i18nStore?.t('originalMessage.copyFailed'), type: 'error', duration: 3000 };
    }
    window.dispatchEvent(new CustomEvent('show-toast', { detail }));
  }

  render() {
    return html`
      ${this.fingerprint ? html`<span class="fingerprint">${shownFingerprint(this.fingerprint)}</span>`
        : html`<span class="as-written">${this.fingerprint === null ? nothing : this.value}</span>`}
      <alps-icon-btn icon="copy" title=${this.i18nStore?.t('originalMessage.copyClipboard') ?? ''} @click=${this.copy}></alps-icon-btn>
    `;
  }
}
