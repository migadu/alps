import { LitElement, html, css, render } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { consume } from '@lit/context';
import { i18nContext, I18nStore } from '../store/i18n-store';
import { settingsContext, SettingsStore, clearSessionSettings } from '../store/settings-store';
import { linkedAccountsContext, LinkedAccountsStore } from '../store/linked-accounts-store';
import './alps-avatar';
import { popupStyles, type AlpsPopup } from './alps-popup';
import './alps-popup';
import './alps-icon-btn';
import './alps-storage-usage';
import './alps-loader';
import type { AlpsStorageUsage, StorageChange } from './alps-storage-usage';
import { renderIcon } from '../utils/ui';
import { MessageCache } from '../utils/message-cache';
import { registry } from '../plugin-registry';
import { matchesTabRoute } from '../utils/routes';
import { motionStyles } from '../utils/motion';

@customElement('user-profile-menu')
export class UserProfileMenu extends LitElement {
  @property({ type: String }) username = '';
  @property({ type: Boolean }) isMobile = false;
  @property({ type: String }) currentTab = 'messages';

  static styles = [
    motionStyles,
    popupStyles,
    css`
    :host {
      display: block;
      position: relative;
    }

    .user-profile {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 4px 0;
    }

    .user-info {
      display: flex;
      align-items: center;
      gap: 8px;
      color: var(--text-primary, #111827);
      user-select: none;
    }

    .user-text-container {
      display: flex;
      flex-direction: column;
      max-width: 180px;
    }

    .user-name-text {
      font-size: 14px;
      font-weight: 500;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      line-height: 1.2;
    }

    .user-address-text {
      font-size: 12px;
      font-weight: 400;
      color: var(--text-secondary, #6b7280);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      line-height: 1.2;
      margin-top: 2px;
    }

    .item-text {
      flex: 1;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    /* Two logins can differ only at the end. Keep the whole username readable. */
    alps-popup { --popup-max-width: min(320px, 100vw - 20px); }
    .dropdown-header {
      text-align: start;
      color: var(--text-secondary, #4b5563);
      padding-block: 8px 4px;
    }
    .account-list {
      max-block-size: 30dvh;
      overflow-y: auto;
      overscroll-behavior: contain;
      scroll-padding-block: 4px;
    }
    .account-item:focus-visible {
      outline-offset: -2px;
    }
    .account-item .item-text {
      display: flex;
      flex-direction: column;
      font-weight: 500;
      white-space: normal;
      overflow-wrap: anywhere;
    }
    .account-item .user-address-text {
      white-space: normal;
    }

    .menu-icon { display: inline-flex; flex-shrink: 0; }
    .shortcut-hint {
      margin-inline-start: auto;
      flex-shrink: 0;
      padding: 1px 5px;
      border: 1px solid var(--border-color, #e5e7eb);
      border-radius: var(--radius-sm, 4px);
      color: var(--text-muted, #6b7280);
      font: inherit;
      font-size: 12px;
    }

    /* A mailbox close to its storage limit, shown while the menu is closed:
       the figures are inside it. The two states differ in size and in the
       mark, not in colour alone. */
    .avatar-wrap {
      position: relative;
      display: inline-flex;
    }

    .storage-badge {
      position: absolute;
      inset-block-start: -2px;
      inset-inline-end: -2px;
      box-sizing: border-box;
      width: 10px;
      height: 10px;
      border-radius: var(--round-radius, 50%);
      box-shadow: 0 0 0 2px var(--bg-primary, #ffffff);
      background: var(--warning, #f59e0b);
    }

    .storage-badge.critical {
      inset-block-start: -4px;
      inset-inline-end: -4px;
      width: 14px;
      height: 14px;
      display: flex;
      align-items: center;
      justify-content: center;
      background: #b91c1c;
      color: #ffffff;
      border: 1px solid #ffffff;
      font-size: 10px;
      font-weight: 700;
      line-height: 1;
    }

    /* Drawn by its background, which forced colors repaint as the page. */
    @media (forced-colors: active) {
      .storage-badge,
      .storage-badge.critical {
        forced-color-adjust: none;
        background: CanvasText;
        color: Canvas;
        border-color: Canvas;
        box-shadow: 0 0 0 2px Canvas;
      }
    }

    @media (max-width: 768px) {
      .user-text-container {
        display: none;
      }
      
      .user-info {
        gap: 0;
      }
    }
  `];



