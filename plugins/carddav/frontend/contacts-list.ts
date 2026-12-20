import { html, css, LitElement, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { consume } from '@lit/context';
import { i18nContext, I18nStore } from '../../../frontend/src/store/i18n-store';
import { settingsContext, SettingsStore } from '../../../frontend/src/store/settings-store';
import { renderIcon, formatDateList } from '../../../frontend/src/utils/ui';
import { MessageList } from '../../../frontend/src/components/message-list';
import '../../../frontend/src/components/alps-loader';
import '../../../frontend/src/components/alps-avatar';
import '../../../frontend/src/components/alps-toolbar';
import '../../../frontend/src/components/alps-icon-btn';
import '../../../frontend/src/components/alps-banner';
import '../../../frontend/src/components/alps-button';
import { motionStyles } from '../../../frontend/src/utils/motion';
import { CATEGORY_FAVORITES } from './constants';
import { checkboxStyles } from '../../../frontend/src/utils/checkbox-styles';

@customElement('alps-contacts-list')
export class AlpsContactsList extends LitElement {
  @consume({ context: i18nContext })
  i18nStore!: I18nStore;

  @consume({ context: settingsContext })
  settingsStore!: SettingsStore;

  @property({ type: Array }) contacts: any[] = [];
  @property({ type: String }) selectedCategory = '';
  @property({ type: String }) filterQuery = '';
  @property({ type: String }) sortOrder: 'asc' | 'desc' = 'asc';
  @property({ type: Boolean }) showOnlyStarred = false;
  @property({ type: Boolean }) isMobile = false;
  @property({ type: String }) densityMode: 'loose' | 'normal' | 'compact' | 'ultra-compact' = 'compact';
  @property({ type: Object }) selectedContacts = new Set<string>();
  @property({ type: Object }) selectedContact: any = null;
  @property({ type: Boolean }) isSpinning = false;
  @property({ type: Boolean }) loading = false;
  @property({ type: Boolean }) listScrolled = false;

  @state() private focusedIndex = -1;

  private getFilteredContacts() {
    let filteredContacts = this.contacts.filter(c => {
      if (this.selectedCategory) {
        if (!c.categories || !c.categories.includes(this.selectedCategory)) return false;
      }
      if (this.showOnlyStarred) {
        if (!c.categories || !c.categories.includes('Favorites')) return false;
      }
      if (this.filterQuery) {
        const query = this.filterQuery.toLowerCase();
        const matchesEmail = (c.email || '').toLowerCase().includes(query) ||
          (c.emails && c.emails.some((e: any) => (e.value || '').toLowerCase().includes(query)));
        const matchesPhone = (c.phone || '').toLowerCase().includes(query) ||
          (c.phones && c.phones.some((p: any) => (p.value || '').toLowerCase().includes(query)));
        if (!(c.name || '').toLowerCase().includes(query) &&
          !matchesEmail &&
          !matchesPhone &&
          !(c.nickname || '').toLowerCase().includes(query) &&
          !(c.organization || '').toLowerCase().includes(query)) {
          return false;
        }
      }
      return true;
    });

    filteredContacts.sort((a, b) => {
      const nameA = (a.name || a.email || '').toLowerCase();
      const nameB = (b.name || b.email || '').toLowerCase();
      if (nameA < nameB) return this.sortOrder === 'asc' ? -1 : 1;
      if (nameA > nameB) return this.sortOrder === 'asc' ? 1 : -1;
      return 0;
    });

    return filteredContacts;
  }

  willUpdate(changedProperties: Map<string, any>) {
    super.willUpdate(changedProperties);
    if (changedProperties.has('selectedContact') || changedProperties.has('contacts') || changedProperties.has('selectedCategory') || changedProperties.has('filterQuery') || changedProperties.has('sortOrder') || changedProperties.has('showOnlyStarred')) {
      const filtered = this.getFilteredContacts();
      if (this.selectedContact && filtered.length > 0) {
        const idx = filtered.findIndex(c => c.path === this.selectedContact.path);
        if (idx !== -1) {
          this.focusedIndex = idx;
        } else {
          this.focusedIndex = -1;
        }
      } else {
        this.focusedIndex = -1;
      }
    }
  }

  updated(changedProperties: Map<string, any>) {
    super.updated(changedProperties);
    if (changedProperties.has('densityMode')) {
      this.classList.remove('density-loose', 'density-normal', 'density-compact', 'density-ultra-compact');
      this.classList.add(`density-${this.densityMode}`);
    }
  }

  static styles = [
    motionStyles,
    checkboxStyles,
    MessageList.styles,
    css`
    :host {
      display: flex;
      flex-direction: column;
      flex: 1;
      overflow: hidden;
      height: 100%;
    }
    .list-header {
      padding: 0 12px;
      gap: 12px;
      background: var(--pane-bg, var(--bg-primary, #fff));
      z-index: 10;
      min-height: 48px;
    }
    .header-divider {
      width: 1px;
      height: 20px;
      background: var(--border-color);
      margin: 0 4px;
    }
    .empty-state {
      display: flex;
      align-items: center;
      justify-content: center;
      height: 100%;
      color: var(--text-muted, #9ca3af);
    }
    .contact-item {
      padding: 12px;
      border-bottom: 1px solid var(--border-color);
      cursor: pointer;
      display: flex;
      align-items: center;
      gap: 16px;
      transition: background 0.15s, padding 0.2s, gap 0.2s;
    }
    :host(.density-loose) .contact-item {
      padding-block: 16px;
      padding-inline: 0 12px;
      gap: 16px;
    }
    :host(.density-compact) .contact-item {
      padding-block: 8px;
      padding-inline: 0 12px;
      gap: 12px;
    }
    :host(.density-ultra-compact) .contact-item {
      padding-block: 4px;
      padding-inline: 0 12px;
      gap: 12px;
    }
    @media (max-width: 768px) {
      :host(.density-ultra-compact) .contact-item,
      :host(.density-compact) .contact-item {
        padding: 12px;
      }
      :host(.density-loose) .contact-item {
        padding: 16px 12px;
      }
    }
    .contact-item:hover {
      background: var(--hover-color);
    }
    .contact-item.active {
      background: var(--bg-selected);
    }
    .contact-item.starred .contact-sender,
    .contact-item.starred .contact-subject {
      color: var(--accent-color);
      font-weight: 600;
    }
    .list-content:focus {
      outline: none;
    }
    /* The old rows dim while a new search is answered, and come back. */
    .list-content {
      transition: opacity 0.2s ease-in-out;
    }
    .star-btn {
      flex: none;
      background: none;
      border: 0;
      padding: 4px;
      margin: -4px;
      min-inline-size: 24px;
      min-block-size: 24px;
      border-radius: var(--btn-radius, 4px);
    }
    .star-btn:focus-visible {
      opacity: 1;
      outline: 2px solid var(--accent-color);
      outline-offset: 2px;
    }
    .star-btn:disabled {
      opacity: 0.5;
      pointer-events: none;
      cursor: default;
      transform: none;
    }
    @media (hover: none) {
      .star-btn {
        opacity: 0.7;
      }
    }
    .list-content:focus-within .contact-item.focused {
      outline: 2px solid var(--accent-color);
      outline-offset: -2px;
      z-index: 10;
      position: relative;
    }
    .contact-item.active .avatar-wrapper {
      border-color: var(--bg-selected);
      background: var(--bg-selected);
    }
    .contact-item:hover .avatar-wrapper {
      border-color: var(--hover-color);
      background: var(--hover-color);
    }
    .contact-checkbox {
      cursor: pointer;
      opacity: 0.4;
      transition: opacity 0.2s;
    }
    .contact-item:hover .contact-checkbox,
    .contact-checkbox:checked {
      opacity: 1;
    }
    .contact-details {
      flex: 1;
      min-width: 0;
    }
    .contact-header-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 4px;
    }
    :host(.density-compact) .contact-header-row {
      margin-bottom: 2px;
    }
    .contact-sender {
      font-weight: 450;
      color: var(--text-sender-read, #202020);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      min-width: 0;
    }
    .contact-date {
      font-size: 12px;
      color: var(--text-muted);
      white-space: nowrap;
      margin-inline-start: 8px;
      text-align: end;
      flex-shrink: 0;
    }
    .contact-item.active .contact-date {
      color: var(--text-muted);
    }
    .contact-subject-row {
      display: flex;
      align-items: center;
      margin-bottom: 4px;
      overflow: hidden;
    }
    .contact-subject {
      font-size: 14px;
      margin-bottom: 0;
      flex: 1;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    :host(.density-compact) .contact-subject {
      font-size: 13px;
      margin-bottom: 2px;
    }
    :host(.density-ultra-compact) .contact-subject {
      font-size: 13px;
      flex: 1;
      margin: 0;
    }
  `];

  private formatRevision(rev: string): string {
    if (!rev) return '';
    let d = rev;
    if (d.length === 16 && d.indexOf('-') === -1) {
      d = `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}T${d.slice(9, 11)}:${d.slice(11, 13)}:${d.slice(13, 16)}`;
    }
    const dateFormat = this.settingsStore?.getState()?.dateFormat || 'auto';
    const hourFormat = String(this.settingsStore?.getState()?.hourFormat || 'auto');
    return formatDateList(new Date(d), dateFormat, hourFormat);
  }

  private handleKeyDown(e: KeyboardEvent) {
    if ((e.target as HTMLElement | null)?.closest?.('button')) return;
    const filtered = this.getFilteredContacts();
    if (filtered.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      this.focusedIndex = Math.min(filtered.length - 1, this.focusedIndex + 1);
      this.scrollToFocused();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      this.focusedIndex = Math.max(0, this.focusedIndex - 1);
      this.scrollToFocused();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (this.focusedIndex >= 0 && this.focusedIndex < filtered.length) {
        this.dispatchEvent(new CustomEvent('select-contact', { detail: { contact: filtered[this.focusedIndex] } }));
      }
    } else if (e.key === ' ') {
      e.preventDefault();
      if (this.focusedIndex >= 0 && this.focusedIndex < filtered.length) {
        const c = filtered[this.focusedIndex];
        if (!c.isTemporary) {
          this.dispatchEvent(new CustomEvent('toggle-selection', { detail: { path: c.path, event: e } }));
        }
        this.focusedIndex = Math.min(filtered.length - 1, this.focusedIndex + 1);
        this.scrollToFocused();
      }
    }
  }

  private scrollToFocused() {
    this.updateComplete.then(() => {
      const el = this.renderRoot.querySelector('.contact-item.focused') as HTMLElement;
      if (el) {
        el.scrollIntoView({ block: 'nearest' });
      }
    });
  }

  private handleListScroll(e: Event) {
    const target = e.target as HTMLElement;
    const isScrolled = target.scrollTop > 0;
    if (this.listScrolled !== isScrolled) {
      this.listScrolled = isScrolled;
      this.dispatchEvent(new CustomEvent('list-scrolled', { detail: { scrolled: isScrolled } }));
    }
  }

  private renderStar(contact: any) {
    const starred = !!contact.categories?.includes(CATEGORY_FAVORITES);
    return html`
      <button type="button"
        class="star-btn ${starred ? 'starred' : ''}"
        title=${this.i18nStore?.t('contacts.toggleStar')}
        aria-label=${this.i18nStore?.t('contacts.toggleStar') || nothing}
        aria-pressed=${String(starred)}
        ?disabled=${contact.isTemporary}
        @click=${(e: Event) => {
          e.stopPropagation();
          this.dispatchEvent(new CustomEvent('toggle-star', { detail: { contact } }));
        }}>
        ${renderIcon(starred ? 'starFourFill' : 'starFour')}
      </button>
    `;
  }

  render() {
    const filteredContacts = this.getFilteredContacts();
    // Select All is about the rows on screen: the category, the starred filter
    // and the search all narrow it. It compared the selection with every
    // contact loaded, so in a category it never showed ticked and could not
    // clear, and the page ticked rows the starred filter hid, which a Delete
    // then removed unseen. The rows go with the event, so the page ticks
    // exactly these. A new card not yet saved has no box to tick.
    const selectable = filteredContacts.filter(c => c.path && !c.isTemporary);
    const allSelected = selectable.length > 0 && selectable.every(c => this.selectedContacts.has(c.path));
    return html`
      ${!this.isMobile ? html`
        <alps-toolbar class="list-header" ?scrolled=${this.listScrolled}>
          <input type="checkbox" class="select-all-checkbox" title=${this.i18nStore?.t('messageList.selectAll')}
            .checked=${allSelected}
            @change=${(e: Event) => this.dispatchEvent(new CustomEvent('select-all', {
              detail: { checked: (e.target as HTMLInputElement).checked, paths: selectable.map(c => c.path) },
            }))}>
          <alps-icon-btn 
            title="${this.i18nStore?.t('contacts.refreshContacts')}"
            @click=${() => this.dispatchEvent(new CustomEvent('refresh'))}
            @animationiteration=${() => this.dispatchEvent(new CustomEvent('spin-iteration'))}
            ?spinning=${this.isSpinning}
            icon="arrowsClockwise"
          ></alps-icon-btn>
          <div class="header-divider"></div>
          <alps-icon-btn 
            title=${this.sortOrder === 'asc' ? this.i18nStore?.t('contacts.sortZa') : this.i18nStore?.t('contacts.sortAz')}
            @click=${() => this.dispatchEvent(new CustomEvent('sort-toggle'))} 
            icon=${this.sortOrder === 'asc' ? 'sortAscending' : 'sortDescending'}
          ></alps-icon-btn>
          <alps-icon-btn 
            @click=${() => this.dispatchEvent(new CustomEvent('filter-star-toggle'))} 
            title="${this.i18nStore?.t('contacts.filterStarred')}"
            icon=${this.showOnlyStarred ? 'starFourFill' : 'starFour'}
            ?active=${this.showOnlyStarred}
          ></alps-icon-btn>
        </alps-toolbar>
      ` : ''}
      
      <div class="list-content ${this.loading && this.contacts.length > 0 ? 'loading-overlay' : ''}" tabindex="0" @keydown=${this.handleKeyDown} @scroll=${this.handleListScroll}>
        ${this.loading && this.contacts.length === 0
        ? html`<alps-loader full-height .text=${this.i18nStore?.t('messageList.loading')}></alps-loader>`
        : html`
              ${this.filterQuery ? html`
                <alps-banner>
                  <span>${this.i18nStore?.t('messageList.searchResultsFor')} <strong>${this.filterQuery}</strong></span>
                  <alps-button slot="action" variant="normal" @click=${() => this.dispatchEvent(new CustomEvent('clear-search'))}>
                    ${this.i18nStore?.t('messageList.clearSearch')}
                  </alps-button>
                </alps-banner>
              ` : ''}
              
              ${filteredContacts.length === 0
              ? html`<div class="empty-state">${this.i18nStore?.t('contacts.noContacts')}</div>`
              : filteredContacts.map((c, index) => html`
                  <div class="contact-item ${this.selectedContact?.path === c.path || (c.isTemporary && this.selectedContact?.isTemporary) ? 'active' : ''} ${this.selectedContacts.has(c.path) ? 'selected' : ''} ${this.focusedIndex === index ? 'focused' : ''}" @click=${() => this.dispatchEvent(new CustomEvent('select-contact', { detail: { contact: c } }))}>
                    ${!this.isMobile ? html`
                      <div class="checkbox-col" @click=${(e: Event) => {
                    if (c.isTemporary) { e.stopPropagation(); return; }
                    this.dispatchEvent(new CustomEvent('toggle-selection', { detail: { path: c.path, event: e } }));
                  }}>
                        <input type="checkbox" class="contact-checkbox" 
                          ?disabled=${c.isTemporary}
                          .checked=${this.selectedContacts.has(c.path)}
                          @click=${(e: Event) => e.stopPropagation()}
                          @change=${(e: Event) => this.dispatchEvent(new CustomEvent('toggle-selection', { detail: { path: c.path, event: e } }))}>
                      </div>
                    ` : ''}
                    ${this.renderStar(c)}
                    <div class="avatar-stack">
                      <div class="avatar-wrapper">
                        <alps-avatar .name=${c.name || c.email || 'Unknown'} .email=${c.email} .src=${c.avatar || ''} .size=${this.densityMode === 'loose' ? 48 : this.densityMode === 'compact' ? 24 : 40}></alps-avatar>
                      </div>
                    </div>
                    <div class="contact-details">
                      <div class="contact-header-row">
                        <div class="contact-sender"><bdi>${c.name || c.email || this.i18nStore?.t('contacts.unnamedContact')}</bdi></div>
                        ${c.revision ? html`<div class="contact-date">${this.formatRevision(c.revision)}</div>` : ''}
                      </div>
                      <div class="contact-subject-row">
                        <div class="contact-subject">
                          ${this.densityMode !== 'ultra-compact' ? (c.email || '') : ''}
                        </div>
                      </div>
                    </div>
                  </div>
                `)}
            `
      }
      </div>
    `;
  }
}
