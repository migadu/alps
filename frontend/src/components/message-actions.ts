import { css, html, nothing } from 'lit';
import type { I18nStore } from '../store/i18n-store';
import { getTagColor, getTagName } from '../utils/flags';
import { mailboxRoleByName, sentMailboxName } from '../utils/folders';
import { renderIcon } from '../utils/ui';
import type { AlpsPopup } from './alps-popup';
import './alps-popup';
import './alps-folder-selector-popup';
import './alps-icon-btn';
import './alps-color-dot';

/** The labels the tag menu always lists. */
export const PREDEFINED_LABELS = ['$label1', '$label2', '$label3', '$label4', '$label5'];

/**
 * Which actions make sense in a folder.
 *
 * By IMAP special-use attribute, with a name fallback, so Gmail's
 * "[Gmail]/Trash" and "[Gmail]/Spam" offer what Trash and Junk do. See issue #4.
 * Sent keeps its own richer name matching (see sentMailboxName).
 */
export function folderActions(mailbox: string, mailboxes: any[]) {
  const role = mailboxRoleByName(mailbox || '', mailboxes);
  const isTrash = role === 'trash';
  const isDrafts = role === 'drafts';
  const isSent = (mailbox || '').toLowerCase() === sentMailboxName(mailboxes).toLowerCase();
  return {
    isDrafts,
    archive: role !== 'archive' && !isTrash && !isDrafts,
    reportSpam: role !== 'junk' && !isTrash && !isDrafts && !isSent,
    notSpam: role === 'junk',
    readToggle: !isTrash && !isSent,
  };
}

/** What the actions are drawn for, and where they are sent. */
export interface MessageActionsView {
  i18nStore?: I18nStore;
  mailbox: string;
  mailboxes: any[];
  deleteTitle?: string;
  /** Which way the read toggle points: true for "Mark as read". */
  marksRead: boolean;
  /** Whether the star is lit; undefined where no star is offered. */
  starred?: boolean;
  hasTag: (tag: string) => boolean;
  /** Keywords beyond the predefined labels, each listed to be taken off. */
  otherTags?: string[];
  onAction: (action: string, folder?: string) => void;
  onTag: (tag: string) => void;
  onRemoveAllTags: () => void;
}

/** For a toolbar that draws the actions, beside `popupStyles`. */
export const messageActionsStyles = css`
  .tags-popup .dropdown-item.active svg {
    margin-inline-start: auto;
    color: var(--text-secondary, #9ca3af);
  }

  /* A tag's colour, as its pill in the list wears it. */
  .tag-dot {
    --color-dot-size: 12px;
    margin-inline-end: 12px;
    opacity: 0.9;
  }

  .toolbar-separator {
    width: 1px;
    height: 20px;
    background: var(--border-color);
    margin: 0 8px;
  }
`;

/**
 * The buttons that act on messages: the open one, the open conversation or the
 * checked rows. The reading pane's toolbar draws them, and so does the one above
 * a full-width list, which has no reading pane beside it.
 */
export function renderMessageActions(view: MessageActionsView) {
  const { i18nStore, starred } = view;
  const offers = folderActions(view.mailbox, view.mailboxes);
  const readTitle = i18nStore?.t(view.marksRead ? 'messageReader.markRead' : 'messageReader.markUnread');
  const pick = (e: Event, act: () => void) => {
    (e.currentTarget as HTMLElement).closest<AlpsPopup>('alps-popup')?.close();
    act();
  };

  return html`
    ${offers.archive ? html`
    <alps-icon-btn title=${i18nStore?.t('messageReader.archive')} @click=${() => view.onAction('archive')} icon="archiveBox"></alps-icon-btn>
    ` : ''}
    ${offers.reportSpam ? html`
    <alps-icon-btn class="desktop-only" title=${i18nStore?.t('messageReader.reportSpam')} @click=${() => view.onAction('reportSpam')} icon="warningDiamond"></alps-icon-btn>
    ` : ''}
    ${offers.notSpam ? html`
    <alps-icon-btn class="desktop-only" title=${i18nStore?.t('messageReader.notSpam')} @click=${() => view.onAction('notSpam')} icon="notSpam"></alps-icon-btn>
    ` : ''}
    <alps-icon-btn title=${view.deleteTitle ?? nothing} @click=${() => view.onAction('delete')} icon="trash"></alps-icon-btn>
    <alps-folder-selector-popup
      class="desktop-only"
      .mailboxes=${view.mailboxes}
      .currentMailbox=${view.mailbox}
      @folder-selected=${(e: CustomEvent) => view.onAction(e.detail.isMove ? 'moveTo' : 'copyTo', e.detail.folderName)}
    >
      <alps-icon-btn slot="trigger" title=${i18nStore?.t('messageReader.moveTo')} icon="folderOpen"></alps-icon-btn>
    </alps-folder-selector-popup>

    <div class="toolbar-separator"></div>

    ${offers.readToggle ? html`
    <alps-icon-btn title=${readTitle} @click=${() => view.onAction('markUnread')} icon=${view.marksRead ? 'envelopeOpen' : 'envelopeUnread'}></alps-icon-btn>
    ` : ''}
    ${starred !== undefined ? html`
    <alps-icon-btn class="desktop-only" ?active=${starred} title=${i18nStore?.t('messageReader.star')} @click=${() => view.onAction('star')} icon=${starred ? 'starFourFill' : 'starFour'}></alps-icon-btn>
    ` : ''}

    <alps-popup align="start" class="tags-popup">
      <alps-icon-btn slot="trigger" class="desktop-only" title=${i18nStore?.t('messageReader.tags')} icon="tag"></alps-icon-btn>
      ${PREDEFINED_LABELS.map(tag => html`
        <button class="dropdown-item ${view.hasTag(tag) ? 'active' : ''}" @click=${(e: Event) => pick(e, () => view.onTag(tag))}>
          <alps-color-dot class="tag-dot" color=${getTagColor(tag)}></alps-color-dot>
          <span class="item-text">${getTagName(tag, i18nStore)}</span>
        </button>
      `)}
      ${view.otherTags?.length ? html`
        <div class="dropdown-divider"></div>
        ${view.otherTags.map(tag => html`
          <button class="dropdown-item active" title=${i18nStore?.t('messageReader.removeTag')} @click=${(e: Event) => pick(e, () => view.onTag(tag))}>
            <alps-color-dot class="tag-dot" color=${getTagColor(tag)}></alps-color-dot>
            <span class="item-text">${getTagName(tag, i18nStore)}</span>
            ${renderIcon('x')}
          </button>
        `)}
      ` : ''}
      <div class="dropdown-divider"></div>
      <button class="dropdown-item text-danger" @click=${(e: Event) => pick(e, view.onRemoveAllTags)}>
        <span class="item-text">${i18nStore?.t('messageReader.removeAllTags')}</span>
      </button>
    </alps-popup>
  `;
}
