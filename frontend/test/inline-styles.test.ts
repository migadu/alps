/**
 * The look of the app is in its stylesheets. A template's style attribute
 * only hands a stylesheet what it cannot know ahead: a calendar's colour, an
 * event's hours, a width someone dragged. So it sets custom properties and
 * nothing else, and one that is always the same goes in the stylesheet too.
 *
 * What is left is listed with its reason; a style attribute anywhere else
 * fails here, and its rule moves to the component's stylesheet.
 */
import { describe, expect, it } from 'vitest';
import { readSources } from './helpers/sources';

/** file → why its style attributes are not the page's. */
const ALLOWED: Record<string, string> = {
  'src/utils/mailto.ts': 'HTML for a message, which carries no stylesheet with it',
  'src/utils/email-quote.ts': 'the same, for the quote in a reply',
  'src/utils/ui.ts': 'an icon is drawn in every shadow root, and no one stylesheet reaches them all',
};

/** The text of each style attribute in `source`: to its closing quote, or the brace that ends `${…}`. */
function styleAttributes(source: string): string[] {
  const out: string[] = [];
  for (const match of source.matchAll(/\sstyle=/g)) {
    let i = match.index! + match[0].length;
    const quote = source[i] === '"' || source[i] === "'" ? source[i++] : '';
    let depth = 0;
    let value = '';
    for (; i < source.length; i++) {
      const c = source[i];
      if (depth === 0 && (quote ? c === quote : /[\s>]/.test(c))) break;
      if (c === '{') depth++;
      if (c === '}') depth--;
      value += c;
    }
    out.push(value);
  }
  return out;
}

/** The property each declaration in a style attribute sets. A ternary's
 * colon has a space before it, a declaration's does not. */
function properties(value: string): string[] {
  return [...value.matchAll(/(?:^|[\s;"'`{])(-{0,2}[a-zA-Z][\w-]*):/g)].map((m) => m[1]);
}

const sources = readSources();

describe('style attributes', () => {
  it('set only custom properties', () => {
    const found: string[] = [];
    for (const [file, source] of Object.entries(sources)) {
      if (file in ALLOWED) continue;
      for (const value of styleAttributes(source)) {
        for (const property of properties(value)) {
          if (!property.startsWith('--')) found.push(`${file}: ${property} in style=${value}`);
        }
      }
    }
    expect(found).toEqual([]);
  });

  it('carry a value from the page, not one the stylesheet could hold', () => {
    const found = Object.entries(sources)
      .filter(([file]) => !(file in ALLOWED))
      .flatMap(([file, source]) => styleAttributes(source).filter((value) => !value.includes('${')).map((value) => `${file}: style=${value}`));
    expect(found).toEqual([]);
  });

  it('are not built with styleMap, which sets any property', () => {
    expect(Object.keys(sources).filter((file) => /\bstyleMap\(/.test(sources[file]))).toEqual([]);
  });

  it.each(Object.keys(ALLOWED))('are still written in %s, as its entry says', (file) => {
    expect(styleAttributes(sources[file] ?? '')).not.toEqual([]);
  });

  it('are found however they are written', () => {
    const found = (source: string) => styleAttributes(source).flatMap(properties);
    expect(found('<div style="width: ${w}px; --x: 1">')).toEqual(['width', '--x']);
    expect(found("<div style=${on ? 'cursor: pointer;' : nothing}>")).toEqual(['cursor']);
    expect(found('<b style=${c ? `background-color: ${c}; color: ${t(c)}` : nothing} title=${x}>')).toEqual(['background-color', 'color']);
    expect(found('<i style="${a ? `--event-color: ${a}` : \'\'}" @click=${(e: Event) => go(e)}>')).toEqual(['--event-color']);
  });
});
