import { LitElement, css, html, nothing, type PropertyValues } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { consume } from '@lit/context';
import { i18nContext, type I18nStore } from '../store/i18n-store';
import { readUserSettings } from '../store/settings-store';
import { imageTypes, pickFiles } from '../utils/attachment-utils';
import { fieldStyles } from '../utils/field-styles';
import { sanitizeMessageHTML } from '../utils/html-sanitizer';
import { motionStyles } from '../utils/motion';
import { setupIframeSizing } from '../utils/reader-utils';
import { cleanSignature, hostedImage, sameSignature, signatureFromSource, signatureImage, signatureMarkup, signatureSize, type Signature } from '../utils/signature';
import { embeddedImages, HTML_FILES, scaleEmbedded, signatureFile, signaturePaste } from '../utils/signature-images';
import './alps-button';
import './alps-loader';
import './alps-textarea';

/**
 * A signature the rich text editor cannot hold, with tables, styles or images
 * on the web. It is shown as recipients see it, and edited as its source once
 * `sourceOpen` opens that. What leaves here is the cleaned source, never the
 * text as typed.
 */
@customElement('alps-html-signature')
export class AlpsHtmlSignature extends LitElement {
  @consume({ context: i18nContext }) private i18n!: I18nStore;
  @property({ attribute: false }) value: Signature = '';
  @property() label = '';
  @property() errorMessage = '';
  @property({ type: Boolean }) sourceOpen = false;
  /** Whether the last edit named an image that cannot be part of a message. */
  imagesLeftOut = false;
  @state() pendingImage?: Promise<void>;
  @state() private source = '';
  @state() private preview = '';
  private displayed?: Signature;
  /** The embedded images scaled here or saved before, the only ones a message can carry. */
  private images = new Set<string>();
  /** Those already tried, so a broken one is not decoded again with every key. */
  private tried = new Set<string>();
  private previewTimer?: ReturnType<typeof setTimeout>;
  private justOpened = false;

  static styles = [motionStyles, fieldStyles, css`
    :host { display: block; min-inline-size: 0; --textarea-min-height: 160px; }
    .tools { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-block-end: 6px; }
    .note, .caption { margin-block: 6px 0; color: var(--text-muted); font-size: 13px; }
    .caption { margin-block-start: 12px; }
    .preview {
      margin-block-start: 6px;
      padding: 8px 12px;
      border: 1px solid var(--border-color);
      border-radius: var(--input-radius, 6px);
      background: var(--bg-primary);
    }
    /* Measured from nothing: a frame's document is never shorter than the frame. */
    iframe { display: block; inline-size: 100%; block-size: 1px; border: none; }
  `];

  override focus() {
    if (!this.sourceOpen) return this.renderRoot.querySelector<HTMLElement>('alps-button')?.focus();
    const textarea = this.renderRoot.querySelector('alps-textarea')!;
    void textarea.updateComplete.then(() => {
      // Given its value, a textarea has the caret at the end, and scrolls there.
      if (this.justOpened) this.area.setSelectionRange(0, 0);
      this.justOpened = false;
      textarea.focus();
    });
  }

  private disconnectPreviewObserver() {
    this.renderRoot.querySelector<HTMLIFrameElement & { _ro?: ResizeObserver }>('iframe')?._ro?.disconnect();
  }

  private setPreview(markup: string) {
    if (!markup && this.preview) this.disconnectPreviewObserver();
    this.preview = markup;
  }

  disconnectedCallback() {
    clearTimeout(this.previewTimer);
    this.disconnectPreviewObserver();
    super.disconnectedCallback();
  }

  protected willUpdate(changed: PropertyValues) {
    if (changed.has('sourceOpen')) this.justOpened = this.sourceOpen;
    // The store echoes each edit. Only a value from elsewhere replaces the source.
    if (!changed.has('value') || (this.displayed !== undefined && sameSignature(this.value, this.displayed))) return;
    this.displayed = this.value;
    this.source = typeof this.value === 'string' ? signatureMarkup(this.value) : this.value.html;
    this.images = new Set(embeddedImages(this.source).filter(signatureImage));
    clearTimeout(this.previewTimer);
    this.setPreview(this.clean());
  }

  private clean(): string {
    this.imagesLeftOut = false;
    return cleanSignature(this.source, src => {
      if (hostedImage(src) || this.images.has(src)) return src;
      this.imagesLeftOut ||= !!src;
      return null;
    });
  }

  private commit() {
    this.source = this.area.value;
    const markup = this.clean();
    this.displayed = signatureFromSource(markup);
    clearTimeout(this.previewTimer);
    this.previewTimer = setTimeout(() => { this.setPreview(markup); }, 300);
    this.dispatchEvent(new CustomEvent('signature-input', { detail: this.displayed }));
  }

  private get area(): HTMLTextAreaElement {
    return this.renderRoot.querySelector('alps-textarea')!.shadowRoot!.querySelector('textarea')!;
  }

