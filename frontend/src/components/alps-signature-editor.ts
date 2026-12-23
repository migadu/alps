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
import './alps-banner';
import './alps-button';
import './alps-loader';
import './alps-page-load-error';
import './alps-setting-group';
import './alps-textarea';
import './alps-toggle';

type Mode = 'text' | 'formatted';
type FormattedEditor = AlpsRichSignature | AlpsHtmlSignature;

/** One signature, as plain text or formatted. Only valid edits leave this
 * component. The owner supplies the saved value and handles persistence.
 * Until the user picks a mode, the value decides it. The value also decides
 * the editor of a formatted one: rich text as long as that holds all of it. */
@customElement('alps-signature-editor')
export class AlpsSignatureEditor extends LitElement implements UnsavedChanges {
  @consume({ context: i18nContext }) i18nStore!: I18nStore;
  @property({ attribute: false }) value: Signature = '';
  @property() status: SettingsStore['signatureStatus'] = 'idle';
  @state() private mode?: Mode;
  /** The source is edited whatever it holds, until the user closes it. */
  @state() private sourceOpen = false;
  @state() private imagesLeftOut = false;
  /** What Undo puts back: the signature saved, then one too long to be, if that was shown. */
  @state() private removed?: Signature[];
  /** Set as one editor takes the place of another, which had the focus. */
  private moveFocus = false;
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

  private get formattedEditor() {
    return this.shadowRoot?.querySelector<FormattedEditor>('alps-rich-signature, alps-html-signature');
  }

  get pendingEdit() {
    return this.formattedEditor?.pendingImage;
  }

  private async switchSignatureFormat(e: CustomEvent<{ value: Mode }>) {
    while (this.pendingEdit) await this.pendingEdit;
    this.mode = e.detail.value;
    this.sourceOpen = this.imagesLeftOut = false;
  }

  private async toggleSource() {
    while (this.pendingEdit) await this.pendingEdit;
    this.mode = 'formatted';
    this.sourceOpen = !this.sourceOpen;
    this.moveFocus = true;
  }

  private async removeSignature() {
    while (this.pendingEdit) await this.pendingEdit;
    const previous = this.oversizedSignature === undefined ? [this.value] : [this.value, this.oversizedSignature];
    this.mode = 'formatted';
    this.imagesLeftOut = false;
    this.moveFocus = true;
    this.editSignature('');
    this.removed = previous;
  }

  private undoRemove() {
    const previous = this.removed;
    this.removed = undefined;
    this.mode = 'formatted';
    this.moveFocus = true;
    previous?.forEach(signature => this.editSignature(signature));
  }

  /** A paste or a file the rich text editor does not take in itself. */
  private takeSource(e: CustomEvent<string>) {
    this.mode = 'formatted';
    this.imagesLeftOut = false;
    this.moveFocus = this.matches(':focus-within');
    this.editSignature(signatureFromSource(cleanSignature(e.detail, src => {
      if (signatureImage(src) || hostedImage(src)) return src;
      this.imagesLeftOut ||= !!src;
      return null;
    })));
  }

  protected updated() {
    const editor = this.formattedEditor;
    if (!this.moveFocus || !editor) return;
    this.moveFocus = false;
    // It may still be loading.
    void customElements.whenDefined(editor.localName).then(() => editor.updateComplete).then(() => editor.focus());
  }

  private editSignature(value: Signature) {
    this.removed = undefined;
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
    const rich = !this.sourceOpen && (typeof value === 'string' || !signatureHasLayout(value.html));
    // The rich text comes with the other editor, which a press of a button puts in its place.
    const editor = rich
      ? { component: 'alps-rich-signature', load: () => Promise.all([import('./alps-rich-signature'), import('./alps-html-signature')]) }
      : { component: 'alps-html-signature', load: () => import('./alps-html-signature') };
    if (!loadComponent(editor, () => this.requestUpdate())) return html`<alps-page-load-error></alps-page-load-error>`;
    const edit = (e: CustomEvent<Signature>) => {
      // Deleting the last character must not replace the focused editor.
      this.mode = mode;
      this.imagesLeftOut = 'imagesLeftOut' in e.target! && !!e.target.imagesLeftOut;
      this.editSignature(e.detail);
    };
    return rich ? html`
      <alps-rich-signature .value=${value} label=${label} .errorMessage=${error}
        @signature-input=${edit} @signature-source=${this.takeSource} @signature-source-toggle=${this.toggleSource}
        @signature-remove=${this.removeSignature} @signature-blur=${this.flush}></alps-rich-signature>
    ` : html`
      <alps-html-signature .value=${value} label=${label} .errorMessage=${error} .sourceOpen=${this.sourceOpen}
        @signature-input=${edit} @signature-source-toggle=${this.toggleSource} @signature-remove=${this.removeSignature}
        @signature-blur=${this.flush}></alps-html-signature>
    `;
  }

  render() {
    const value = this.oversizedSignature ?? this.value;
    const mode = this.mode ?? (typeof value === 'string' ? 'text' : 'formatted');
    const t = (key: string) => this.i18nStore?.t(key) ?? key;
    const label = t('settings.identity.signature');
    const error = this.oversizedSignature !== undefined ? t('settings.identity.signatureLimit') : '';
    const status = this.status;
    return html`
      <alps-setting-group label=${label} description=${t('settings.identity.signatureDesc')}>
        <alps-toggle class="signature-format" .label=${label} .value=${mode}
          .options=${[
            { value: 'text', label: t('settings.reading.plainText') },
            { value: 'formatted', label: t('settings.identity.signatureFormatted') },
          ]}
          @change=${this.switchSignatureFormat}
        ></alps-toggle>
        ${mode === 'text' && typeof value !== 'string' ? html`<div class="signature-status">${t('settings.identity.signaturePlainEdit')}</div>` : ''}
        ${this.renderEditor(mode, value, label, error)}
        ${this.imagesLeftOut ? html`<div class="signature-status left-out" role="status">${t('settings.identity.signatureImagesLeftOut')}</div>` : ''}
        ${this.removed && value === '' ? html`
          <alps-banner boxed role="status">
            ${t('settings.identity.signatureRemoved')}
            <alps-button slot="action" @click=${this.undoRemove}>${t('toast.undo')}</alps-button>
          </alps-banner>
        ` : ''}
        <div class="signature-status" role="status">
          ${error ? '' : status === 'saving' ? html`<alps-loader role="none" .text=${t('floatingComposer.saving')}></alps-loader>`
            : status === 'saved' ? t('floatingComposer.autosaved') : status === 'failed' ? t('settings.saveFailed') : ''}
        </div>
      </alps-setting-group>
    `;
  }
}