  @consume({ context: i18nContext })
  i18nStore!: I18nStore;

  @consume({ context: settingsContext })
  settingsStore!: SettingsStore;

  @consume({ context: linkedAccountsContext })
  linkedAccountsStore!: LinkedAccountsStore;

  /** The storage section's urgency, carried by the avatar and the button while the menu is closed. */
  @state() private storage: StorageChange = { severity: '', percent: 0, shown: false };

  private _handleStoreChange = () => {
    this.requestUpdate();
  };

  private _handleStorageChange = (e: CustomEvent<StorageChange>) => {
    this.storage = e.detail;
  };

  /** Opening the menu is when its figures are looked at, and must be current. */
  private _handleMenuOpen = () => {
    void this.shadowRoot?.querySelector<AlpsStorageUsage>('alps-storage-usage')?.refresh(true);
  };

  /** What the storage section's urgency says, in words, or '' when it says nothing. */
  private _storageNotice(): string {
    const { severity, percent } = this.storage;
    if (severity === 'critical') return this.i18nStore?.t('storage.critical', { percent }) ?? '';
    if (severity === 'warn') return this.i18nStore?.t('storage.warning', { percent }) ?? '';
    return '';
  }

  connectedCallback() {
    super.connectedCallback();
    this.updateComplete.then(() => {
      if (!this.isConnected) return;
      this.i18nStore?.addEventListener('change', this._handleStoreChange);
      this.settingsStore?.addEventListener('change', this._handleStoreChange);
      this.linkedAccountsStore?.addEventListener('change', this._handleStoreChange);
      window.addEventListener('plugins-updated', this._handleStoreChange as EventListener);
      if (this.linkedAccountsStore && !this.linkedAccountsStore.isInitialized()) {
        this.linkedAccountsStore.fetchAccounts();
      }
    });
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.i18nStore?.removeEventListener('change', this._handleStoreChange);
    this.settingsStore?.removeEventListener('change', this._handleStoreChange);
    this.linkedAccountsStore?.removeEventListener('change', this._handleStoreChange);
    window.removeEventListener('plugins-updated', this._handleStoreChange as EventListener);
  }

  private _closePopup() {
    const popup = this.shadowRoot?.querySelector('alps-popup') as any;
    if (popup) popup.close();
  }

  private async _openWindow(eventName: 'open-settings' | 'open-shortcuts') {
    const popup = this.shadowRoot?.querySelector<AlpsPopup>('alps-popup');
    this._closePopup();
    // The window records where to return focus. The popup closes on its next
    // update and blurs the trigger then; wait for that before giving the
    // window the persistent profile button as its return target, rather than
    // the now-hidden menu item (or the body).
    await popup?.updateComplete;
    if (!this.isConnected) return;
    this.shadowRoot?.querySelector('alps-icon-btn[slot="trigger"]')
      ?.shadowRoot?.querySelector<HTMLButtonElement>('button')?.focus();
    this.dispatchEvent(new CustomEvent(eventName, { bubbles: true, composed: true }));
  }

  private _handleSettings() {
    return this._openWindow('open-settings');
  }

  private _handleShortcuts() {
    return this._openWindow('open-shortcuts');
  }

  private _handleSignOut() {
    this._closePopup();
    this.dispatchEvent(new CustomEvent('sign-out', { bubbles: true, composed: true }));
  }

  private _handleTabChange(tab: string) {
    this._closePopup();
    if (tab === 'messages') {
      if (!window.location.hash.startsWith('#/mailbox/')) {
        window.location.hash = '#/';
      }
    } else if (!matchesTabRoute(window.location.hash, tab)) {
      // A plugin's entry on its own page stays put, as Messages does on an
      // open folder: its bare `#/<tab>` would be a second history entry for
      // the page already on screen.
      window.location.hash = '#/' + tab;
    }
    this.dispatchEvent(new CustomEvent('change-tab', { detail: { tab }, bubbles: true, composed: true }));
  }

