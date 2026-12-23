/**
 * A one-time code is asked for in six boxes, three and three, as an
 * authenticator app shows it, and typed into ONE input laid over them.
 *
 * One input is the point: a pasted code lands whole, a browser or a password
 * manager fills it in one go, and a screen reader meets one labelled field.
 * The boxes are a drawing of what that input holds.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, shadowAll } from './helpers/dom';
import '../src/components/alps-code-cells';
import '../src/pages/login-totp-page';
import type { AlpsCodeCells } from '../src/components/alps-code-cells';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/** The boxes around an input of the consumer's own, as a page writes them. */
async function cells(value = '', length?: number) {
  const el = document.createElement('alps-code-cells') as AlpsCodeCells;
  const input = document.createElement('input');
  input.value = value;
  el.value = value;
  if (length) el.length = length;
  el.appendChild(input);
  document.body.appendChild(el);
  await el.updateComplete;
  return { el, input };
}

const shown = (el: AlpsCodeCells) => shadowAll(el, '.cell').map((c) => c.textContent ?? '');

/** Puts `value` in the input as typing, pasting or a browser's fill does. */
async function enter(el: AlpsCodeCells, input: HTMLInputElement, value: string) {
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
  await el.updateComplete;
}

describe('the boxes of a code', () => {
  it('are six, in two groups of three, around one input', async () => {
    const { el } = await cells();
    const boxes = shadowAll(el, '.cell');
    expect(boxes).toHaveLength(6);
    expect(boxes.map((b) => b.classList.contains('ends-group'))).toEqual([false, false, true, false, false, false]);
    expect(el.querySelectorAll('input')).toHaveLength(1);
    expect(el.shadowRoot!.querySelectorAll('input')).toHaveLength(0);
  });

  it('are a drawing: a screen reader meets the input alone', async () => {
    const { el } = await cells('123456');
    expect(el.shadowRoot!.querySelector('.cells')!.getAttribute('aria-hidden')).toBe('true');
  });

  it('show a code pasted or filled in whole, a digit to a box', async () => {
    const { el, input } = await cells();
    await enter(el, input, '493817');
    expect(shown(el)).toEqual(['4', '9', '3', '8', '1', '7']);
  });

  it('show a code typed digit by digit, and mark the box the next one goes into', async () => {
    const { el, input } = await cells();
    const next = () => shadowAll(el, '.cell').findIndex((c) => c.classList.contains('next'));
    expect(next()).toBe(0);
    await enter(el, input, '4');
    await enter(el, input, '49');
    expect(shown(el)).toEqual(['4', '9', '', '', '', '']);
    expect(next()).toBe(2);
    await enter(el, input, '4');
    expect(shown(el)).toEqual(['4', '', '', '', '', '']);
    expect(next()).toBe(1);
    await enter(el, input, '493817');
    expect(next()).toBe(5);
  });

  it('leave out the space an app shows in the middle of its code, and what does not fit', async () => {
    const { el, input } = await cells();
    await enter(el, input, ' 493 817 ');
    expect(shown(el)).toEqual(['4', '9', '3', '8', '1', '7']);
    await enter(el, input, '49381799');
    expect(shown(el)).toEqual(['4', '9', '3', '8', '1', '7']);
  });

  it('keep in the input only what the boxes show, so that Backspace takes the last box', async () => {
    const { el, input } = await cells();
    input.setAttribute('inputmode', 'numeric');
    const heard: string[] = [];
    input.addEventListener('input', () => heard.push(input.value));
    // More than a code: what does not fit is not kept out of sight, where
    // Backspace would have to take it first.
    await enter(el, input, '49381799');
    expect(input.value).toBe('493817');
    // A sentence with the code in it, and its space in the middle.
    await enter(el, input, 'Your code is 493 817.');
    expect(input.value).toBe('493817');
    // Nothing of a code at all.
    await enter(el, input, 'not a code\n');
    expect(input.value).toBe('');
    expect(shown(el)).toEqual(['', '', '', '', '', '']);
    // The page hears what is kept, not what was pasted.
    expect(heard).toEqual(['493817', '493817', '']);
  });

  it('keep letters in a code that is not of digits, without its spaces and to its length', async () => {
    const { el, input } = await cells('', 4);
    await enter(el, input, ' ab cd ef ');
    expect(input.value).toBe('abcd');
    expect(shown(el)).toEqual(['a', 'b', 'c', 'd']);
  });

  it('leave an input method what it is composing', async () => {
    const { el, input } = await cells();
    input.setAttribute('inputmode', 'numeric');
    const heard: string[] = [];
    input.addEventListener('input', () => heard.push(input.value));
    input.value = '４９';
    input.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true, isComposing: true }));
    await el.updateComplete;
    expect(input.value).toBe('４９');
    input.value = '49x';
    input.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, composed: true }));
    await el.updateComplete;
    expect(input.value).toBe('49');
    expect(shown(el)).toEqual(['4', '9', '', '', '', '']);
    expect(heard).toEqual(['４９', '49']);
  });

  it('follow a value the page sets, which sends no event', async () => {
    const { el, input } = await cells();
    await enter(el, input, '493817');
    // The page keeps what was typed, and gives it back as the value.
    el.value = '493817';
    await el.updateComplete;
    // A refused code is cleared by the page.
    input.value = '';
    el.value = '';
    await el.updateComplete;
    expect(shown(el)).toEqual(['', '', '', '', '', '']);
  });

  it('say when the input has the focus, keep full selection, and collapse partial selection to the end', async () => {
    const { el, input } = await cells('493');
    input.focus();
    await el.updateComplete;
    expect(el.hasAttribute('focused')).toBe(true);
    // Partial selection collapses after the last digit.
    input.setSelectionRange(1, 2);
    input.dispatchEvent(new Event('select', { bubbles: true }));
    await el.updateComplete;
    expect([input.selectionStart, input.selectionEnd]).toEqual([3, 3]);
    expect(shadowAll(el, '.cell.selected')).toHaveLength(0);
    // Full selection (e.g. Ctrl/Cmd+A) stays selected so Backspace or paste replaces all.
    input.setSelectionRange(0, 3);
    input.dispatchEvent(new Event('select', { bubbles: true }));
    await el.updateComplete;
    expect([input.selectionStart, input.selectionEnd]).toEqual([0, 3]);
    expect(shadowAll(el, '.cell').map((c) => c.classList.contains('selected'))).toEqual([true, true, true, false, false, false]);
    // Clicking collapses back to the end and clears the selection highlight.
    input.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await el.updateComplete;
    expect([input.selectionStart, input.selectionEnd]).toEqual([3, 3]);
    expect(shadowAll(el, '.cell.selected')).toHaveLength(0);
    // Typing or blurring also clears full selection.
    input.setSelectionRange(0, 3);
    input.dispatchEvent(new Event('select', { bubbles: true }));
    await el.updateComplete;
    await enter(el, input, '9');
    expect(shadowAll(el, '.cell.selected')).toHaveLength(0);
    input.setSelectionRange(0, 1);
    input.dispatchEvent(new Event('select', { bubbles: true }));
    await el.updateComplete;
    input.blur();
    await el.updateComplete;
    expect(el.hasAttribute('focused')).toBe(false);
    expect(shadowAll(el, '.cell.selected')).toHaveLength(0);
  });

  it('syncs typed state if a consumer resets input.value back to unchanged value', async () => {
    const { el, input } = await cells('12');
    await enter(el, input, '123');
    expect(shown(el)).toEqual(['1', '2', '3', '', '', '']);
    // Consumer rejects the edit and resets input.value without changing el.value.
    input.value = '12';
    el.requestUpdate();
    await el.updateComplete;
    expect(shown(el)).toEqual(['1', '2', '', '', '', '']);
  });

  it("submit the input's form on Enter, and leave an input method its own Enter", async () => {
    const form = document.createElement('form');
    document.body.appendChild(form);
    const el = document.createElement('alps-code-cells') as AlpsCodeCells;
    const input = document.createElement('input');
    el.appendChild(input);
    form.appendChild(el);
    await el.updateComplete;
    let submits = 0;
    form.addEventListener('submit', (e) => { e.preventDefault(); submits++; });
    const press = (init: KeyboardEventInit = {}) =>
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, composed: true, cancelable: true, ...init }));

    press({ isComposing: true });
    press({ keyCode: 229 });
    expect(submits).toBe(0);
    expect(press()).toBe(false);
    expect(submits).toBe(1);
    input.disabled = true;
    press();
    expect(submits).toBe(1);
  });

  it('take another length, in one group when it has no middle', async () => {
    const { el } = await cells('', 5);
    const boxes = shadowAll(el, '.cell');
    expect(boxes).toHaveLength(5);
    expect(boxes.some((b) => b.classList.contains('ends-group'))).toBe(false);
  });
});

