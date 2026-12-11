import { LitElement, html, css, nothing, type PropertyValues } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { renderIcon, formatSize } from '../utils/ui';
import { getAttachmentTypeInfo, type AttachmentTypeInfo } from '../utils/attachment-type';
import { consume } from '@lit/context';
import { i18nContext, I18nStore } from '../store/i18n-store';
import { motionStyles } from '../utils/motion';

/**
 * The largest image an attachment pill draws a thumbnail from, 1 MiB: most
 * screenshots and pictures pasted into a message, few photos from a camera.
 * What a thumbnail loads is bounded by it, whatever the message carries.
 */
const THUMBNAIL_MAX_BYTES = 1 << 20;

@customElement('alps-attachment-pill')
export class AttachmentPill extends LitElement {
  @consume({ context: i18nContext })
  i18nStore!: I18nStore;
  @property({ type: Object }) attachment: any = null;
  @property({ type: String }) downloadUrl = '';
  @property({ type: String }) fallbackName = 'Unknown attachment';

  @property({ type: Boolean }) removable = false;
  @property({ type: Boolean, reflect: true }) compact = false;

  @state() private imgError = false;

  /** A pill is reused for another attachment when its list re-renders, and an
   * image that failed to load for the previous one says nothing about this one. */
  protected willUpdate(changed: PropertyValues): void {
    if (changed.has('attachment')) this.imgError = false;
  }

  static styles = [motionStyles, css`
    .attachment-chip {
      display: inline-flex;
      align-items: center;
      width: 100%;
      min-width: 0;
      max-width: 100%;
      box-sizing: border-box;
      gap: 8px;
      /* The type square sits as far from the border as it does from the top. */
      padding: 4px;
      padding-inline-end: 8px;
      border: 1px solid var(--border-color);
      border-radius: var(--radius-md, 6px);
      background: var(--bg-primary);
      color: var(--text-color);
      text-decoration: none;
      font-size: 13px;
      transition: all 0.2s ease;
      position: relative;
      overflow: hidden;
    }

    .progress-bar {
      position: absolute;
      inset-inline-start: 0;
      top: 0;
      bottom: 0;
      width: var(--progress, 0%);
      /* A tint of the theme's accent. It was --bg-selected at 30%: #EFF6FF
         over a white pill, a fill drawn at the right width that nobody could
         see. 18% is what the palest accent, ocean-light's, needs to stand out
         from its pill; attachment-pill-progress.test.ts checks every theme. */
      background: color-mix(in srgb, var(--accent-color, #2563eb) 18%, transparent);
      transition: width 0.1s linear;
      pointer-events: none;
      z-index: 0;
    }

    .attachment-icon, .attachment-name, .attachment-size, .remove-btn {
      position: relative;
      z-index: 1;
    }

    :host([compact]) .attachment-chip {
      padding: 2px 4px;
      border-radius: var(--radius-sm, 4px);
      gap: 6px;
    }

    .attachment-icon {
      color: var(--text-muted);
      flex-shrink: 0;
      display: flex;
    }

    .icon {
      width: 16px;
      height: 16px;
      fill: currentColor;
    }

    :host([compact]) .icon {
      width: 16px;
      height: 16px;
    }

    .attachment-name {
      font-weight: 500;
      flex: 1;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    :host([compact]) .attachment-name {
      flex: 1 auto;
      font-size: 12px;
    }

    .attachment-size {
      font-size: 12px;
      color: var(--text-muted);
      flex-shrink: 0;
    }

    :host([compact]) .attachment-size {
      font-size: 11px;
    }

    /* A file whose upload the server no longer holds: it has to be added again. */
    .attachment-size.missing {
      color: var(--error, #ef4444);
    }

    .remove-btn {
      background: none;
      border: none;
      color: var(--text-muted);
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 3px;
      border-radius: var(--radius-sm, 4px);
      margin-inline-end: -4px;
    }

    .remove-btn:hover {
      color: var(--text-color);
    }

    .remove-btn .icon {
      width: 14px;
      height: 14px;
    }

    .attachment-chip { cursor: pointer; }

    .attachment-thumb {
      flex-shrink: 0;
      width: 22px;
      height: 22px;
      border-radius: var(--radius-sm, 4px);
      overflow: hidden;
      display: flex;
      align-items: center;
      justify-content: center;
      background: var(--bg-secondary);
      border: 1px solid var(--border-color);
      position: relative;
      z-index: 1;
    }
    .attachment-thumb img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
    .attachment-icon.typed {
      width: 22px;
      height: 22px;
      border-radius: var(--radius-sm, 4px);
      display: flex;
      align-items: center;
      justify-content: center;
    }
    /* A file type's own colour, on a tint of it. */
    .tinted {
      color: var(--type-color);
      background: color-mix(in srgb, var(--type-color) 12%, transparent);
    }
    :host([compact]) .attachment-thumb,
    :host([compact]) .attachment-icon.typed {
      width: 18px;
      height: 18px;
    }
    .preview-btn {
      background: none;
      border: none;
      color: var(--text-muted);
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 3px;
      border-radius: var(--radius-sm, 4px);
      position: relative;
      z-index: 1;
    }
    .preview-btn:hover {
      color: var(--text-primary);
      background: var(--bg-secondary);
    }
    .preview-btn .icon {
      width: 14px;
      height: 14px;
    }
  `];

