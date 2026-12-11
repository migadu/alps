/**
 * Every corner is a theme's to shape.
 *
 * A corner written as a length in a component stays that length in every
 * theme: Pixel's square corners and Migadu's tight ones skipped it. Each is
 * drawn from the radius scale in index.css (--radius-xs … --radius-xl) or a
 * family's token (--btn-radius, --pill-radius, --round-radius, …), with the
 * length it had as the fallback. A new one written as a length fails here.
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { readSources } from './helpers/sources';
import { THEME_BUNDLES } from '../src/store/themes';

const INDEX_CSS = resolve(dirname(fileURLToPath(import.meta.url)), '../src/index.css');

/** Every css`` block, style attribute and style object, comments left out. */
function styleText(source: string): string {
  const blocks = [...source.matchAll(/css`([\s\S]*?)`/g)].map((m) => m[1]);
  const inline = [...source.matchAll(/style="([^"]*)"/g)].map((m) => m[1]);
  const objects = [...source.matchAll(/\b(borderRadius|boxShadow):\s*'([^']*)'/g)]
    .map((m) => `${m[1] === 'borderRadius' ? 'border-radius' : 'box-shadow'}: ${m[2]};`);
  return [...blocks, ...inline, ...objects].join('\n').replace(/\/\*[\s\S]*?\*\//g, '');
}

/** The value with each var(), fallback and all, taken out. */
function withoutTokens(value: string): string {
  let previous;
  do {
    previous = value;
    value = value.replace(/var\([^()]*\)/g, '');
  } while (value !== previous);
  return value;
}

const STYLES: Array<[string, string]> = [
  ...Object.entries(readSources()).map(([file, source]): [string, string] => [file, styleText(source)]),
  ['src/index.css', readFileSync(INDEX_CSS, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')],
];

describe('corners', () => {
  it('are drawn from a theme token, or are square', () => {
    const found: string[] = [];
    for (const [file, text] of STYLES) {
      for (const [, property, value] of text.matchAll(/(?<![-\w])(border(?:-[a-z]+)*-radius)\s*:\s*([^;`}]+)/g)) {
        const fixed = withoutTokens(value!).trim();
        if (/^[0\s/]*$/.test(fixed) || fixed === 'inherit') continue;
        found.push(`${file}: ${property}: ${value!.trim()}`);
      }
    }
    expect(found).toEqual([]);
  });

  it('have the radius scale to draw from', () => {
    const root = readFileSync(INDEX_CSS, 'utf8');
    for (const step of ['xs', 'sm', 'md', 'lg', 'xl']) expect(root).toMatch(new RegExp(`--radius-${step}:\\s*\\d+px;`));
  });
});

describe.each(Object.values(THEME_BUNDLES).filter((theme) => theme.id.startsWith('pixel-')))('$name', (theme) => {
  const tokens = theme.tokens!;

  it('squares every corner on the scale, and every circle', () => {
    for (const step of ['xs', 'sm', 'md', 'lg', 'xl']) expect(tokens[`radius-${step}`], step).toBe('0');
    expect(tokens['round-radius']).toBe('0');
  });

  it("cuts a pill's corner pixel away, as a button's", () => {
    expect(tokens['pill-corner-shape']).toBe('notch');
    expect(tokens['pill-radius']).toBe(tokens['btn-radius']);
    expect(tokens['btn-corner-shape']).toBe('notch');
  });
});