  private edited = () => {
    this.commit();
    const images = embeddedImages(this.source).filter(src => !this.images.has(src) && !this.tried.has(src));
    if (!images.length) return;
    images.forEach(src => this.tried.add(src));
    this.track(this.scale(scaleEmbedded(this.source, images)));
  };

  /** Settings waits for the image before it closes or shows another editor. */
  private track(work: Promise<void>) {
    const pending = Promise.all([this.pendingImage, work]).then(() => {
      if (this.pendingImage === pending) this.pendingImage = undefined;
    });
    this.pendingImage = pending;
  }

  /** Puts each scaled image where the original is in the text, which may have
   * been edited meanwhile. The caret stays where it is. */
  private async scale(scaled: Promise<Map<string, string | null>>) {
    const results = await scaled;
    if (!this.isConnected) return;
    for (const [src, logo] of results) {
      if (!logo) continue;
      this.images.add(logo);
      const area = this.area;
      for (let at = area.value.indexOf(src); at >= 0; at = area.value.indexOf(src, at + logo.length)) {
        area.setRangeText(logo, at, at + src.length, 'preserve');
      }
    }
    this.commit();
  }

  /** Where the caret is, or at the end while the source is out of sight. */
  private insert(markup: string) {
    const { value, selectionStart, selectionEnd } = this.area;
    const [from, to] = this.sourceOpen ? [selectionStart, selectionEnd] : [value.length, value.length];
    this.area.setRangeText(markup, from, to, 'end');
    this.edited();
  }

  private insertFile = async ([file]: File[]) => {
    const markup = await signatureFile(file);
    if (this.isConnected) this.insert(markup);
  };

  private insertImage = async (files: File[]) => {
    try {
      const markup = await signaturePaste('', files, signatureSize(signatureFromSource(this.source))).scaled ?? '';
      if (!this.isConnected) return;
      embeddedImages(markup).forEach(src => this.images.add(src));
      this.insert(markup);
    } catch {
      if (!this.isConnected) return;
      window.dispatchEvent(new CustomEvent('show-toast', {
        detail: { message: this.i18n.t('settings.identity.signatureImageFailed'), type: 'error' },
      }));
    }
  };

  private showPreview = (e: Event) => {
    const frame = e.target as HTMLIFrameElement;
    // The height of the source before this one, which may have been taller.
    frame.style.height = '';
    setupIframeSizing(frame, !!readUserSettings().themeIframeContent);
  };

  render() {
    const t = (key: string) => this.i18n.t(key);
    return html`
      <div class="tools">
        <alps-button icon="code" .pressed=${this.sourceOpen}
          @click=${() => this.dispatchEvent(new Event('signature-source-toggle'))}>${t('settings.identity.signatureSource')}</alps-button>
        <alps-button icon="fileText"
          @click=${() => pickFiles(HTML_FILES, files => this.track(this.insertFile(files)))}>${t('settings.identity.signatureInsertFile')}</alps-button>
        ${this.sourceOpen ? html`
          <alps-button icon="image" ?disabled=${this.pendingImage}
            @click=${() => pickFiles(imageTypes.join(','), files => this.track(this.insertImage(files)))}>${t('floatingComposer.insertImage')}</alps-button>
        ` : html`
          <alps-button icon="trash" variant="danger"
            @click=${() => this.dispatchEvent(new Event('signature-remove'))}>${t('messageComposer.remove')}</alps-button>
        `}
        ${this.pendingImage ? html`<alps-loader .text=${t('settings.loading')}></alps-loader>` : nothing}
      </div>
      <div class="source" ?hidden=${!this.sourceOpen}>
        <alps-textarea code input-dir="ltr" label=${this.label} .value=${this.source} .errorMessage=${this.errorMessage}
          @input=${this.edited}
          @change=${() => this.dispatchEvent(new Event('signature-blur'))}></alps-textarea>
        <p class="note">${t('settings.identity.signatureHtmlDesc')}</p>
      </div>
      ${this.preview ? html`
        ${this.sourceOpen ? html`<p class="caption">${t('attachment.preview')}</p>` : nothing}
        <div class="preview">
          <iframe title=${t('attachment.preview')}
            sandbox="allow-popups allow-popups-to-escape-sandbox allow-same-origin"
            .srcdoc=${sanitizeMessageHTML(this.preview, { mailbox: '', messageUid: '', allowRemoteResources: true, flush: true })}
            @load=${this.showPreview}></iframe>
        </div>
      ` : nothing}
      ${this.sourceOpen ? nothing : html`
        <p class="note">${t('settings.identity.signatureLayoutDesc')}</p>
        ${this.errorMessage ? html`<p class="field-error" role="alert">${this.errorMessage}</p>` : nothing}
      `}
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'alps-html-signature': AlpsHtmlSignature;
  }
}
