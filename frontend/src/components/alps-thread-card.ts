import { LitElement, html, css } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { live } from 'lit/directives/live.js';
import { consume } from '@lit/context';
import { settingsContext, SettingsStore } from '../store/settings-store';
import { i18nContext, I18nStore } from '../store/i18n-store';
import { composeContext, ComposeStore } from '../store/compose-store';
import { FLAG_SEEN, FLAG_FLAGGED, FLAG_DRAFT } from '../utils/flags';
import { renderIcon, formatFullDate, bimiAvatarUrlFor } from '../utils/ui';
import { applyThemeToIframe, extractSnippet, setupIframeSizing } from '../utils/reader-utils';
import { renderLinkedText } from '../utils/linkify';
import { interceptMailtoClicks, openMailtoFromClick } from '../utils/mailto';
import { addressText, addressWarning, mixedScriptStyles } from '../utils/address-display';
import { isolatedSentence } from '../utils/bidi';
import { senderAddressOf } from '../utils/remote-content';

import './alps-recipient-pill';
import './alps-attachment-list';
import './alps-icon-btn';
import './alps-button';
import './alps-avatar';
import './alps-sender-auth-badge';
import './alps-popup';
import './alps-banner';
import './alps-loader';
import { motionStyles } from '../utils/motion';

interface ThreadMessageItem {
  message: any;
  content: string;
  mimeType: string;
  loading: boolean;
  attachments: any[];
  rawMessageHtml: string;
  hasHtml: boolean;
  hasText: boolean;
  activeBanners: any[];
  allowRemoteResources: boolean;
  hasRemoteResources: boolean;
  isSent: boolean;
  mailbox: string;
  expanded: boolean;
  loadFailed?: boolean;
}

@customElement('alps-thread-card')
export class AlpsThreadCard extends LitElement {
  @consume({ context: settingsContext })
  settingsStore!: SettingsStore;

  @consume({ context: i18nContext })
  i18nStore!: I18nStore;

  @consume({ context: composeContext })
  composeStore!: ComposeStore;

  @property({ type: Object }) item!: ThreadMessageItem;
  @property({ type: String }) mailbox!: string;
  @property({ type: Boolean }) showSenderAvatars = true;

  /**
   * Whether this message offers "Mark as unread" (or, unread, "Mark as read").
   * The reader decides: a message you sent has nothing to be unread about, and
   * the folder being read may not offer the toggle at all.
   */
  @property({ type: Boolean }) canToggleRead = false;

  /** Whether the remote-content banner offers "Always load from {sender}". The reader decides. */
  @property({ type: Boolean }) offerAlwaysLoad = false;
  /** Whether the sender is being added, which the button shows busy. */
  @property({ type: Boolean }) addingSender = false;

