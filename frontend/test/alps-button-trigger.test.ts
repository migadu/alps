/**
 * alps-button as the trigger of an alps-popup: named apart from its text when
 * asked, marked open while its menu is, saying what it opens and showing a
 * caret when asked, a toggle when given a pressed state, submitting the form
 * it names, and focused through to its button, once drawn.
 */
import { afterEach, expect, it } from 'vitest';
import '../src/components/alps-button';
import '../src/components/alps-popup';
import { cleanup, mount, shadow, waitFor } from './helpers/dom';

type El = HTMLElement & Record<string, any>;

afterEach(() => cleanup());

it('gives its button the name it is asked to, and none of its own otherwise', async () => {
  const named = await mount<El>('alps-button', { label: '2 pending invitations' });
  expect(shadow(named, 'button').getAttribute('aria-label')).toBe('2 pending invitations');
  const plain = await mount<El>('alps-button');
  expect(shadow(plain, 'button').hasAttribute('aria-label')).toBe(false);
  expect(shadow(plain, 'button').hasAttribute('aria-expanded')).toBe(false);
});

it('focuses the button inside', async () => {
  const el = await mount<El>('alps-button');
  el.focus();
  expect(el.shadowRoot!.activeElement).toBe(shadow(el, 'button'));
});

it('says whether the menu it opens is open', async () => {
  const popup = await mount<El>('alps-popup');
  const trigger = document.createElement('alps-button') as El;
  trigger.slot = 'trigger';
  trigger.textContent = 'Open';
  popup.append(trigger);
  await trigger.updateComplete;
  await waitFor(() => shadow(trigger, 'button').getAttribute('aria-expanded') === 'false', 'marked closed');
  popup.open();
  await popup.updateComplete;
  await trigger.updateComplete;
  expect(shadow(trigger, 'button').getAttribute('aria-expanded')).toBe('true');
});

it('says what it opens, and shows a caret after its text when asked', async () => {
  const plain = await mount<El>('alps-button');
  expect(shadow(plain, 'button').hasAttribute('aria-haspopup')).toBe(false);
  expect(plain.shadowRoot!.querySelector('.caret')).toBeNull();

  const opener = await mount<El>('alps-button', { haspopup: 'dialog', caret: true });
  const button = shadow(opener, 'button');
  expect(button.getAttribute('aria-haspopup')).toBe('dialog');
  // After the text, hidden from assistive technology, and a part the page can hide.
  const caret = shadow(opener, '.caret');
  expect(caret.previousElementSibling?.className).toBe('content');
  expect([caret.getAttribute('aria-hidden'), caret.getAttribute('part')]).toEqual(['true', 'caret']);
  expect(caret.querySelector('use')?.getAttribute('href')?.split('#')[1]).toBe('caretDown');
});

it('is a toggle only when given a pressed state, and says it', async () => {
  const plain = await mount<El>('alps-button');
  expect(shadow(plain, 'button').hasAttribute('aria-pressed')).toBe(false);
  const toggle = await mount<El>('alps-button', { pressed: false });
  expect(shadow(toggle, 'button').getAttribute('aria-pressed')).toBe('false');
  toggle.pressed = true;
  await toggle.updateComplete;
  expect(shadow(toggle, 'button').getAttribute('aria-pressed')).toBe('true');
});

it('submits the form it names, from outside it', async () => {
  const host = document.createElement('div');
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = '<form id="import-form"></form><alps-button type="submit" form="import-form">Import</alps-button>';
  document.body.append(host);
  try {
    const form = root.querySelector('form')!;
    let sent = 0;
    form.addEventListener('submit', (e) => { e.preventDefault(); sent++; });
    const button = root.querySelector<El>('alps-button')!;
    await button.updateComplete;
    button.click();
    expect(sent).toBe(1);
  } finally {
    host.remove();
  }
});

it('takes the focus asked for before it is drawn, once it is', async () => {
  const el = document.createElement('alps-button') as El;
  document.body.append(el);
  try {
    el.focus();
    await el.updateComplete;
    await Promise.resolve();
    expect(el.shadowRoot!.activeElement).toBe(shadow(el, 'button'));
  } finally {
    el.remove();
  }
});
