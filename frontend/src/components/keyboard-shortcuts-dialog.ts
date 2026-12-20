import { LitElement, html, css } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { consume } from '@lit/context';
import { i18nContext, I18nStore } from '../store/i18n-store';
import { settingsContext, SettingsStore } from '../store/settings-store';
import { UIModal } from './ui-modal';
import './alps-button';
import { motionStyles } from '../utils/motion';
import { CALENDAR_VIEW_SHORTCUTS } from '../utils/keyboard-shortcuts';
import './ui-modal';
import { checkboxStyles } from '../utils/checkbox-styles';

@customElement('keyboard-shortcuts-dialog')
export class KeyboardShortcutsDialog extends LitElement {
  @property({ type: Boolean }) calendar = false;
  @consume({ context: i18nContext }) i18nStore!: I18nStore;
  @consume({ context: settingsContext }) settingsStore!: SettingsStore;

  connectedCallback() {
    super.connectedCallback();
    this.settingsStore?.addEventListener('change', this.changed);
    this.i18nStore?.addEventListener('change', this.changed);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.settingsStore?.removeEventListener('change', this.changed);
    this.i18nStore?.removeEventListener('change', this.changed);
  }

  private changed = () => this.requestUpdate();
  private close = () => this.renderRoot.querySelector<UIModal>('ui-modal')?.close();

  static styles = [motionStyles, checkboxStyles, css`
    ui-modal::part(card) {
      box-sizing: border-box;
      max-inline-size: calc(100vw - 32px);
      max-block-size: calc(100dvh - 32px);
      overflow: auto;
      overscroll-behavior: contain;
    }
    p { margin-block: 0 16px; }
    h4 { font-size: inherit; margin-block: 20px 8px; color: var(--text-primary); }
    dl { display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: 10px 20px; margin: 0; }
    dt { text-align: end; }
    dd { margin: 0; overflow-wrap: anywhere; }
    kbd { font: inherit; font-size: 12px; border: 1px solid var(--border-color); border-radius: var(--radius-sm, 4px); padding: 2px 6px; white-space: nowrap; }
    label { display: flex; align-items: center; gap: 8px; min-block-size: 32px; color: var(--text-primary); cursor: pointer; }
    input { accent-color: var(--accent-color); }
    .hint { color: var(--text-muted); font-size: 12px; margin-block: 4px 16px; }
  `];

  render() {
    const t = (key: string) => this.i18nStore?.t(key);
    const deleteKey = t('shortcuts.deleteKey');
    const rtl = this.i18nStore?.getDirection() === 'rtl';
    return html`
      <ui-modal heading=${t('shortcuts.title')} .dismissible=${true} width="560px" @cancel=${this.close}>
        <label for="enabled"><input id="enabled" type="checkbox" autofocus
          aria-describedby="enabled-hint"
          .checked=${this.settingsStore?.getState().keyboardShortcuts !== false}
          @change=${(e: Event) => { void this.settingsStore.updateSettings({ keyboardShortcuts: (e.target as HTMLInputElement).checked }); }}
        >${t('shortcuts.enabled')}</label>
        <p id="enabled-hint" class="hint">${this.calendar ? t('calendar.shortcutHint') : this.i18nStore?.t('shortcuts.enabledHint', { deleteKey })}</p>
        <dl><dt><kbd>?</kbd></dt><dd>${t('shortcuts.title')}</dd></dl>
        ${this.calendar ? html`
          <h4>${t('calendar.title')}</h4>
          <dl>
            ${CALENDAR_VIEW_SHORTCUTS.map(([key, view]) => html`
              <dt><kbd>${key}</kbd></dt><dd>${t(`calendar.${view}`)}</dd>
            `)}
            <dt><kbd>t</kbd></dt><dd>${t('calendar.today')}</dd>
            <dt><kbd>c</kbd></dt><dd>${t('calendar.addEvent')}</dd>
            <dt><kbd>/</kbd></dt><dd>${t('calendar.focusSearch')}</dd>
            <dt><kbd>${rtl ? '→' : '←'}</kbd></dt><dd>${t('general.previous')}</dd>
            <dt><kbd>${rtl ? '←' : '→'}</kbd></dt><dd>${t('general.next')}</dd>
            <dt><kbd>${t('shortcuts.escape')}</kbd></dt><dd>${t('shortcuts.dismiss')}</dd>
          </dl>
        ` : html`
          <h4>${t('shortcuts.mail')}</h4>
          <p>${this.i18nStore?.t('shortcuts.context', { deleteKey })}</p>
          <dl>
            <dt><kbd>q</kbd></dt><dd>${t('messageReader.markRead')}</dd>
            <dt><kbd>u</kbd></dt><dd>${t('messageReader.markUnread')}</dd>
            <dt><kbd>i</kbd></dt><dd>${t('messageReader.star')}</dd>
            <dt><kbd>z</kbd></dt><dd>${t('messageReader.archive')}</dd>
            <dt><kbd>${deleteKey}</kbd></dt><dd>${t('messageReader.delete')}</dd>
            <dt><kbd>r</kbd></dt><dd>${t('messageReader.reply')}</dd>
            <dt><kbd>a</kbd></dt><dd>${t('messageReader.replyAll')}</dd>
            <dt><kbd>f</kbd></dt><dd>${t('messageReader.forward')}</dd>
            <dt><kbd>c</kbd> <kbd>w</kbd></dt><dd>${t('folderList.compose')}</dd>
            <dt><kbd>/</kbd></dt><dd>${t('search.placeholder')}</dd>
          </dl>
          <h4>${t('shortcuts.navigation')}</h4>
          <dl>
            <dt><kbd>↓</kbd> <kbd>↑</kbd></dt><dd>${t('shortcuts.move')}</dd>
            <dt><kbd>${t('shortcuts.enter')}</kbd></dt><dd>${t('shortcuts.open')}</dd>
            <dt><kbd>${t('shortcuts.space')}</kbd></dt><dd>${t('shortcuts.select')}</dd>
            <dt><kbd>${t('shortcuts.escape')}</kbd></dt><dd>${t('shortcuts.dismiss')}</dd>
          </dl>
        `}
        <alps-button slot="actions" variant="normal" @click=${this.close}>${t('general.close')}</alps-button>
      </ui-modal>
    `;
  }
}
