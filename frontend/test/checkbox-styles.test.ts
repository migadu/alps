/**
 * A tick box, the browser's unless a theme draws one.
 *
 * Tick boxes are native inputs in the components that show them, each in a
 * shadow root, where no rule of the page's reaches. A theme that draws its
 * own (Pixel does) reaches them through checkboxStyles, which each of those
 * components composes; one that leaves it out shows the browser's box under
 * that theme, beside drawn ones.
 */
import { describe, expect, it } from 'vitest';
import { readSources } from './helpers/sources';
import { checkboxStyles } from '../src/utils/checkbox-styles';

const SOURCES = readSources();
const SHEET = checkboxStyles.cssText.replace(/\/\*[\s\S]*?\*\//g, '');

describe('a tick box', () => {
  it('is drawn from checkboxStyles in every component that shows one', () => {
    const missing = Object.entries(SOURCES)
      .filter(([file, src]) => file !== 'src/utils/checkbox-styles.ts' && /type=["']?checkbox\b/.test(src))
      .filter(([, src]) => !/static styles = \[[^\]]*\bcheckboxStyles\b/.test(src))
      .map(([file]) => file);
    expect(missing).toEqual([]);
  });

  // A component sizes, places or dims its own boxes, with a class or a
  // type selector; a rule of the sheet with any weight would outrank it.
  it('gives way to a component\'s own rule for its boxes', () => {
    const selectors = [...SHEET.matchAll(/([^{}]+)\{/g)].map((m) => m[1]!.trim()).filter((s) => !s.startsWith('@'));
    expect(selectors.length).toBeGreaterThan(0);
    for (const selector of selectors) expect(selector).toMatch(/^:where\([^]*\)$/);
  });

  it('is the browser\'s, and is drawn only when a theme asks', () => {
    expect(SHEET).toMatch(/appearance:\s*var\(--checkbox-appearance,\s*auto\)/);
    expect(SHEET).toMatch(/inline-size:\s*var\(--checkbox-size,\s*auto\)/);
  });

  // Forced colors drop a drawn box's ground and its tick image, and a
  // ticked box would look as one not ticked.
  it('is the browser\'s again under forced colors', () => {
    expect(SHEET.replace(/\s+/g, ' ')).toMatch(/@media \(forced-colors: active\) \{ :where\(input\[type='checkbox'\]\) \{ appearance: auto; \} \}/);
  });
});