  static styles = [motionStyles, mixedScriptStyles, css`
    :host {
      display: block;
      scroll-margin-top: 32px;
    }

    /* A message has no frame of its own: it runs the width of the pane, and
       a rule parts it from the next. A frame around each one, with a margin
       around that, was width taken from the message, most of all on a phone. */
    .thread-card {
      border-block-end: 1px solid var(--border-color);
      background: var(--bg-primary, #fff);
      overflow: hidden;
    }

    .thread-card-header {
      padding: 12px 16px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      cursor: pointer;
      user-select: none;
      background: var(--bg-primary, #fff);
      transition: background-color 0.2s ease;
    }

    .thread-card-header:hover {
      background: var(--bg-secondary, #fafafa);
    }

    .thread-card.expanded .thread-card-header {
      background: var(--bg-primary, #fff);
    }

    .thread-card-summary {
      display: flex;
      align-items: center;
      gap: 12px;
      flex: 1;
      min-width: 0;
    }

    .thread-card-sender {
      display: flex;
      flex-direction: column;
      justify-content: center;
      min-width: 0;
      max-width: 200px;
      line-height: 1.2;
    }

    .thread-card-sender-heading {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      min-width: 0;
    }

    .thread-card-sender-name {
      font-weight: 600;
      font-size: 14px;
      line-height: 1.25;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .thread-card-sender-address {
      font-size: 12px;
      font-weight: 400;
      line-height: 1.2;
      color: var(--text-muted);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .avatar-container {
      display: inline-flex;
      flex-shrink: 0;
    }

    .thread-card-snippet {
      font-size: 13px;
      color: var(--text-muted);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      flex: 1;
    }

    .thread-card-meta {
      display: flex;
      align-items: center;
      gap: 12px;
    }

    .thread-card-date {
      font-size: 12px;
      color: var(--text-muted);
      white-space: nowrap;
    }

    .thread-card-badge {
      font-size: 10px;
      padding: 2px 6px;
      border-radius: var(--radius-sm, 4px);
      background: var(--bg-secondary, #e5e7eb);
      color: var(--text-color, #374151);
      font-weight: 500;
      border: 1px solid var(--border-color);
    }

    .thread-card-body {
      padding: 0;
    }

    /* Under the sender, and part of the same message: no rule between. */
    .thread-card .reader-meta {
      padding-block: 0 12px;
      padding-inline: 16px;
      background: transparent;
    }

    .thread-card alps-attachment-list {
      width: auto !important;
      display: block;
      margin: 0;
    }

    .thread-card alps-banner {
      width: auto !important;
      display: block;
    }

    .thread-card.unread {
      background: var(--bg-unread, rgba(234, 179, 8, 0.08));
    }

    .thread-card.unread .thread-card-header {
      background: var(--bg-unread, rgba(234, 179, 8, 0.08)) !important;
    }

    .thread-card.unread .thread-card-header:hover {
      background: var(--bg-unread-hover, rgba(234, 179, 8, 0.12)) !important;
    }

    .thread-card-sender.unread .thread-card-sender-name {
      font-weight: 700;
    }

    .reader-recipients-block {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .reader-recipients {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 13px;
    }

    .reader-recipients-label {
      color: var(--text-muted);
      min-width: 48px;
      white-space: nowrap;
      flex-shrink: 0;
    }

    .reader-recipients-list {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      align-items: center;
    }

    .undisclosed-recipients {
      color: var(--text-muted);
      font-style: italic;
    }

    .message-content {
      position: relative;
    }

    .card-loading {
      padding: 16px;
      display: flex;
      justify-content: center;
      align-items: center;
    }

    /* The card's own notices; a plugin's banners keep their own spacing. */
    alps-banner.notice {
      margin-bottom: 12px;
    }

    .reader-recipients.mobile-date {
      margin-top: 4px;
    }

    .mobile-date .date-value {
      color: var(--text-primary);
    }

    .gpg-downloads {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin: 8px 0 12px;
    }

    .reader-content-wrapper {
      position: relative;
    }

    .reader-iframe {
      width: 100%;
      border: none;
      display: block;
      transition: height 0.1s ease;
      background: transparent;
    }

    .reader-empty-body {
      padding: 32px;
      text-align: center;
      color: var(--text-muted);
      font-style: italic;
      border: 1px dashed var(--border-color);
      border-radius: var(--radius-lg, 8px);
    }

    .reader-load-error {
      padding: 32px;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 12px;
      color: var(--text-muted);
      text-align: center;
    }

    .reader-text-wrapper {
      border: none;
      border-radius: 0;
      padding-block: 4px 24px;
      padding-inline: 16px;
      background: transparent;
      overflow-x: auto;
    }

    /* Each paragraph of a plain-text body runs the way its first letter
       does, as in the reader. */
    .reader-preformatted {
      margin: 0;
      white-space: pre-wrap;
      unicode-bidi: plaintext;
      word-wrap: break-word;
      font-family: inherit;
      font-size: 14px;
      line-height: 1.6;
      color: var(--text-primary);
    }

    /* Links found in a plain-text body (utils/linkify.ts). A URL has no spaces
       to wrap at, so it may break anywhere rather than widen the pane. */
    .reader-preformatted a {
      color: var(--accent-color);
      overflow-wrap: anywhere;
    }

    .dropdown-item {
      display: flex;
      align-items: center;
      width: 100%;
      padding: 8px 16px;
      border: none;
      background: transparent;
      font-family: inherit;
      font-size: 14px;
      text-align: start;
      cursor: pointer;
      color: var(--text-primary);
      transition: background-color 0.15s ease;
      box-sizing: border-box;
      gap: 12px;
    }

    .dropdown-item:hover {
      background-color: var(--bg-secondary);
    }

    .dropdown-item .icon {
      width: 16px;
      height: 16px;
      flex-shrink: 0;
      color: var(--text-muted);
    }

    .dropdown-divider {
      height: 1px;
      background-color: var(--border-color);
      margin: 4px 0;
    }

    .mobile-only {
      display: none;
    }

    @media (max-width: 768px) {
      .thread-card.expanded .thread-card-date {
        display: none;
      }
      .mobile-only {
        display: flex;
      }
    }
  `];

