/**
 * Every corner and every soft shadow is a theme's to shape.
 *
 * A corner written as a length in a component stays that length in every
 * theme: Pixel's square corners and Migadu's tight ones skipped it. Each is
 * drawn from the radius scale in index.css (--radius-xs … --radius-xl) or a
 * family's token (--btn-radius, --pill-radius, --round-radius, …), with the
 * length it had as the fallback. A shadow with a blur is drawn from a token
 * too (--raised-shadow, --lift-shadow, --edge-shadow-blur, …), so a theme can
 * make it hard. A new one written out fails here.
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

/**
 * The blur of each shadow in a box-shadow value that is written out, not
 * drawn from a token: a var() is a token, and so is a calc() that reads one.
 */
function literalBlurs(value: string): string[] {
  let v = value;
  let previous;
  do {
    previous = v;
    v = v.replace(/(?:rgba?|hsla?|color-mix)\([^()]*\)/g, 'COLOR')
      .replace(/var\([^()]*\)/g, '@').replace(/calc\([^()]*\)/g, '@');
  } while (v !== previous);
  const blurs: string[] = [];
  for (const shadow of v.split(',')) {
    let parts = shadow.trim().split(/\s+/).filter((p) => p && p !== 'inset' && !/^(COLOR|#[0-9a-f]+|[a-z][a-z-]*)$/i.test(p));
    // Four lengths and a token: the token is the colour.
    if (parts.length === 5) parts = parts[0] === '@' ? parts.slice(1) : parts.slice(0, 4);
    const blur = parts[2];
    if (blur && blur !== '@' && parseFloat(blur) !== 0) blurs.push(blur);
  }
  return blurs;
}

describe('shadows', () => {
  it('with a blur are drawn from a theme token', () => {
    const found: string[] = [];
    for (const [file, text] of STYLES) {
      for (const [, value] of text.matchAll(/(?<![-\w])box-shadow\s*:\s*([^;`}]+)/g)) {
        if (literalBlurs(value!).length) found.push(`${file}: box-shadow: ${value!.trim().replace(/\s+/g, ' ')}`);
      }
    }
    expect(found).toEqual([]);
  });

  it.each([
    ['0 2px 8px rgba(0,0,0,0.05)', ['8px']],
    ['inset rgba(95, 95, 95, 0.1) 0 4px 4px -2px', ['4px']],
    ['rgba(95, 95, 95, 0) var(--sidebar-edge-offset) 0 4px -2px', ['4px']],
    ['var(--edge-shadow-color, rgba(95, 95, 95, 0.1)) calc(-4px * var(--ui-inline-direction, 1)) 0 var(--edge-shadow-blur, 4px) -2px', []],
    ['0 0 0 2px rgba(0, 90, 158, 0.2)', []],
    ['inset 0 0 0 2px currentColor', []],
    ['var(--lift-shadow, 0 1px 3px rgba(0,0,0,0.1))', []],
    ['none', []],
  ])('reads the blur of %s', (value, blurs) => {
    expect(literalBlurs(value)).toEqual(blurs);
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

  it('draws its shadows hard, without blur', () => {
    expect(tokens['edge-shadow-blur']).toBe('0');
    expect(tokens['edge-shadow-color']).toMatch(/^#[0-9a-f]{6}$/);
    for (const key of ['lift-shadow', 'lift-shadow-high']) expect(tokens[key], key).toMatch(/^\d+px \d+px 0 0 #[0-9a-f]{6}$/);
  });
});
