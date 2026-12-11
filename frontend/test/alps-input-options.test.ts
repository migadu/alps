/**
 * What alps-input and alps-select need to stand for every field of the app.
 *
 * The repeat and reminder numbers, a task's percent and a series' time zone
 * were native inputs, for the bounds and the suggestions alps-input could not
 * pass on; the composer's From and Subject were, for a look without a box of
 * their own. And a field asked for the focus in the update that adds it took
 * none: its control was not drawn yet.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, mount, shadow } from './helpers/dom';
import { deepActiveElement } from '../src/utils/active-element';
import '../src/components/alps-input';
import '../src/components/alps-select';

type El = HTMLElement & Record<string, any>;

afterEach(cleanup);

/** Types into a field inside a shadow root, as a browser does. */
function type(field: HTMLInputElement | HTMLTextAreaElement, value: string) {
  field.value = value;
  field.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
}

describe('alps-input', () => {
  it('bounds a number as the input does, and says the number typed', async () => {
    const el = await mount<El>('alps-input', { type: 'number', min: '1', max: '10', step: '1', required: true });
    const input = shadow<HTMLInputElement>(el, 'input');
    expect([input.min, input.max, input.step]).toEqual(['1', '10', '1']);
    type(input, '0');
    expect(el.checkValidity()).toBe(false);
    type(input, '7');
    expect(el.checkValidity()).toBe(true);
    expect(el.valueAsNumber).toBe(7);
    type(input, '');
    expect(el.valueAsNumber).toBeNaN();
  });

  it('gives no bounds where none is set', async () => {
    const el = await mount<El>('alps-input');
    const input = shadow<HTMLInputElement>(el, 'input');
    expect(['min', 'max', 'step', 'list'].filter((name) => input.hasAttribute(name))).toEqual([]);
    expect(el.shadowRoot!.querySelector('datalist')).toBeNull();
  });

  it('offers its suggestions as the list of its input, and takes other values too', async () => {
    const el = await mount<El>('alps-input', { suggestions: ['Europe/Berlin', 'Europe/Paris'] });
    const input = shadow<HTMLInputElement>(el, 'input');
    const list = el.shadowRoot!.getElementById(input.getAttribute('list')!);
    expect([...list!.querySelectorAll('option')].map((o) => o.value)).toEqual(['Europe/Berlin', 'Europe/Paris']);
    type(input, 'Mars/Olympus');
    expect(el.value).toBe('Mars/Olympus');
  });

  it('takes the focus asked for in the update that adds it', async () => {
    const el = document.createElement('alps-input') as El;
    document.body.append(el);
    el.focus();
    await el.updateComplete;
    expect(deepActiveElement()).toBe(shadow(el, 'input'));
  });

  it('marks the plain look on itself, where its styles can find it', async () => {
    const el = await mount<El>('alps-input', { plain: true });
    expect(el.hasAttribute('plain')).toBe(true);
  });
});

describe('alps-select', () => {
  it('takes the focus asked for in the update that adds it, and marks the plain look', async () => {
    const el = document.createElement('alps-select') as El;
    el.options = [{ value: 'a', label: 'A' }];
    el.plain = true;
    document.body.append(el);
    el.focus();
    await el.updateComplete;
    expect(deepActiveElement()).toBe(shadow(el, 'select'));
    expect(el.hasAttribute('plain')).toBe(true);
  });
});
