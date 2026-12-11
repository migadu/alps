/**
 * One spinner. Work under way shows alps-loader, the turning edelweiss: in a
 * page, a dialog, the account-switch overlay, and a busy alps-button alike.
 * The ones drawn by hand turned at paces of their own, and outlived the
 * markup they were for: six stylesheets kept a spinner that nothing drew.
 *
 * alps-icon-btn is the other thing that turns: a refresh button turns its own
 * icon while it works, and the page waits for the turn to end.
 */
import { describe, expect, it } from 'vitest';
import { readSources } from './helpers/sources';

/** file → what it turns. */
const TURNS: Record<string, string> = {
  'src/components/alps-loader.ts': 'the spinner',
  'src/components/alps-icon-btn.ts': 'the icon of a button at work, such as Refresh',
};

const ENDLESS = /animation:[^;"`]*\binfinite\b/g;

const sources = readSources();

describe('a spinner', () => {
  it('is alps-loader', () => {
    const found = Object.entries(sources).flatMap(([file, source]) =>
      file in TURNS ? [] : [...source.matchAll(ENDLESS)].map((m) => `${file}: ${m[0]}`),
    );
    expect(found).toEqual([]);
  });

  it.each(Object.keys(TURNS))('still turns in %s', (file) => {
    expect(sources[file]).toMatch(ENDLESS);
  });
});

describe('a loading state', () => {
  /** A dictionary text that says something is loading, drawn as an element's whole content. */
  const BARE = /<([a-z][\w-]*)[^<>]*>\s*\$\{[^{}]*\bt\(\s*'[\w.]*\.loading\w*'\s*\)[^{}]*\}\s*<\/\1>/g;

  it('shows alps-loader, with the text beside it, rather than the text alone', () => {
    const found = Object.entries(sources).flatMap(([file, source]) =>
      [...source.matchAll(BARE)].map((m) => `${file}: ${m[0]}`),
    );
    expect(found).toEqual([]);
  });

  it('is found where it is written as text alone', () => {
    const bare = new RegExp(BARE.source);
    expect('<div>${this.i18nStore?.t(\'settings.loading\')}</div>').toMatch(bare);
    expect('<p role="status">${t(\'calendar.loadingEventLink\')}</p>').toMatch(bare);
    expect('<alps-loader .text=${t(\'settings.loading\')}></alps-loader>').not.toMatch(bare);
  });
});

describe('keyframes', () => {
  it('are each run by an animation beside them', () => {
    const unused = Object.entries(sources).flatMap(([file, source]) =>
      [...source.matchAll(/@keyframes\s+([\w-]+)\s*\{/g)]
        .map((m) => m[1])
        .filter((name) => !new RegExp(`animation(?:-name)?:[^;]*\\b${name}\\b`).test(source))
        .map((name) => `${file}: @keyframes ${name}`),
    );
    expect(unused).toEqual([]);
  });

  it('are found, so an empty list cannot pass', () => {
    const all = Object.values(sources).flatMap((source) => [...source.matchAll(/@keyframes\s+([\w-]+)\s*\{/g)]);
    expect(all.length).toBeGreaterThanOrEqual(3);
  });
});
