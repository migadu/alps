/**
 * The frame of an item opened beside its list: a toolbar of the page's own
 * buttons, a back arrow on a phone, the item scrolling beneath, a foot for
 * the buttons that end an edit, Escape to step back, and the focus put back
 * where it was when the item opened.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { html, render } from 'lit';
import '../src/components/alps-detail-panel';
import { modalClosed, modalOpened } from '../src/utils/modal-layers';
import { deepActiveElement } from '../src/utils/active-element';
import '../../plugins/carddav/frontend/contact-view';
import { cleanup, mount, record, shadow, shadowAll, waitFor } from './helpers/dom';

type El = HTMLElement & Record<string, any>;

afterEach(cleanup);

/** A panel holding two actions, an end button and a tall item. */
async function panel(props: Record<string, unknown> = {}): Promise<El> {
  const el = await mount<El>('alps-detail-panel', props);
  el.style.height = '200px';
  render(html`
    <button slot="actions" id="first">First</button>
    <button slot="actions" id="second">Second</button>
    <button slot="end" id="end">End</button>
    <p id="item" style="height: 1000px">Item</p>
  `, el);
  await el.updateComplete;
  return el;
}

function slotted(el: El, name: string) {
  return shadow<HTMLSlotElement>(el, name ? `slot[name="${name}"]` : 'slot:not([name])')
    .assignedElements().map(node => node.id);
}

describe('alps-detail-panel', () => {
  it('puts the actions at the start of the toolbar, the end buttons after the center slot, and the item below', async () => {
    const el = await panel();
    const toolbar = shadow<El>(el, 'alps-toolbar');
    expect([...toolbar.children].map(node => node.className))
      .toEqual(['start', 'center', 'end']);
    expect(toolbar.classList.contains('has-center')).toBe(false);
    expect(shadow<HTMLElement>(el, '.center').hidden).toBe(true);
    expect(slotted(el, 'actions')).toEqual(['first', 'second']);
    expect(slotted(el, 'center')).toEqual([]);
    expect(slotted(el, 'end')).toEqual(['end']);
    expect(slotted(el, '')).toEqual(['item']);
    expect(shadow(el, '.body').contains(shadow(el, 'slot:not([name])'))).toBe(true);
  });

  it('centers slotted content in the toolbar and hides the container when empty', async () => {
    const el = await panel();
    const toolbar = shadow<El>(el, 'alps-toolbar');
    const center = document.createElement('div');
    center.slot = 'center';
    center.id = 'middle';
    el.append(center);
    await waitFor(() => toolbar.classList.contains('has-center'), 'center active');
    expect(shadow<HTMLElement>(el, '.center').hidden).toBe(false);
    expect(slotted(el, 'center')).toEqual(['middle']);

    center.remove();
    await waitFor(() => !toolbar.classList.contains('has-center'), 'center hidden');
    expect(shadow<HTMLElement>(el, '.center').hidden).toBe(true);
  });

  it('has a back arrow only when asked, named as the page names it, which sends panel-back', async () => {
    const el = await panel();
    expect(shadowAll(el, 'alps-icon-btn')).toEqual([]);

    el.back = true;
    el.backLabel = 'Back';
    await el.updateComplete;
    const arrow = shadow<El>(el, 'alps-toolbar alps-icon-btn');
    expect(arrow.getAttribute('icon')).toBe('arrowLeft');
    expect(arrow.title).toBe('Back');
    // Before the page's actions, with a separator between.
    expect(arrow.nextElementSibling?.className).toBe('separator');
    expect(arrow.nextElementSibling?.nextElementSibling?.getAttribute('name')).toBe('actions');

    const backs = record(el, 'panel-back');
    arrow.click();
    expect(backs).toHaveLength(1);
  });

  it('shades the toolbar while the item is scrolled under it', async () => {
    const el = await panel();
    const toolbar = shadow<El>(el, 'alps-toolbar');
    const body = shadow<HTMLElement>(el, '.body');
    expect(toolbar.scrolled).toBe(false);

    // jsdom has no layout: the scroll is said, as a browser says it.
    const scrollTo = (top: number) => {
      Object.defineProperty(body, 'scrollTop', { configurable: true, value: top });
      body.dispatchEvent(new Event('scroll'));
    };
    scrollTo(40);
    await waitFor(() => toolbar.scrolled === true, 'the toolbar shaded');

    scrollTo(0);
    await waitFor(() => toolbar.scrolled === false, 'the shade gone');
  });

  it('keeps a footer under the item, taking no room while it is empty', async () => {
    const el = await panel();
    const footer = shadow<HTMLElement>(el, '.footer');
    expect(footer.hidden).toBe(true);
    expect(shadow(el, '.body').contains(footer)).toBe(false);

    const buttons = document.createElement('div');
    buttons.slot = 'footer';
    el.append(buttons);
    await waitFor(() => !footer.hidden, 'the footer shown');
    expect(footer.querySelector('slot')!.assignedElements()).toEqual([buttons]);

    buttons.remove();
    await waitFor(() => footer.hidden === true, 'the footer gone');
  });

  it('sends panel-escape for Escape pressed anywhere, unless something else takes the key', async () => {
    const el = await panel();
    const escapes = record(el, 'panel-escape');
    const press = (target: EventTarget = document.body, init: KeyboardEventInit = {}) => {
      const key = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true, cancelable: true, ...init });
      target.dispatchEvent(key);
      return key;
    };
    // From the list beside the panel as well as from inside it.
    expect(press().defaultPrevented).toBe(true);
    expect(press(el.querySelector('#first')!).defaultPrevented).toBe(true);
    expect(escapes).toHaveLength(2);

    press(document.body, { key: 'Enter' });
    press(document.body, { isComposing: true });
    // A field that answered the key itself, as a list of suggestions does.
    const field = document.createElement('input');
    document.body.append(field);
    field.addEventListener('keydown', key => key.preventDefault());
    press(field);
    // A menu or a dialog open anywhere: the press closes that.
    const menu = document.createElement('div');
    document.body.append(menu);
    modalOpened(menu);
    press();
    modalClosed(menu);
    // A composer floating over the page.
    const composer = document.createElement('alps-floating-composer');
    const draft = composer.appendChild(document.createElement('textarea'));
    document.body.append(composer);
    press(draft);
    // The Settings window over the page.
    history.replaceState(null, '', '#/settings/general');
    press();
    history.replaceState(null, '', '#/');
    expect(escapes).toHaveLength(2);

    // Gone from the page, it listens no more.
    el.remove();
    press();
    expect(escapes).toHaveLength(2);
  });
});

