/**
 * One notice. A message the user reads beside the page's own content, such as
 * the sign-in page's error or the passkey page's status, is an alps-banner:
 * a bar across the top of a pane, or `boxed` in the page's flow. The boxes
 * drawn by hand were each tinted their own way, and one rule tinted a box
 * that no template drew.
 */
import { afterEach, describe, expect, it } from 'vitest';
import '../src/components/alps-banner';
import { readSources } from './helpers/sources';
import { cleanup, mount, shadow, waitFor } from './helpers/dom';
import { paintOf } from './helpers/styles';

const sources = readSources();

/** A class that names a notice: `notice`, `error`, `status-box`, `alert`… */
const NOTICE = /(?:^|[-_])(?:notice|alert|warning|success|error|callout|banner|status)(?:$|[-_])/;

/** Each rule's subject classes and whether it gives them a background. */
function tintedNotices(source: string): string[] {
  const found: string[] = [];
  for (const [, selectors, body] of source.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const background = /(?:^|[;\s])background(?:-color)?:\s*([^;]+)/.exec(body)?.[1].trim();
    if (!background || /^(?:transparent|none|inherit|initial)\b/.test(background)) continue;
    for (const selector of selectors.trim().split('\n').pop()!.split(',').map((s) => s.trim())) {
      const subject = selector.split(/[\s>+~]+/).pop() ?? '';
      const classes = (subject.match(/\.[\w-]+/g) ?? []).map((c) => c.slice(1));
      if (classes.some((c) => NOTICE.test(c))) found.push(selector);
    }
  }
  return found;
}

describe('a notice', () => {
  it('is alps-banner: no other stylesheet tints a notice', () => {
    const found = Object.entries(sources).flatMap(([file, source]) =>
      file === 'src/components/alps-banner.ts' ? [] : tintedNotices(source).map((s) => `${file}: ${s}`),
    );
    expect(found).toEqual([]);
  });

  it('is found where a stylesheet tints one', () => {
    expect(tintedNotices('.status.error { background: red; color: white; }')).toEqual(['.status.error']);
    expect(tintedNotices('.card .notice-container { background-color: #eee; }')).toEqual(['.card .notice-container']);
    expect(tintedNotices('.notice { color: grey; }')).toEqual([]);
    expect(tintedNotices('.message-item { background: white; }')).toEqual([]);
  });
});

describe('alps-banner boxed', () => {
  afterEach(cleanup);

  it('is a rounded box whose text wraps', async () => {
    const el = await mount<HTMLElement>('alps-banner', { boxed: true });
    expect(el.hasAttribute('boxed')).toBe(true);
    expect(paintOf(shadow(el, '.banner'), 'border-radius')).toBe('6px');
    expect(paintOf(shadow(el, '.content'), 'white-space')).toBe('normal');
  });

  it('is tinted as its variant', async () => {
    const el = await mount<HTMLElement>('alps-banner', { boxed: true, variant: 'success' });
    expect(paintOf(shadow(el, '.banner'), 'background')).toBe('color-mix(in oklab, #16a34a 12%, transparent)');
    expect(paintOf(shadow(el, '.banner'), 'color')).toBe('#16a34a');
  });

  it('gives the message the room of an action slot that holds nothing', async () => {
    const el = await mount<HTMLElement>('alps-banner', { boxed: true });
    const actions = () => shadow(el, '.actions');
    expect(actions().hidden).toBe(true);
    const button = Object.assign(document.createElement('button'), { slot: 'action', textContent: 'Retry' });
    el.append(button);
    await waitFor(() => actions().hidden === false, 'the action to be shown');
    button.remove();
    await waitFor(() => actions().hidden === true, 'the empty slot to be hidden again');
  });

  it('is a bar when not boxed', async () => {
    const el = await mount<HTMLElement>('alps-banner', { variant: 'success' });
    expect(paintOf(shadow(el, '.banner'), 'border-radius')).toBe('');
    expect(paintOf(shadow(el, '.banner'), 'background')).toBe('color-mix(in oklab, #16a34a 22%, #ffffff)');
  });
});

describe('an alps-banner bar', () => {
  afterEach(cleanup);

  it('is told apart by its tint, with no edge at its side', async () => {
    const variants = ['info', 'privacy', 'encryption', 'warning', 'success', 'error'];
    const tints = new Set<string>();
    for (const variant of variants) {
      const el = await mount<HTMLElement>('alps-banner', { variant });
      const bar = shadow(el, '.banner');
      expect(paintOf(bar, 'border-inline-start'), variant).toBe('');
      const bg = paintOf(bar, 'background');
      if (variant !== 'info') {
        expect(bg, variant).toContain('in oklab');
        expect(bg, variant).not.toContain('in srgb');
      }
      tints.add(bg);
    }
    expect(tints.size).toBe(variants.length);
  });
});