  connectedCallback() {
    super.connectedCallback();
    this.updateComplete.then(() => {
      if (!this.isConnected) return;
      this.settingsStore?.addEventListener('change', this._handleSettingsChange);
    });
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.settingsStore?.removeEventListener('change', this._handleSettingsChange);
  }

  private onIframeLoad(e: Event) {
    const iframe = e.target as HTMLIFrameElement;
    const themeIframeContent = this.settingsStore?.getState()?.themeIframeContent ?? false;
    setupIframeSizing(iframe, themeIframeContent);
    interceptMailtoClicks(iframe, () => this.composeStore);
  }

  private onTextBodyClick(e: MouseEvent) {
    openMailtoFromClick(e, this.composeStore);
  }

  /**
   * Paints the card's frame again in the theme, as the reader does its own.
   * The frame is painted as it loads, and a conversation stays on screen
   * across a change of theme; the reader's own repaint finds only the frames
   * in its shadow root, not those in the cards'.
   */
  private _handleSettingsChange = () => {
    const themeIframeContent = this.settingsStore?.getState()?.themeIframeContent ?? false;
    this.shadowRoot?.querySelectorAll<HTMLIFrameElement>('iframe.reader-iframe').forEach((frame) => {
      applyThemeToIframe(frame, themeIframeContent);
    });
  };

  private handleCardHeaderClick() {
    this.dispatchEvent(new CustomEvent('toggle-expansion', {
      detail: { item: this.item },
      bubbles: true,
      composed: true
    }));
  }

  private _closePopup() {
    const popups = this.shadowRoot?.querySelectorAll('alps-popup');
    if (popups) {
      popups.forEach(p => (p as any).close());
    }
  }

  private handleStarClick(e: Event) {
    e.stopPropagation();
    this.dispatchEvent(new CustomEvent('toggle-star', {
      detail: { item: this.item },
      bubbles: true,
      composed: true
    }));
  }

  private handleActionForItem(action: string) {
    this._closePopup();
    this.dispatchEvent(new CustomEvent('action-for-item', {
      detail: { action, item: this.item },
      bubbles: true,
      composed: true
    }));
  }

  private handleDeleteItem() {
    this._closePopup();
    this.dispatchEvent(new CustomEvent('delete-item', {
      detail: { item: this.item },
      bubbles: true,
      composed: true
    }));
  }

  private handleRetryBody() {
    this.dispatchEvent(new CustomEvent('retry-body', {
      detail: { item: this.item },
      bubbles: true,
      composed: true
    }));
  }

  private handleLoadRemoteResources() {
    this.dispatchEvent(new CustomEvent('load-remote-resources', {
      detail: { item: this.item },
      bubbles: true,
      composed: true
    }));
  }

  private handleAlwaysLoadFrom() {
    this.dispatchEvent(new CustomEvent('always-load-from', {
      detail: { item: this.item },
      bubbles: true,
      composed: true
    }));
  }

  private handleEditDraftClick() {
    this.dispatchEvent(new CustomEvent('edit-draft-for-item', {
      detail: { item: this.item },
      bubbles: true,
      composed: true
    }));
  }

