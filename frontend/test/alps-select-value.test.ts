/**
 * The entry alps-select shows is the one that carries its value.
 *
 * Its template hands the select the value before it redraws the entries. A
 * value that came together with new entries found the old ones, none of them
 * its own, and the select chose none. The entry then drawn for it took the
 * place of another and was not chosen either: `selected` is an attribute,
 * written only when it changes, and a select does not heed it on an entry
 * that was picked before. The select was left on no entry, or on the one
 * beside it, while the element held the value.
 *
 * The filters' visual editor draws a rule in the fields of one deleted above
 * it: an operator read "Over" for a rule that held "Under", and a folder
 * picker showed nothing for a rule that held a folder.
 */
import { afterEach, describe, expect, it } from 'vitest';
import '../src/components/alps-select';
import { cleanup, mount, update } from './helpers/dom';

type El = HTMLElement & Record<string, any>;

afterEach(cleanup);

const select = (el: El) => el.shadowRoot!.querySelector('select')!;

/** Entries whose text is not their value, so that what is read is what is shown. */
const entries = (...values: string[]) => values.map(value => ({ value, label: value.toUpperCase() }));

/** The text of the entry the select shows, or none. */
const shown = (el: El) => select(el).options[select(el).selectedIndex]?.text ?? '';

/** Picks `value`, as choosing it from the list does. */
async function pick(el: El, value: string) {
  select(el).value = value;
  select(el).dispatchEvent(new Event('change', { bubbles: true }));
  await el.updateComplete;
}

describe('alps-select, the entry it shows', () => {
  it('is that of a value which came with new entries, drawn in the place of the one shown before', async () => {
    const el = await mount<El>('alps-select', { options: entries('inbox', 'gone'), value: 'gone' });
    expect(shown(el)).toBe('GONE');

    await update(el, { options: entries('inbox', 'lost'), value: 'lost' });

    expect(shown(el)).toBe('LOST');
  });

  it('is that of a value which came with new entries, drawn in the place of one picked before', async () => {
    const el = await mount<El>('alps-select', { options: entries('contains', 'not_contains', 'is', 'not_is'), value: 'contains' });
    await pick(el, 'not_contains');

    await update(el, { options: entries('over', 'under'), value: 'under' });

    expect(shown(el)).toBe('UNDER');
  });

  it('stays that of its value when the entries are put in another order', async () => {
    const el = await mount<El>('alps-select', { options: entries('a', 'b', 'c'), value: 'a' });
    await pick(el, 'b');
    await pick(el, 'a');
    await pick(el, 'b');

    await update(el, { options: entries('b', 'a', 'c') });

    expect(shown(el)).toBe('B');
  });

  it('is the select\'s own choice, its first, for a value that none of them carries', async () => {
    const el = await mount<El>('alps-select', { options: entries('a', 'b'), value: 'gone' });

    expect(shown(el)).toBe('A');
  });
});
