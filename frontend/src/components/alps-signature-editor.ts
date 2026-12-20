import { css, html, LitElement } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { consume } from '@lit/context';
import { loadComponent } from '../plugin-registry';
import { i18nContext, type I18nStore } from '../store/i18n-store';
import type { SettingsStore } from '../store/settings-store';
import { signatureText, signatureTooLong, type Signature } from '../utils/signature';
import type { AlpsRichSignature } from './alps-rich-signature';
import type { UnsavedChanges } from './settings-window';
import './alps-loader';
import './alps-page-load-error';
import './alps-setting-group';
import './alps-textarea';
import './alps-toggle';

/** One signature with two editing modes. Only valid edits leave this
 * component. The owner supplies the saved value and handles persistence. */
@customElement('alps-signature-editor')
export class AlpsSignatureEditor extends LitElement implements UnsavedChanges {
  @consume({ context: i18nContext }) i18nStore!: I18nStore;
  @property({ attribute: false }) value: Signature = '';
  @property() status: SettingsStore['signatureStatus'] = 'idle';
  @state() private richSignature?: boolean;
  @state() private oversizedSignature?: Signature;

  static styles = css`
    :host { display: block; }

    .signature-format {
      align-self: flex-start;
      max-inline-size: 100%;
      --toggle-padding-inline: 10px;
    }

    .signature-status {
      --loader-size: 14px;
      min-block-size: 18px;
      color: var(--text-muted);
      font-size: 13px;
    }
  `;

  private languageChanged = () => this.requestUpdate();

  connectedCallback() {
    super.connectedCallback();
    this.i18nStore?.addEventListener('change', this.languageChanged);
  }

  disconnectedCallback() {
    this.i18nStore?.removeEventListener('change', this.languageChanged);
    super.disconnectedCallback();
  }

  get hasUnsavedChanges() {
    return this.oversizedSignature !== undefined || !!this.pendingEdit;
  }

  discardUnsavedChanges() {
    this.oversizedSignature = undefined;
  }

  private flush() {
    this.dispatchEvent(new Event('signature-blur'));
  }

  get pendingEdit() {
    return this.shadowRoot?.querySelector<AlpsRichSignature>('alps-rich-signature')?.pendingImage;
  }

  private async switchSignatureFormat(e: CustomEvent<{ value: string }>) {
    const pending = this.pendingEdit;
    if (pending) await pending;
    this.richSignature = e.detail.value === 'html';
  }

  private editSignature(value: Signature) {
    // Let the user shorten an oversized paste in place, without ever
    // installing it in the composer or blocking other settings writes.
    this.oversizedSignature = signatureTooLong(value) ? value : undefined;
    if (this.oversizedSignature !== undefined) return;
    this.value = value;
    this.dispatchEvent(new CustomEvent('signature-input', { detail: value }));
  }

  render() {
    const value = this.oversizedSignature ?? this.value;
    const rich = this.richSignature ?? typeof value !== 'string';
    const t = (key: string) => this.i18nStore?.t(key) ?? key;
    const label = t('settings.identity.signature');
    const error = this.oversizedSignature !== undefined ? t('settings.identity.signatureLimit') : '';
    const status = this.status;
    const editor = { component: 'alps-rich-signature', load: () => import('./alps-rich-signature') };
    return html`
      <alps-setting-group label=${label} description=${t('settings.identity.signatureDesc')}>
        <alps-toggle class="signature-format" .label=${label} .value=${rich ? 'html' : 'text'}
          .options=${[
            { value: 'text', label: t('settings.reading.plainText') },
            { value: 'html', label: t('settings.reading.richText') },
          ]}
          @change=${this.switchSignatureFormat}
        ></alps-toggle>
        ${rich ? loadComponent(editor, () => this.requestUpdate()) ? html`
          <alps-rich-signature .value=${value} label=${label} .errorMessage=${error}
            @signature-input=${(e: CustomEvent<Signature>) => {
              // Deleting the last character must not replace the focused editor.
              this.richSignature = true;
              this.editSignature(e.detail);
            }}
            @signature-blur=${this.flush}></alps-rich-signature>
        ` : html`<alps-page-load-error></alps-page-load-error>` : html`
          ${typeof value !== 'string' ? html`<div class="signature-status">${t('settings.identity.signaturePlainEdit')}</div>` : ''}
          <alps-textarea label=${label} .value=${signatureText(value)} .errorMessage=${error}
            @input=${(e: Event) => this.editSignature((e.target as HTMLTextAreaElement).value)}
            @change=${this.flush}></alps-textarea>
        `}
        <div class="signature-status" role="status">
          ${error ? '' : status === 'saving' ? html`<alps-loader role="none" .text=${t('floatingComposer.saving')}></alps-loader>`
            : status === 'saved' ? t('floatingComposer.autosaved') : status === 'failed' ? t('settings.saveFailed') : ''}
        </div>
      </alps-setting-group>
    `;
  }
}
