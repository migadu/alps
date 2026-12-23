import { css, html, LitElement } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { consume } from '@lit/context';
import { loadComponent } from '../plugin-registry';
import { i18nContext, type I18nStore } from '../store/i18n-store';
import type { SettingsStore } from '../store/settings-store';
import { cleanSignature, hostedImage, signatureFromSource, signatureHasLayout, signatureImage, signatureText, signatureTooLong, type Signature } from '../utils/signature';
import type { AlpsHtmlSignature } from './alps-html-signature';
import type { AlpsRichSignature } from './alps-rich-signature';
import type { UnsavedChanges } from './settings-window';
import './alps-loader';
import './alps-page-load-error';
import './alps-setting-group';
import './alps-textarea';
import './alps-toggle';

type Mode = 'text' | 'rich' | 'html';

/** One signature with three editing modes. Only valid edits leave this
 * component. The owner supplies the saved value and handles persistence.
 * Until the user picks a mode, the value decides it: the simplest that holds
 * all of the signature. */
@customElement('alps-signature-editor')
export class AlpsSignatureEditor extends LitElement implements UnsavedChanges {
  @consume({ context: i18nContext }) i18nStore!: I18nStore;
  @property({ attribute: false }) value: Signature = '';
  @property() status: SettingsStore['signatureStatus'] = 'idle';
  @state() private mode?: Mode;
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
    return this.shadowRoot?.querySelector<AlpsRichSignature | AlpsHtmlSignature>('alps-rich-signature, alps-html-signature')?.pendingImage;
  }

  private async switchSignatureFormat(e: CustomEvent<{ value: Mode }>) {
    while (this.pendingEdit) await this.pendingEdit;
    this.mode = e.detail.value;
  }

  /** A paste the rich text editor cannot hold goes on in the source editor. */
  private openSource(e: CustomEvent<string>) {
    this.mode = 'html';
    this.editSignature(signatureFromSource(cleanSignature(e.detail, src => (signatureImage(src) || hostedImage(src) ? src : null))));
  }

  private editSignature(value: Signature) {
    // Let the user shorten an oversized paste in place, without ever
    // installing it in the composer or blocking other settings writes.
    this.oversizedSignature = signatureTooLong(value) ? value : undefined;
    if (this.oversizedSignature !== undefined) return;
    this.value = value;
    this.dispatchEvent(new CustomEvent('signature-input', { detail: value }));
  }

  private renderEditor(mode: Mode, value: Signature, label: string, error: string) {
    if (mode === 'text') return html`
      <alps-textarea label=${label} .value=${signatureText(value)} .errorMessage=${error}
        @input=${(e: Event) => this.editSignature((e.target as HTMLTextAreaElement).value)}
        @change=${this.flush}></alps-textarea>
    `;
    const editor = mode === 'rich'
      ? { component: 'alps-rich-signature', load: () => import('./alps-rich-signature') }
      : { component: 'alps-html-signature', load: () => import('./alps-html-signature') };
    if (!loadComponent(editor, () => this.requestUpdate())) return html`<alps-page-load-error></alps-page-load-error>`;
    const edit = (e: CustomEvent<Signature>) => {
      // Deleting the last character, or the table that needed this mode, must
      // not replace the focused editor.
      this.mode = mode;
      this.editSignature(e.detail);
    };
    return mode === 'rich' ? html`
      <alps-rich-signature .value=${value} label=${label} .errorMessage=${error}
        @signature-input=${edit} @signature-source=${this.openSource} @signature-blur=${this.flush}></alps-rich-signature>
    ` : html`
      <alps-html-signature .value=${value} label=${label} .errorMessage=${error}
        @signature-input=${edit} @signature-blur=${this.flush}></alps-html-signature>
    `;
  }

  render() {
    const value = this.oversizedSignature ?? this.value;
    const layout = typeof value !== 'string' && signatureHasLayout(value.html);
    const mode = this.mode ?? (typeof value === 'string' ? 'text' : layout ? 'html' : 'rich');
    const t = (key: string) => this.i18nStore?.t(key) ?? key;
    const label = t('settings.identity.signature');
    const error = this.oversizedSignature !== undefined ? t('settings.identity.signatureLimit') : '';
    const status = this.status;
    const warning = mode === 'text' && typeof value !== 'string' ? t('settings.identity.signaturePlainEdit')
      : mode === 'rich' && layout ? t('settings.identity.signatureRichEdit') : '';
    return html`
      <alps-setting-group label=${label} description=${t('settings.identity.signatureDesc')}>
        <alps-toggle class="signature-format" .label=${label} .value=${mode}
          .options=${[
            { value: 'text', label: t('settings.reading.plainText') },
            { value: 'rich', label: t('settings.identity.signatureRich') },
            { value: 'html', label: t('settings.identity.signatureHtml') },
          ]}
          @change=${this.switchSignatureFormat}
        ></alps-toggle>
        ${warning ? html`<div class="signature-status">${warning}</div>` : ''}
        ${this.renderEditor(mode, value, label, error)}
        <div class="signature-status" role="status">
          ${error ? '' : status === 'saving' ? html`<alps-loader role="none" .text=${t('floatingComposer.saving')}></alps-loader>`
            : status === 'saved' ? t('floatingComposer.autosaved') : status === 'failed' ? t('settings.saveFailed') : ''}
        </div>
      </alps-setting-group>
    `;
  }
}
