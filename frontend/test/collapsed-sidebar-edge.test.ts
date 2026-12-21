/**
 * The edge beside a collapsed sidebar.
 *
 * A collapsed sidebar draws no line of its own: the pane beside it carries
 * the border and the shadow that part the two. That was written for the
 * message list alone, and in the full layout an open message hides the list
 * and shows the reader in its place, so the sidebar ran into the message with
 * nothing between them. jsdom lays nothing out, so the rule is read here.
 */
import { describe, expect, it } from 'vitest';
import type { CSSResult } from 'lit';
import { MailboxPage } from '../src/pages/mailbox-page';

const cssText = [MailboxPage.styles].flat(Infinity)
  .map((sheet) => (sheet as CSSResult).cssText).join('\n')
  .replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ');

/** The selectors of the rule that draws the edge beside a collapsed sidebar. */
function edgeSelectors(): string[] {
  for (const rule of cssText.matchAll(/([^{}]+)\{([^}]*)\}/g)) {
    const selectors = rule[1]!.split(',').map((s) => s.trim());
    if (selectors.includes('.app-container.collapsed .message-list-pane')
      && rule[2]!.includes('border-inline-start')) return selectors;
  }
  throw new Error('no rule draws the edge beside a collapsed sidebar');
}

describe('the edge beside a collapsed sidebar', () => {
  it('is drawn by the reader when the full layout shows a message', () => {
    expect(edgeSelectors()).toContain('.app-container.collapsed.layout-full.reading .message-reader-pane');
  });
});