describe("the sign-in's code page", () => {
  const answer = (body: unknown) => ({ ok: true, status: 200, json: async () => body }) as any;

  async function page(posted: unknown[] = []) {
    window.location.hash = '#/login/totp';
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url: any, init?: RequestInit) => {
      if (String(url) === '/webauthn/verify/begin') return answer({ totpAvailable: true, recoveryCodesAvailable: true });
      posted.push(JSON.parse(String(init?.body)).code);
      return { ok: false, status: 400, json: async () => ({ error: 'wrong_code' }) } as any;
    });
    const el = document.createElement('login-totp-page') as HTMLElement & Record<string, any>;
    el.i18nStore = { t: (k: string) => k, addEventListener() {}, removeEventListener() {} };
    document.body.appendChild(el);
    await vi.waitFor(() => expect((globalThis.fetch as any).mock.calls.length).toBeGreaterThan(0));
    await new Promise((r) => setTimeout(r, 0));
    await el.updateComplete;
    return el;
  }

  it("asks for the app's code in the boxes, through the one input the label names", async () => {
    const el = await page();
    const boxes = el.shadowRoot!.querySelector('alps-code-cells') as AlpsCodeCells;
    const inputs = el.shadowRoot!.querySelectorAll('input');
    expect(inputs).toHaveLength(1);
    expect(inputs[0].parentElement).toBe(boxes);
    expect(inputs[0].id).toBe('second-factor-code');
    expect(inputs[0].autocomplete).toBe('one-time-code');
    expect(inputs[0].inputMode).toBe('numeric');
    expect(el.shadowRoot!.querySelector('label')!.htmlFor).toBe('second-factor-code');
  });

  it('gives a pasted code at once, and empties the boxes when it is refused', async () => {
    const posted: unknown[] = [];
    const el = await page(posted);
    const boxes = el.shadowRoot!.querySelector('alps-code-cells') as AlpsCodeCells;
    const input = el.shadowRoot!.querySelector('input')!;
    input.value = '493817';
    input.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    await vi.waitFor(() => expect(posted).toEqual(['493817']));
    await vi.waitFor(async () => {
      await el.updateComplete;
      await boxes.updateComplete;
      expect(shown(boxes)).toEqual(['', '', '', '', '', '']);
    });
    expect(boxes.hasAttribute('invalid')).toBe(true);
  });

  it('sends the cleaned code once composition ends with trailing non-digits', async () => {
    const posted: unknown[] = [];
    const el = await page(posted);
    const input = el.shadowRoot!.querySelector('input')!;
    input.value = '493817x';
    input.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true, isComposing: true }));
    await el.updateComplete;
    expect(posted).toEqual([]);
    input.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, composed: true }));
    await vi.waitFor(() => expect(posted).toEqual(['493817']));
  });

  it('asks for a recovery code in a plain field: it is no six digits', async () => {
    const el = await page();
    el.mode = 'recovery';
    await el.updateComplete;
    expect(el.shadowRoot!.querySelector('alps-code-cells')).toBeNull();
    const input = el.shadowRoot!.querySelector('input')!;
    expect(input.id).toBe('second-factor-code');
    expect(input.classList.contains('field')).toBe(true);
  });
});
