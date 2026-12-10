/**
 * alps-button as the trigger of an alps-popup: named apart from its text when
 * asked, marked open while its menu is, and focused through to its button.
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
