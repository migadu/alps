import { describe, expect, it } from 'vitest';
import config from '../vite.config';

const output = config.build?.rollupOptions?.output;
const manualChunks = !Array.isArray(output) && output?.manualChunks;
if (typeof manualChunks !== 'function') throw new Error('Expected one manual chunk function');
const chunk = manualChunks as (id: string) => string | undefined;

describe('Vite dependency chunks', () => {
  it('assigns each package the same chunk from any checkout directory', () => {
    const packages = {
      'rrule/dist/esm/index.js': 'vendor',
      'lit/index.js': 'lit',
      'lit-element/lit-element.js': 'lit',
      'lit-html/lit-html.js': 'lit',
      '@lit/context/index.js': 'lit',
      '@lit-labs/ssr-dom-shim/index.js': 'lit',
      'openpgp/dist/openpgp.mjs': 'openpgp',
      'prosemirror-model/dist/index.js': 'editor',
      '@tiptap/core/dist/index.js': 'editor',
      'unicode-emoji/unicode-emoji.js': 'emoji',
      'unicode-emoji-picker/index.js': 'emoji',
    };
    for (const [file, expected] of Object.entries(packages)) {
      for (const root of ['/work/alps', '/work/openpgp-prosemirror-lit-unicode-emoji']) {
        expect(chunk(`${root}/frontend/node_modules/${file}`), `${root} ${file}`).toBe(expected);
      }
    }
  });

  it('uses the innermost package directory and accepts Windows separators', () => {
    expect(chunk('C:\\work\\lit\\frontend\\node_modules\\nested\\node_modules\\rrule\\index.js')).toBe('vendor');
    expect(chunk('/work/alps/frontend/node_modules/unrelated/openpgp.js')).toBe('vendor');
    expect(chunk('/work/node_modules-notes/lit/frontend/src/index.ts')).toBeUndefined();
  });
});
