/**
 * What the account menu offers.
 *
 * It listed Messages, Contacts, Calendar and Tasks above Settings on every
 * screen. A desktop's header has those as tabs, so there the menu only
 * repeated them; a phone's header has no room for the tabs, and the menu is
 * then the only way between the pages. Settings is never the current item:
 * it is a window over the page, whose tab stays the current one.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { ContextProvider } from '@lit/context';
import '../src/components/user-profile-menu';
import { registry } from '../src/plugin-registry';
import { settingsContext, type SettingsStore } from '../src/store/settings-store';
import { getAvatarColor } from '../src/utils/ui';
import { cleanup, mount, record, shadow, shadowAll } from './helpers/dom';
import { deepActiveElement } from '../src/utils/active-element';

type El = HTMLElement & Record<string, any>;

const store = (extra: Record<string, unknown> = {}) => Object.assign(new EventTarget(), extra);
const stores = () => ({
  i18nStore: store({ t: (key: string) => key }),
  settingsStore: store({ getState: () => ({ name: 'Ada' }) }),
  linkedAccountsStore: store({ getAccounts: () => [], isInitialized: () => true, fetchAccounts: () => {} }),
});

registry.registerNavTab({ id: 'menu-test-calendar', labelKey: 'nav.calendar', icon: 'calendar' });

const items = (el: El) => [...el.shadowRoot!.querySelectorAll('button.dropdown-item')]
  .map((b) => b.querySelector('.item-text')?.textContent?.trim());

afterEach(cleanup);

const windows = [['Settings', 'open-settings', 'userMenu.settings'], ['shortcut help', 'open-shortcuts', 'shortcuts.title']] as const;

describe('the account menu', () => {
  it.each([
    ['ada', 'Ada Lovelace', 'ada-work', 'Ada Lovelace'],
    ['ada-work', '', 'ada', ''],
  ])('identifies the destination when switching from %s', async (username, name, target, display_name) => {
    // Both avatars consume the signed-in account's settings, including the
    // name that the user also gave the link. The reverse link has no name.
    const root = document.createElement('div');
    const settings = store({ getState: () => ({ loginUsername: username, name }) });
    new ContextProvider(root, { context: settingsContext, initialValue: settings as unknown as SettingsStore });
    document.body.append(root);
    const el = document.createElement('user-profile-menu') as El;
    Object.assign(el, {
      username,
      i18nStore: stores().i18nStore,
      linkedAccountsStore: store({ isInitialized: () => true, getAccounts: () => [{ username: target, display_name }] }),
    });
    root.append(el);
    await el.updateComplete;

    const row = shadow(el, 'button.account-item');
    expect(row.textContent?.replace(/\s+/g, ' ').trim()).toBe(display_name ? `${display_name} ${target}` : target);
    expect(row.querySelector('.item-text > bdi[dir="ltr"]')).toBeNull();
    expect(shadow(el, '.dropdown-header').textContent).toBe('userMenu.switchAccount');
    const colors = await Promise.all(shadowAll<El>(el, 'alps-avatar').map(async avatar => {
      await avatar.updateComplete;
      return shadow(avatar, '.avatar').style.getPropertyValue('--avatar-color');
    }));
    expect(colors).toEqual([getAvatarColor(username), getAvatarColor(target)]);
  });

  it('uses the same avatar color for account usernames that differ only in case', async () => {
    const root = document.createElement('div');
    const settings = store({ getState: () => ({ loginUsername: 'Ada@Example.com', name: 'Ada' }) });
    new ContextProvider(root, { context: settingsContext, initialValue: settings as unknown as SettingsStore });
    document.body.append(root);
    const el = document.createElement('user-profile-menu') as El;
    Object.assign(el, {
      username: 'Ada@Example.com',
      i18nStore: stores().i18nStore,
      linkedAccountsStore: store({ isInitialized: () => true, getAccounts: () => [{ username: 'ada@example.com', display_name: '' }] }),
    });
    root.append(el);
    await el.updateComplete;

    const colors = await Promise.all(shadowAll<El>(el, 'alps-avatar').map(async avatar => {
      await avatar.updateComplete;
      return shadow(avatar, '.avatar').style.getPropertyValue('--avatar-color');
    }));
    expect(colors).toEqual([getAvatarColor('ada@example.com'), getAvatarColor('ada@example.com')]);
  });

  it('offers account actions on a desktop, not the pages its header has', async () => {
    const el = await mount<El>('user-profile-menu', { ...stores(), username: 'ada@example.com', isMobile: false });
    expect(items(el)).toEqual(['userMenu.settings', 'shortcuts.title', 'userMenu.signOut']);
    expect(el.shadowRoot!.querySelector('.dropdown-header')).toBeNull();
  });

  it('offers the pages first on a phone, whose header has no room for them', async () => {
    const el = await mount<El>('user-profile-menu', { ...stores(), username: 'ada@example.com', isMobile: true, currentTab: 'messages' });
    expect(items(el)).toEqual(['navigation.messages', 'nav.calendar', 'userMenu.settings', 'shortcuts.title', 'userMenu.signOut']);
    const current = [...el.shadowRoot!.querySelectorAll('button.dropdown-item.active')].map((b) => b.textContent?.trim());
    expect(current).toEqual(['navigation.messages']);
  });

  it('follows the header across the breakpoint', async () => {
    const el = await mount<El>('user-profile-menu', { ...stores(), username: 'ada@example.com', isMobile: true });
    expect(items(el)).toContain('navigation.messages');
    el.isMobile = false;
    await el.updateComplete;
    expect(items(el)).not.toContain('navigation.messages');
  });

  it.each(windows)('opens %s', async (_name, eventName, labelKey) => {
    const el = await mount<El>('user-profile-menu', { ...stores(), username: 'ada@example.com' });
    const opened = record(el, eventName);
    const settings = [...el.shadowRoot!.querySelectorAll<HTMLElement>('button.dropdown-item')]
      .find((b) => b.textContent?.includes(labelKey))!;
    expect(settings.classList.contains('active')).toBe(false);
    settings.click();
    await (el.shadowRoot!.querySelector('alps-popup') as El).updateComplete;
    expect(opened).toHaveLength(1);
  });

  it.each(windows)('opens %s with the persistent profile button focused, after the menu has closed', async (_name, eventName, labelKey) => {
    const el = await mount<El>('user-profile-menu', { ...stores(), username: 'ada@example.com' });
    const popup = el.shadowRoot!.querySelector('alps-popup') as El;
    popup.open();
    await popup.updateComplete;
    const settings = [...el.shadowRoot!.querySelectorAll<HTMLButtonElement>('button.dropdown-item')]
      .find((b) => b.textContent?.includes(labelKey))!;
    const trigger = el.shadowRoot!.querySelector('alps-icon-btn[slot="trigger"]')!.shadowRoot!.querySelector('button')!;
    let focusedWhenOpened: Element | null = null;
    let menuOpenWhenOpened = true;
    el.addEventListener(eventName, () => {
      focusedWhenOpened = deepActiveElement();
      menuOpenWhenOpened = popup.openState;
    });
    settings.focus();
    settings.click();
    await popup.updateComplete;

    expect(menuOpenWhenOpened).toBe(false);
    expect(focusedWhenOpened).toBe(trigger);
  });

  it.each(windows)('does not open %s if the menu is removed while its popup closes', async (_name, eventName, labelKey) => {
    const el = await mount<El>('user-profile-menu', { ...stores(), username: 'ada@example.com' });
    const popup = el.shadowRoot!.querySelector('alps-popup') as El;
    const opened = record(el, eventName);
    const settings = [...el.shadowRoot!.querySelectorAll<HTMLButtonElement>('button.dropdown-item')]
      .find((b) => b.textContent?.includes(labelKey))!;
    settings.click();
    el.remove();
    await popup.updateComplete;
    expect(opened).toHaveLength(0);
  });
});