  private async _handleSwitchAccount(username: string) {
    this._closePopup();
    
    // Create fade-in overlay
    const overlayContainer = document.createElement('div');
    document.body.appendChild(overlayContainer);
    
    render(html`
      <style>
        .switch-overlay {
          position: fixed;
          inset: 0;
          background-color: var(--bg-primary, #ffffff);
          z-index: 999999;
          display: flex;
          align-items: center;
          justify-content: center;
          opacity: 0;
          transition: opacity 0.3s ease-in;
        }
      </style>
      <div id="switch-account-overlay" class="switch-overlay">
        <alps-loader></alps-loader>
      </div>
    `, overlayContainer);

    const overlayDiv = overlayContainer.querySelector('#switch-account-overlay') as HTMLElement;
    
    // Trigger transition
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (overlayDiv) overlayDiv.style.opacity = '1';
      });
    });

    // Wait for fade in to complete
    await new Promise(resolve => setTimeout(resolve, 300));

    try {
      const response = await this.linkedAccountsStore.switchAccount(username);
      if (response.requires_2fa) {
         // The same teardown the non-2FA branch does below, and for the same
         // reason: the switch has already left this account behind.
         //
         // It was missing here, so the MORE security-conscious path was the
         // leaky one. sessionStorage still held the previous account's cached
         // message bodies, keyed only by mailbox and UID — and `INBOX` plus UID
         // 1 exists in every account, so after the second factor completed, the
         // new account's inbox could render the old account's message. The
         // per-user settings pointer likewise still named the old account, so
         // the compose store would restore THEIR drafts.
         //
         // Through MessageCache as well as wholesale: this page stays up through
         // the second factor, and a body the old account's reader is still
         // waiting on must not be written back for the new one to open.
         clearSessionSettings(false);
         MessageCache.clear();
         sessionStorage.clear();
         try {
           sessionStorage.setItem('pending_2fa_username', username);
           sessionStorage.setItem('pending_2fa_is_switch', '1');
         } catch {}
         window.location.hash = '#/login/webauthn';
         // Remove overlay so webauthn page is visible
         if (overlayDiv) overlayDiv.style.opacity = '0';
         setTimeout(() => overlayContainer.remove(), 300);
      } else {
         // Keep the auth detection cookies: the switch response already installed a
         // valid session for the new account. Clearing them would make the reloaded
         // SPA think it is logged out and redirect to the login page.
         clearSessionSettings(false);
         sessionStorage.clear();
         window.location.reload();
      }
    } catch (e: any) {
      if (overlayDiv) overlayDiv.style.opacity = '0';
      setTimeout(() => overlayContainer.remove(), 300);
      
      window.dispatchEvent(new CustomEvent('show-toast', {
        detail: {
          message: this.i18nStore?.t(e.code === 'relink_required' ? 'linkedAccounts.relinkRequired'
            : e.code === 'account_not_found' ? 'linkedAccounts.accountNotFound'
            : e.code === 'service_unavailable' ? 'linkedAccounts.switchUnavailable' : 'linkedAccounts.switchError'),
          type: 'error',
          duration: 5000
        }
      }));
    }
  }

  render() {
    const displayName = this.settingsStore?.getState().name || this.username;
    const notice = this._storageNotice();
    
    return html`
      <div class="user-profile">
        <div class="user-info">
          <span class="avatar-wrap">
            <alps-avatar .name=${displayName} .accountUsername=${this.username} .size=${28}></alps-avatar>
            <!-- Hidden from assistive technology: the menu's button says the
                 same in its name, where focus lands, and the badge is not
                 focusable. -->
            ${notice ? html`
              <span class="storage-badge ${this.storage.severity}" aria-hidden="true" title=${notice}>${this.storage.severity === 'critical' ? '!' : ''}</span>
            ` : ''}
          </span>
          <div class="user-text-container">
            <span class="user-name-text"><bdi>${displayName}</bdi></span>
            <span class="user-address-text"><bdi dir="ltr">${this.username}</bdi></span>
          </div>
        </div>
        <alps-popup align="end" @popup-open=${this._handleMenuOpen}>
          <alps-icon-btn
            slot="trigger"
            .icon=${'dotsThreeVertical'}
            title=${notice
              ? this.i18nStore?.t('userMenu.profileOptionsNotice', { notice })
              : this.i18nStore?.t('userMenu.profileOptions')}
          ></alps-icon-btn>
          
          ${(() => {
            const accounts = this.linkedAccountsStore?.getAccounts() || [];
            if (accounts.length === 0) return '';
            return html`
              <div class="dropdown-header" id="switch-account">${this.i18nStore?.t('userMenu.switchAccount')}</div>
              <div class="account-list">
                ${accounts.map(account => html`
                  <button type="button" class="dropdown-item account-item" aria-describedby="switch-account"
                    @click=${() => this._handleSwitchAccount(account.username)}>
                    <alps-avatar aria-hidden="true" .name=${account.display_name || account.username}
                      .accountUsername=${account.username} .size=${24}></alps-avatar>
                    <span class="item-text">
                      ${account.display_name && account.display_name !== account.username ? html`
                        <bdi>${account.display_name}</bdi>
                        <span class="user-address-text"><bdi dir="ltr">${account.username}</bdi></span>
                      ` : html`<span><bdi dir="ltr">${account.username}</bdi></span>`}
                    </span>
                    <span class="menu-icon" aria-hidden="true">${renderIcon('arrowsLeftRight')}</span>
                  </button>
                `)}
              </div>
              <div class="dropdown-divider"></div>
            `;
          })()}
          
          <!-- The pages, on a PHONE only. A desktop's header switches between
               Messages, Contacts, Calendar and Tasks itself, and the menu does
               not repeat it; a phone's header has no room for the tabs, and
               this menu is then the only way between them. -->
          ${this.isMobile ? html`
            <button class="dropdown-item ${this.currentTab === 'messages' ? 'active' : ''}" @click="${() => this._handleTabChange('messages')}">
              ${renderIcon('envelopeSimple')} <span class="item-text">${this.i18nStore?.t('navigation.messages')}</span>
            </button>
            ${registry.getNavTabs().map(tab => html`
              <button class="dropdown-item ${this.currentTab === tab.id ? 'active' : ''}" @click="${() => this._handleTabChange(tab.id)}">
                ${renderIcon(tab.icon || 'star')} <span class="item-text">${this.i18nStore?.t(tab.labelKey)}</span>
              </button>
            `)}
            <div class="dropdown-divider"></div>
          ` : ''}
          <!-- Never the current item: Settings is a window over the page, and
               the page's tab stays the current one. -->
          <button class="dropdown-item" @click="${this._handleSettings}">
            ${renderIcon('gear')} <span class="item-text">${this.i18nStore?.t('userMenu.settings')}</span>
          </button>
          <button type="button" class="dropdown-item shortcut-help" @click=${this._handleShortcuts}>
            <span class="menu-icon" aria-hidden="true">${renderIcon('bookOpen')}</span>
            <span class="item-text">${this.i18nStore?.t('shortcuts.title')}</span>
            <kbd class="shortcut-hint" aria-hidden="true">?</kbd>
          </button>
          <div class="dropdown-divider"></div>
          <!-- Storage, above Sign out: it is the account's, and this menu is
               on every page. The section draws nothing for a mailbox without
               a storage limit, and its divider goes with it. -->
          <alps-storage-usage @storage-change=${this._handleStorageChange}></alps-storage-usage>
          ${this.storage.shown ? html`<div class="dropdown-divider"></div>` : ''}
          <button class="dropdown-item" @click="${this._handleSignOut}">
            ${renderIcon('signOut')} <span class="item-text">${this.i18nStore?.t('userMenu.signOut')}</span>
          </button>
        </alps-popup>
      </div>
    `;
  }
}
