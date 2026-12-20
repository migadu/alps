import { afterEach, expect, it } from 'vitest';
import '../src/components/alps-signature-editor';
import type { AlpsSignatureEditor } from '../src/components/alps-signature-editor';
import type { AlpsTextarea } from '../src/components/alps-textarea';
import { cleanup, mount, record, shadow, text, update } from './helpers/dom';

afterEach(cleanup);

it('edits a signature outside Settings and leaves persistence to its owner', async () => {
  const i18nStore = Object.assign(new EventTarget(), { t: (key: string) => key });
  const editor = await mount<AlpsSignatureEditor>('alps-signature-editor', { i18nStore, value: 'Ada' });
  const edits = record<CustomEvent>(editor, 'signature-input');
  const commits = record(editor, 'signature-blur');
  const field = shadow<AlpsTextarea>(editor, 'alps-textarea');
  await field.updateComplete;
  const input = shadow<HTMLTextAreaElement>(field, 'textarea');
  expect(input.value).toBe('Ada');
  expect(editor.shadowRoot!.querySelector('alps-rich-signature')).toBeNull();

  input.value = 'Ada Lovelace';
  input.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
  expect(edits.map(event => event.detail)).toEqual(['Ada Lovelace']);
  expect(commits).toHaveLength(1);
  await update(editor, { status: 'saved' });
  expect(text(editor, '[role=status]')).toBe('floatingComposer.autosaved');

  input.value = 'a'.repeat(2049);
  input.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
  await editor.updateComplete;
  expect(edits).toHaveLength(1);
  expect(editor.hasUnsavedChanges).toBe(true);
  expect(text(editor, '[role=status]')).toBe('');
  editor.discardUnsavedChanges();
  await editor.updateComplete;
  expect(field.value).toBe('Ada Lovelace');
});