  private renderItemContent() {
    if (this.item.loading) {
      return html`
        <div class="card-loading">
          <alps-loader></alps-loader>
        </div>
      `;
    }

    const msg = this.item.message || {};
    const dateFormat = this.settingsStore?.getState()?.dateFormat || 'auto';
    const hourFormat = String(this.settingsStore?.getState()?.hourFormat || 'auto');
    const dateStr = msg.Envelope?.Date ? formatFullDate(msg.Envelope.Date, dateFormat, hourFormat) : '';
    const senderAddress = senderAddressOf(msg);

    return html`
      <div class="reader-meta">
        <div class="reader-recipients-block">
          <div class="reader-recipients">
            <span class="reader-recipients-label">${this.i18nStore?.t('messageReader.to')}</span>
            <div class="reader-recipients-list">
              ${msg.Envelope?.To && msg.Envelope.To.length > 0
                ? msg.Envelope.To.map((t: any) => t.Mailbox && t.Host ? html`<alps-recipient-pill name="${t.Name || ''}" address="${t.Mailbox}@${t.Host}"></alps-recipient-pill>` : '')
                : html`<span class="undisclosed-recipients">${msg.Flags?.includes(FLAG_DRAFT) ? (this.i18nStore?.t('messageReader.noRecipients')) : (this.i18nStore?.t('messageReader.undisclosed'))}</span>`
              }
            </div>
          </div>
          ${msg.Envelope?.Cc && msg.Envelope.Cc.length > 0 ? html`
            <div class="reader-recipients">
              <span class="reader-recipients-label">${this.i18nStore?.t('messageReader.cc')}</span>
              <div class="reader-recipients-list">
                ${msg.Envelope.Cc.map((t: any) => t.Mailbox && t.Host ? html`<alps-recipient-pill name="${t.Name || ''}" address="${t.Mailbox}@${t.Host}"></alps-recipient-pill>` : '')}
              </div>
            </div>
          ` : ''}
          ${msg.Envelope?.Bcc && msg.Envelope.Bcc.length > 0 ? html`
            <div class="reader-recipients">
              <span class="reader-recipients-label">${this.i18nStore?.t('messageReader.bcc')}</span>
              <div class="reader-recipients-list">
                ${msg.Envelope.Bcc.map((t: any) => t.Mailbox && t.Host ? html`<alps-recipient-pill name="${t.Name || ''}" address="${t.Mailbox}@${t.Host}"></alps-recipient-pill>` : '')}
              </div>
            </div>
          ` : ''}
          
          <div class="reader-recipients mobile-only mobile-date">
            <span class="reader-recipients-label">${this.i18nStore?.t('messageReader.date') || 'Date:'}</span>
            <div class="reader-recipients-list">
              <span class="date-value">${dateStr}</span>
            </div>
          </div>
        </div>
      </div>

      ${this.item.attachments && this.item.attachments.length > 0 ? html`
        <alps-attachment-list
          .attachments=${this.item.attachments}
          .mailbox=${this.item.mailbox}
          .messageUid=${msg.UID}
        ></alps-attachment-list>
      ` : ''}

      <div class="message-content">
        ${msg.HasBimiFailed ? html`
          <alps-banner class="notice" variant="warning">
            <span>${this.i18nStore?.t('messageReader.senderUnverifiedWarning')}</span>
          </alps-banner>
        ` : ''}
        ${this.item.activeBanners && this.item.activeBanners.length > 0 ? html`
          ${this.item.activeBanners.map((banner: any) => banner)}
        ` : ''}
        ${this.item.hasRemoteResources && !this.item.allowRemoteResources ? html`
          <alps-banner class="notice" variant="privacy">
            <span>${this.i18nStore?.t('messageReader.remoteContentWarning')}</span>
            <alps-button slot="action" variant="normal" @click=${this.handleLoadRemoteResources}>${this.i18nStore?.t('messageReader.loadRemoteContent')}</alps-button>
            ${this.offerAlwaysLoad ? html`
              <alps-button slot="action" variant="normal" ?busy=${this.addingSender} @click=${this.handleAlwaysLoadFrom}><span>${isolatedSentence(this.i18nStore, 'messageReader.alwaysLoadFrom', { sender: addressText(senderAddress ?? '') })}</span></alps-button>
            ` : ''}
          </alps-banner>
        ` : ''}
        ${msg.Flags?.includes(FLAG_DRAFT) ? html`
          <alps-banner class="notice">
            <span>${this.i18nStore?.t('messageReader.isDraft')}</span>
            <alps-button slot="action" variant="normal" @click=${this.handleEditDraftClick}>${this.i18nStore?.t('messageReader.editDraft')}</alps-button>
            <!-- The menu's Delete is the same gesture. This is where a draft is
                 looked at, and Edit Draft alone left no way to drop one in sight. -->
            <alps-button slot="action" variant="normal" @click=${() => this.handleDeleteItem()}>${this.i18nStore?.t('messageReader.discardDraft')}</alps-button>
          </alps-banner>
        ` : ''}
        
        <div class="reader-content-wrapper">
          ${this.item.loadFailed ? html`
            <div class="reader-load-error">
              <div>${this.i18nStore?.t('messageReader.loadError')}</div>
              <alps-button variant="normal" @click=${this.handleRetryBody}>
                ${this.i18nStore?.t('messageReader.loadErrorRetry')}
              </alps-button>
            </div>
          ` : this.item.mimeType?.toLowerCase() === 'text/html' ? html`
            <iframe 
              class="reader-iframe"
              sandbox="allow-popups allow-popups-to-escape-sandbox allow-same-origin"
              .srcdoc=${live(this.item.content)}
              @load=${this.onIframeLoad}
            ></iframe>
          ` : this.item.mimeType?.toLowerCase().startsWith('multipart/') || !this.item.content ? html`
            <div class="reader-empty-body">
              ${this.i18nStore?.t('messageReader.noReadableText')}
            </div>
          ` : html`
            <div class="reader-text-wrapper">
              <pre dir="auto" class="reader-preformatted" @click=${this.onTextBodyClick}>${renderLinkedText(this.item.content)}</pre>
            </div>
          `}
        </div>
      </div>
    `;
  }