describe('the focus around the item', () => {
  /** A button outside the panel, focused, as a list row is when it opens the item. */
  function opener(): HTMLButtonElement {
    const button = document.body.appendChild(document.createElement('button'));
    button.focus();
    return button;
  }

  it('goes back to what opened the item once the page takes it away with the focus in it', async () => {
    const row = opener();
    const el = await panel();
    el.querySelector<HTMLElement>('#end')!.focus();
    el.remove();
    expect(document.activeElement).toBe(row);
    row.remove();
  });

  it('goes back when nothing had it, and stays where it went outside the item', async () => {
    const row = opener();
    let el = await panel();
    (document.activeElement as HTMLElement).blur();
    el.remove();
    expect(document.activeElement).toBe(row);

    el = await panel();
    el.querySelector<HTMLElement>('#end')!.focus();
    const search = document.body.appendChild(document.createElement('input'));
    search.focus();
    el.remove();
    expect(document.activeElement).toBe(search);
    row.remove();
    search.remove();
  });

  it('stays out of a page that went, opener and item together', async () => {
    const page = document.body.appendChild(document.createElement('div'));
    const row = page.appendChild(document.createElement('button'));
    row.focus();
    const el = await panel();
    page.appendChild(el);
    el.querySelector<HTMLElement>('#end')!.focus();
    page.remove();
    expect(document.activeElement).toBe(document.body);
  });

  it('goes to the back arrow as the item opens on a phone, where the list it was in is hidden', async () => {
    const row = opener();
    const el = await panel({ back: true });
    const arrow = shadow<El>(el, '.back-btn');
    await waitFor(() => deepActiveElement() === arrow.shadowRoot!.querySelector('button'), 'the arrow focused');
    row.remove();
  });

  it('returns focus to returnFocusTo when closed instead of a lost opener', async () => {
    const target = document.createElement('button');
    target.textContent = 'Trigger';
    document.body.append(target);
    const el = await panel({ returnFocusTo: target });
    const inner = el.querySelector<HTMLButtonElement>('#first')!;
    inner.focus();
    el.remove();
    expect(deepActiveElement()).toBe(target);
    target.remove();
  });
});

describe('the contact card in the panel', () => {
  const i18nStore = { t: (key: string) => key, getLanguage: () => 'en', getIntlLanguage: () => 'en' };
  const contact = { path: '/c/ada.vcf', name: 'Ada Lovelace', email: 'ada@example.org' };

  it('keeps its buttons its own, the pen at the end', async () => {
    const el = await mount<El>('alps-contact-view', { i18nStore, contact });
    const panelEl = shadow<El>(el, 'alps-detail-panel');
    const buttons = [...panelEl.children].filter(node => node.getAttribute('slot'));
    expect(buttons.map(node => [node.getAttribute('slot'), node.getAttribute('icon') ?? node.localName])).toEqual([
      ['actions', 'trash'],
      ['actions', 'alps-popup'],
      ['actions', 'div'],
      ['actions', 'starFour'],
      ['end', 'pen'],
    ]);
    expect(shadowAll(panelEl, 'alps-icon-btn')).toEqual([]);
  });

  it('goes back to the list from the arrow on a phone', async () => {
    const el = await mount<El>('alps-contact-view', { i18nStore, contact, isMobile: true });
    const panelEl = shadow<El>(el, 'alps-detail-panel');
    await panelEl.updateComplete;
    const arrow = shadow<El>(panelEl, 'alps-icon-btn[icon="arrowLeft"]');
    expect(arrow.title).toBe('contacts.back');

    const closes = record(el, 'close');
    arrow.click();
    expect(closes).toHaveLength(1);
  });

  it('has no back arrow on a wide screen', async () => {
    const el = await mount<El>('alps-contact-view', { i18nStore, contact });
    const panelEl = shadow<El>(el, 'alps-detail-panel');
    await panelEl.updateComplete;
    expect(panelEl.shadowRoot!.querySelector('alps-icon-btn[icon="arrowLeft"]')).toBeNull();
  });
});
