/**
 * A theme may draw its icons from a sprite of its own: the Pixel theme draws
 * them as pixel art. renderIcon() names an icon by its id alone, so every
 * sprite must draw every icon, or that theme shows a blank where the icon
 * belongs. And an icon already on the page follows a change of theme without
 * its component drawing it again.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { render } from 'lit';
import { renderIcon, setIconSet } from '../src/utils/ui';

const ICONS = resolve(dirname(fileURLToPath(import.meta.url)), '../public/assets/icons');

/** A sprite's symbols, by id. */
function symbols(file: string): Map<string, string> {
  const text = readFileSync(resolve(ICONS, file), 'utf8');
  return new Map([...text.matchAll(/<symbol id="([^"]+)"[^>]*>([\s\S]*?)<\/symbol>/g)].map(m => [m[1]!, m[0]]));
}

const address = (host: Element) => host.querySelector('use')!.getAttribute('href');

afterEach(() => setIconSet('default'));

describe('the pixel sprite', () => {
  const standard = symbols('sprite.svg');
  const pixel = symbols('sprite-pixel.svg');

  it('draws every icon the default sprite draws, and no other', () => {
    expect([...pixel.keys()].sort()).toEqual([...standard.keys()].sort());
  });

  it('draws the logos as they are', () => {
    for (const logo of ['edelweiss', 'migadu']) expect(pixel.get(logo)).toBe(standard.get(logo));
  });

  it('draws every other icon on the 24-pixel grid, in the text colour', () => {
    for (const [id, symbol] of pixel) {
      if (id === 'edelweiss' || id === 'migadu') continue;
      expect(symbol, id).toMatch(/^<symbol id="[^"]+" viewBox="0 0 24 24">/);
      expect(symbol, id).toContain('fill="currentColor"');
    }
  });
});

describe('an icon', () => {
  it('is drawn from the default sprite', () => {
    const host = document.createElement('div');
    render(renderIcon('envelope'), host);
    expect(address(host)).toMatch(/^\/assets\/icons\/sprite\.svg(\?[^#]*)?#envelope$/);
  });

  it('is drawn from the set a theme names, and follows a change of set in place', () => {
    const host = document.createElement('div');
    render(renderIcon('envelope'), host);
    const use = host.querySelector('use');

    setIconSet('pixel');
    expect(address(host)).toMatch(/^\/assets\/icons\/sprite-pixel\.svg(\?[^#]*)?#envelope$/);
    expect(host.querySelector('use')).toBe(use);

    const later = document.createElement('div');
    render(renderIcon('trash'), later);
    expect(address(later)).toMatch(/sprite-pixel\.svg(\?[^#]*)?#trash$/);

    setIconSet('default');
    expect(address(host)).toMatch(/\/sprite\.svg(\?[^#]*)?#envelope$/);
    expect(address(later)).toMatch(/\/sprite\.svg(\?[^#]*)?#trash$/);
  });

  it('catches up with a change of set made while it was off the page', () => {
    const host = document.createElement('div');
    const part = render(renderIcon('envelope'), host);
    part.setConnected(false);
    setIconSet('pixel');
    part.setConnected(true);
    expect(address(host)).toMatch(/sprite-pixel\.svg(\?[^#]*)?#envelope$/);
  });
});
