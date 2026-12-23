import { LitElement, css, html, nothing, type PropertyValues } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { consume } from '@lit/context';
import { i18nContext, type I18nStore } from '../store/i18n-store';
import { readUserSettings } from '../store/settings-store';
import { imageTypes } from '../utils/attachment-utils';
import { sanitizeMessageHTML } from '../utils/html-sanitizer';
import { motionStyles } from '../utils/motion';
import { setupIframeSizing } from '../utils/reader-utils';
import { cleanSignature, hostedImage, sameSignature, signatureFromSource, signatureImage, signatureMarkup, signatureSize, type Signature } from '../utils/signature';
import { embeddedImages, scaleEmbedded, signaturePaste } from '../utils/signature-images';
import './alps-button';
import './alps-loader';
import './alps-textarea';

/** The text of an HTML file, in the encoding its BOM or meta tag names. Word
 * and Outlook write a signature in the encoding of the system they run on, or
 * in UTF-16. */
export async function readHtmlFile(file: File): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let charset: string | undefined;
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    charset = 'utf-8';
  } else if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    charset = 'utf-16le';
  } else if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    charset = 'utf-16be';
  } else {
    charset = /charset\s*=\s*["']?\s*([\w-]+)/i.exec(new TextDecoder('latin1').decode(bytes.subarray(0, 4096)))?.[1];
  }
  try {
    return new TextDecoder(charset ?? 'utf-8').decode(bytes);
  } catch {
    return new TextDecoder().decode(bytes);
  }
}

/**
 * A signature edited as its source, with a preview: for one with tables,
 * styles or images on the web, which the rich text editor cannot hold. What
 * leaves here is the cleaned source, never the text as typed.
 */
@customElement('alps-html-signature')
export class AlpsHtmlSignature extends LitElement {
  @consume({ context: i18nContext }) private i18n!: I18nStore;
  @property({ attribute: false }) value: Signature = '';
  @property() label = '';
  @property() errorMessage = '';
  @state() pendingImage?: Promise<void>;
  @state() private source = '';
  @state() private preview = '';
  @state() private imagesLeftOut = false;
  private displayed?: Signature;
  /** The embedded images scaled here or saved before, the only ones a message can carry. */
  private images = new Set<string>();
  /** Those already tried, so a broken one is not decoded again with every key. */
  private tried = new Set<string>();
  private previewTimer?: ReturnType<typeof setTimeout>;

  static styles = [motionStyles, css`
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
    this.renderRoot.querySelector('alps-textarea')?.focus();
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

  private insert(markup: string) {
    this.area.setRangeText(markup, this.area.selectionStart, this.area.selectionEnd, 'end');
    this.edited();
  }

  private pick(accept: string, use: (files: File[]) => Promise<void>) {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.onchange = () => {
      const files = Array.from(input.files ?? []);
      if (files.length) this.track(use(files));
    };
    input.click();
  }

  private insertFile = async ([file]: File[]) => {
    // The head and the stylesheets go here, so the source shown is short
    // enough to read. An image it names on the user's disk stays in the text,
    // and the note below says it is left out.
    const text = await readHtmlFile(file);
    if (!this.isConnected) return;
    this.insert(cleanSignature(text, src => src || null));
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
        <alps-button icon="fileCode" @click=${() => this.pick('.html,.htm,text/html', this.insertFile)}>${t('settings.identity.signatureInsertFile')}</alps-button>
        <alps-button icon="image" ?disabled=${this.pendingImage}
          @click=${() => this.pick(imageTypes.join(','), this.insertImage)}>${t('floatingComposer.insertImage')}</alps-button>
        ${this.pendingImage ? html`<alps-loader .text=${t('settings.loading')}></alps-loader>` : nothing}
      </div>
      <alps-textarea code input-dir="ltr" label=${this.label} .value=${this.source} .errorMessage=${this.errorMessage}
        @input=${this.edited}
        @change=${() => this.dispatchEvent(new Event('signature-blur'))}></alps-textarea>
      <p class="note">${t('settings.identity.signatureHtmlDesc')}</p>
      ${this.imagesLeftOut ? html`<p class="note left-out" role="status">${t('settings.identity.signatureImagesLeftOut')}</p>` : nothing}
      ${this.preview ? html`
        <p class="caption">${t('attachment.preview')}</p>
        <div class="preview">
          <iframe title=${t('attachment.preview')}
            sandbox="allow-popups allow-popups-to-escape-sandbox allow-same-origin"
            .srcdoc=${sanitizeMessageHTML(this.preview, { mailbox: '', messageUid: '', allowRemoteResources: true, flush: true })}
            @load=${this.showPreview}></iframe>
        </div>
      ` : nothing}
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'alps-html-signature': AlpsHtmlSignature;
  }
}
