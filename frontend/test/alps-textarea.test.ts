/**
 * alps-textarea, the shared field for text of more than one line.
 *
 * Each text box (a signature, a contact's notes and key, an event's
 * description, a task's notes, an auto-reply, a prompt's long answer) was a
 * native <textarea> with a style of its own, and each looked a little
 * different from the fields beside it. alps-textarea looks and behaves as
 * alps-input does.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, mount, record, shadow, update } from './helpers/dom';
import { deepActiveElement } from '../src/utils/active-element';
import { fieldStyles } from '../src/utils/field-styles';
import { AlpsInput } from '../src/components/alps-input';
import { AlpsTextarea } from '../src/components/alps-textarea';

type El = HTMLElement & Record<string, any>;

afterEach(cleanup);

/** Types into a field inside a shadow root, as a browser does. */
function type(field: HTMLInputElement | HTMLTextAreaElement, value: string) {
  field.value = value;
  field.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
}

describe('alps-textarea', () => {
  it('says each key as `input`, and `change` once the value is committed', async () => {
    const el = await mount<El>('alps-textarea', { label: 'Notes', value: 'First' });
    const box = shadow<HTMLTextAreaElement>(el, 'textarea');
    expect(box.value).toBe('First');
    expect(box.getAttribute('aria-label')).toBe('Notes');
    expect(box.dir).toBe('auto');
    const inputs = record(el, 'input');
    const changes = record(el, 'change');
    type(box, 'First line\nSecond line');
    expect(el.value).toBe('First line\nSecond line');
    expect([inputs.length, changes.length]).toEqual([1, 0]);
    box.dispatchEvent(new Event('change'));
    expect([inputs.length, changes.length]).toEqual([1, 1]);
  });

  it('sets a key block as code: left to right, and not spell-checked', async () => {
    const el = await mount<El>('alps-textarea', { code: true, inputDir: 'ltr' });
    const box = shadow<HTMLTextAreaElement>(el, 'textarea');
    expect(el.hasAttribute('code')).toBe(true);
    expect([box.dir, box.getAttribute('spellcheck')]).toEqual(['ltr', 'false']);
  });

  it('is required, read only and disabled as its textarea', async () => {
    const el = await mount<El>('alps-textarea', { required: true });
    const box = shadow<HTMLTextAreaElement>(el, 'textarea');
    expect(el.checkValidity()).toBe(false);
    type(box, 'Something');
    expect(el.checkValidity()).toBe(true);
    await update(el, { readOnly: true });
    expect(box.readOnly).toBe(true);
    await update(el, { readOnly: false, disabled: true });
    expect([box.readOnly, box.disabled]).toEqual([false, true]);
  });

  it('shows an error under the box and ties it to the box', async () => {
    const el = await mount<El>('alps-textarea', { errorMessage: 'Too long.' });
    const box = shadow<HTMLTextAreaElement>(el, 'textarea');
    expect(box.getAttribute('aria-invalid')).toBe('true');
    expect(el.shadowRoot!.getElementById(box.getAttribute('aria-describedby')!)?.textContent).toBe('Too long.');
    await update(el, { errorMessage: '' });
    expect(box.getAttribute('aria-invalid')).toBe('false');
    expect(box.hasAttribute('aria-describedby')).toBe(false);
  });

  // A copy of alps-input's rules missed the theme's field tokens added to
  // them later: a theme's 2px edge reached the text fields and not the boxes.
  it("is drawn from the sheet alps-input draws its field from", async () => {
    expect([AlpsTextarea.styles].flat()).toContain(fieldStyles);
    expect([AlpsInput.styles].flat()).toContain(fieldStyles);
    const el = await mount<El>('alps-textarea');
    expect(shadow(el, 'textarea').classList.contains('field')).toBe(true);
    const input = await mount<El>('alps-input');
    expect(shadow(input, 'input').classList.contains('field')).toBe(true);
  });

  it('takes the focus asked for in the update that adds it', async () => {
    const el = document.createElement('alps-textarea') as El;
    document.body.append(el);
    el.focus();
    await el.updateComplete;
    expect(deepActiveElement()).toBe(shadow(el, 'textarea'));
  });
});