  render() {
    const msg = this.item.message || {};
    const sender = msg.Envelope?.From?.[0] || {};
    const senderAddress = sender.Mailbox && sender.Host ? `${sender.Mailbox}@${sender.Host}` : '';
    const senderName = sender.Name || senderAddress || (this.i18nStore?.t('messageList.unknownSender'));
    // The address earns its own line only where the name does not already say it.
    // Without a name the heading IS the address, and repeating it reads as a bug.
    const hasDistinctName = Boolean(senderAddress && sender.Name?.trim() && sender.Name.trim() !== senderAddress);
    const senderTitle = hasDistinctName ? `${sender.Name} <${senderAddress}>` : (senderAddress || senderName);

    const dateFormat = this.settingsStore?.getState()?.dateFormat || 'auto';
    const hourFormat = String(this.settingsStore?.getState()?.hourFormat || 'auto');
    const dateStr = msg.Envelope?.Date ? formatFullDate(msg.Envelope.Date, dateFormat, hourFormat) : '';

    const bimiUrl = bimiAvatarUrlFor(msg, sender);

    const isStarred = msg.Flags?.includes(FLAG_FLAGGED);
    const isUnread = !msg.Flags?.includes(FLAG_SEEN);

    const fallbackSnippet = msg.Snippet || '';
    const clickToExpandText = window.innerWidth <= 768 ? '' : (this.i18nStore?.t('messageReader.clickToExpand') || 'Click to expand message content');
    const snippet = this.item.expanded ? '' : extractSnippet(this.item.content, this.item.mimeType, fallbackSnippet, clickToExpandText);

    return html`
      <div class="thread-card ${this.item.expanded ? 'expanded' : ''} ${isUnread ? 'unread' : ''}">
        <div class="thread-card-header" @click=${this.handleCardHeaderClick}>
          <div class="thread-card-summary">
            ${this.showSenderAvatars ? html`
              <div class="avatar-container">
                <alps-avatar .name=${senderName} .email=${senderAddress} .size=${28} .src=${bimiUrl}></alps-avatar>
              </div>
            ` : ''}
            <div class="thread-card-sender ${isUnread ? 'unread' : ''}" title=${senderTitle}>
              <div class="thread-card-sender-heading">
                <span class="thread-card-sender-name" dir="auto">${hasDistinctName || !senderAddress ? senderName : addressText(senderAddress)}</span>
                <alps-sender-auth-badge ?verified=${!!msg.HasBimiPotential} ?failed=${!!msg.HasBimiFailed}></alps-sender-auth-badge>
              </div>
              ${hasDistinctName ? html`<span class="thread-card-sender-address">${addressText(senderAddress)}</span>` : ''}
              <!-- On a line of its own, where the address's ellipsis cannot cut it off. -->
              ${addressWarning(senderAddress, this.i18nStore)}
            </div>
            ${!this.item.expanded ? html`<div class="thread-card-snippet" dir="auto">${snippet}</div>` : ''}
          </div>
          <div class="thread-card-meta">
            ${this.item.isSent ? html`<span class="thread-card-badge">${this.i18nStore?.t('folderList.sent') || 'Sent'}</span>` : ''}
            ${this.item.mailbox !== this.mailbox && !this.item.isSent ? html`<span class="thread-card-badge">${this.item.mailbox}</span>` : ''}
            <div class="thread-card-date"><bdi>${dateStr}</bdi></div>
            
            <alps-icon-btn
              title=${this.i18nStore?.t('messageReader.star') || 'Star'}
              ?active=${isStarred}
              @click=${this.handleStarClick}
              icon=${isStarred ? 'starFourFill' : 'starFour'}
            ></alps-icon-btn>
            
            ${this.item.expanded ? html`
              <alps-icon-btn
                title=${this.i18nStore?.t('messageReader.reply') || 'Reply'}
                @click=${(e: Event) => { e.stopPropagation(); this.handleActionForItem('reply'); }}
                icon="arrowBendUpLeft"
              ></alps-icon-btn>
              
              <alps-popup align="end" class="card-more-menu" @click=${(e: Event) => e.stopPropagation()}>
                <alps-icon-btn
                  slot="trigger"
                  title=${this.i18nStore?.t('messageReader.moreOptions')}
                  icon="dotsThreeVertical"
                ></alps-icon-btn>
                <button class="dropdown-item" @click=${() => this.handleActionForItem('reply')}>
                  ${renderIcon('arrowBendUpLeft')} <span class="item-text">${this.i18nStore?.t('messageReader.reply')}</span>
                </button>
                <button class="dropdown-item" @click=${() => this.handleActionForItem('replyAll')}>
                  ${renderIcon('arrowBendDoubleUpLeft')} <span class="item-text">${this.i18nStore?.t('messageReader.replyAll')}</span>
                </button>
                <button class="dropdown-item" @click=${() => this.handleActionForItem('forward')}>
                  ${renderIcon('arrowBendUpRight')} <span class="item-text">${this.i18nStore?.t('messageReader.forward')}</span>
                </button>
                <!-- A draft has Edit Draft, which goes on with the draft itself. -->
                ${!msg.Flags?.includes(FLAG_DRAFT) ? html`
                <button class="dropdown-item" @click=${() => this.handleActionForItem('editAsNew')}>
                  ${renderIcon('pen')} <span class="item-text">${this.i18nStore?.t('messageReader.editAsNew')}</span>
                </button>
                ` : ''}
                <div class="dropdown-divider"></div>
                <!-- Everything below is about THIS message. Over a conversation
                     the toolbar acts on all of it, so these live here. -->
                ${this.canToggleRead ? html`
                <button class="dropdown-item" @click=${() => this.handleActionForItem(isUnread ? 'markRead' : 'markUnread')}>
                  ${renderIcon(isUnread ? 'envelopeOpen' : 'envelopeUnread')} <span class="item-text">${this.i18nStore?.t(isUnread ? 'messageReader.markRead' : 'messageReader.markUnread')}</span>
                </button>
                ` : ''}
                <button class="dropdown-item" @click=${() => this.handleActionForItem('print')}>
                  ${renderIcon('printer')} <span class="item-text">${this.i18nStore?.t('messageReader.print')}</span>
                </button>
                <button class="dropdown-item" @click=${() => this.handleActionForItem('downloadMessage')}>
                  ${renderIcon('downloadSimple')} <span class="item-text">${this.i18nStore?.t('messageReader.downloadMessage')}</span>
                </button>
                <button class="dropdown-item" @click=${() => this.handleActionForItem('showOriginal')}>
                  ${renderIcon('codeBlock')} <span class="item-text">${this.i18nStore?.t('messageReader.showOriginal')}</span>
                </button>
                <div class="dropdown-divider"></div>
                <!-- Named for what it does to a draft, as the toolbar's is. -->
                <button class="dropdown-item" @click=${() => this.handleDeleteItem()}>
                  ${renderIcon('trash')} <span class="item-text">${this.i18nStore?.t(msg.Flags?.includes(FLAG_DRAFT) ? 'messageReader.discardDraft' : 'messageReader.delete')}</span>
                </button>
              </alps-popup>
            ` : ''}
            
            <alps-icon-btn
              icon=${this.item.expanded ? 'caretUp' : 'caretDown'}
              title=${this.item.expanded ? this.i18nStore?.t('general.collapse') : this.i18nStore?.t('general.expand')}
            ></alps-icon-btn>
          </div>
        </div>
        
        ${this.item.expanded ? html`
          <div class="thread-card-body">
            ${this.renderItemContent()}
          </div>
        ` : ''}
      </div>
    `;
  }
}
