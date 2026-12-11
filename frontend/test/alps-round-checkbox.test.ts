/**
 * The shared marks the task views drew each in their own way: the round tick
 * box of a task, and the colour dot of a calendar or a task list.
 */
import { afterEach, expect, it } from 'vitest';
import '../src/components/alps-round-checkbox';
import '../src/components/alps-color-dot';
import { AlpsColorDot } from '../src/components/alps-color-dot';
import { cleanup, mount, shadow } from './helpers/dom';

type El = HTMLElement & Record<string, any>;

afterEach(() => cleanup());

it('is a checkbox named as asked, ticked when checked', async () => {
  const el = await mount<El>('alps-round-checkbox', { label: 'Mark as done' });
  const box = shadow<HTMLButtonElement>(el, 'button');
  expect([box.getAttribute('role'), box.getAttribute('aria-checked'), box.getAttribute('aria-label')]).toEqual(['checkbox', 'false', 'Mark as done']);
  expect(box.querySelector('svg')).toBeNull();

  el.checked = true;
  await el.updateComplete;
  expect(box.getAttribute('aria-checked')).toBe('true');
  expect(box.querySelector('use')?.getAttribute('href')?.split('#')[1]).toBe('check');
});

it('passes a press on, and refuses one while disabled or pending', async () => {
  const el = await mount<El>('alps-round-checkbox');
  let presses = 0;
  el.addEventListener('click', () => presses++);
  el.click();
  expect(presses).toBe(1);

  for (const state of ['disabled', 'pending'] as const) {
    el[state] = true;
    await el.updateComplete;
    el.click();
    expect(presses, state).toBe(1);
    expect(shadow<HTMLButtonElement>(el, 'button').disabled, state).toBe(true);
    el[state] = false;
    await el.updateComplete;
  }
  expect(el.hasAttribute('pending')).toBe(false);
});

it('focuses the button inside', async () => {
  const el = await mount<El>('alps-round-checkbox');
  el.focus();
  expect(el.shadowRoot!.activeElement).toBe(shadow(el, 'button'));
});

it('paints the dot in the colour it is given, and keeps it in forced colors', async () => {
  const el = await mount<El>('alps-color-dot', { color: '#e11d48' });
  expect(el.style.getPropertyValue('--color-dot-color')).toBe('#e11d48');
  el.color = '';
  await el.updateComplete;
  expect(el.style.getPropertyValue('--color-dot-color')).toBe('transparent');
  // Its colour is what it says: forced colors must not repaint it as the page.
  const css = [AlpsColorDot.styles].flat().map(sheet => String(sheet)).join('\n');
  expect(css).toMatch(/forced-color-adjust:\s*none/);
});