  /** The name the pill shows. A stored part says Filename, a composer entry filename. */
  private get name(): string {
    const a = this.attachment;
    return a.Filename || a.filename || a.name || this.fallbackName;
  }

  private typeInfo(): AttachmentTypeInfo {
    const a = this.attachment;
    return getAttachmentTypeInfo(a.MIMEType || a.contentType || a.type, this.name);
  }

  /**
   * How far an upload has got, as "29% of 768 KB". The words and their
   * spacing come from the dictionary, since each language orders and spaces
   * the parts its own way (German writes "29 % von 768 KB"). The English
   * template is for a pill mounted without a store.
   */
  private uploadProgress(percent: number, size: number): string {
    return this.i18nStore?.t('attachment.uploadProgress', { percent, size: formatSize(size, this.i18nStore) })
      || `${percent}% of ${formatSize(size, this.i18nStore)}`;
  }

  /**
   * Opens the preview instead of downloading, for a stored attachment the
   * preview can show. A composer entry has no stored bytes to show, and a
   * type the preview cannot draw keeps the download the link already is.
   */
  private _handlePreview(e: Event) {
    if (this.removable || !this.downloadUrl || !this.typeInfo().isPreviewable) return;
    e.preventDefault();
    // The button sits inside the link, and both call this.
    e.stopPropagation();
    this.dispatchEvent(new CustomEvent('preview-attachment', {
      bubbles: true,
      composed: true,
      detail: { attachment: this.attachment },
    }));
  }

  private _handleRemove(e: Event) {
    e.preventDefault();
    e.stopPropagation();
    this.dispatchEvent(new CustomEvent('remove-attachment', {
      bubbles: true,
      composed: true,
      detail: { attachment: this.attachment }
    }));
  }

  render() {
    if (!this.attachment) return html``;
    const name = this.name;
    const size = this.attachment.Size || this.attachment.size || 0;
    const uploading = this.attachment.uploading;
    const progress = this.attachment.progress || 0;
    const info = this.typeInfo();
    const previewable = !this.removable && !!this.downloadUrl && info.isPreviewable;
    // A thumbnail only for a stored image: a composer entry has no URL to draw
    // from. And only for one of at most THUMBNAIL_MAX_BYTES: a thumbnail is
    // the whole attachment, scaled down in the page, so three 4 MB photos cost
    // 12 MB to draw three small squares, each read in full from the mail
    // server. A larger image shows its icon, and the preview shows it whole.
    const thumb = info.isImage && this.downloadUrl && !this.imgError && size <= THUMBNAIL_MAX_BYTES;

    const content = html`
      ${uploading ? html`<div class="progress-bar" style="--progress: ${progress}%"></div>` : ''}
      ${thumb ? html`
        <div class="attachment-thumb">
          <img src="${this.downloadUrl}" alt="" loading="lazy" @error=${() => { this.imgError = true; }} />
        </div>
      ` : html`
        <div
          class="attachment-icon typed ${info.themeClass} ${info.color ? 'tinted' : ''}"
          style=${info.color ? `--type-color: ${info.color}` : nothing}
        >${renderIcon(info.icon)}</div>
      `}
      <span class="attachment-name"><bdi>${name}</bdi></span>
      ${this.attachment.missing ? html`
        <span class="attachment-size missing">${this.i18nStore?.t('attachment.addAgain')}</span>
      ` : html`
        <span class="attachment-size"><bdi>${uploading ? this.uploadProgress(progress, size) : formatSize(size, this.i18nStore)}</bdi></span>
      `}
      ${previewable ? html`
        <button class="preview-btn" @click=${this._handlePreview} title="${this.i18nStore?.t('attachment.preview')}">
          ${renderIcon('eye')}
        </button>
      ` : ''}
      ${this.removable ? html`
        <button class="remove-btn" @click=${this._handleRemove} title="${this.i18nStore?.t('attachment.remove')}">
          ${renderIcon('x')}
        </button>
      ` : ''}
    `;

    if (this.downloadUrl) {
      return html`
        <a href="${this.downloadUrl}" download="${name}" class="attachment-chip" title="${name}" @click=${this._handlePreview}>
          ${content}
        </a>
      `;
    } else {
      return html`
        <div class="attachment-chip" title="${name}">
          ${content}
        </div>
      `;
    }
  }
}
