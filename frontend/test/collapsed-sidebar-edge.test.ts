/**
 * The edge beside a collapsed sidebar.
 *
 * A collapsed sidebar draws no line of its own: the main view beside it carries
 * the border and the shadow that part the two across every layout (vertical,
 * horizontal and full, whether listing or reading). jsdom lays nothing out, so
 * the rule is read here.
 */
import { describe, expect, it } from 'vitest';
import type { CSSResult } from 'lit';
import { MailboxPage } from '../src/pages/mailbox-page';

const cssText = [MailboxPage.styles].flat(Infinity)
  .map((sheet) => (sheet as CSSResult).cssText).join('\n')
  .replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ');

/** The declarations of the rule that draws the edge beside a collapsed sidebar. */
function edgeDeclarations(selector: string): string {
  for (const rule of cssText.matchAll(/([^{}]+)\{([^}]*)\}/g)) {
    const selectors = rule[1]!.split(',').map((s) => s.trim());
    if (selectors.includes(selector) && rule[2]!.includes('border-inline-start')) {
      return rule[2]!;
    }
  }
  throw new Error(`no rule draws the edge for ${selector}`);
}

describe('the edge beside a collapsed sidebar', () => {
  it('is drawn by .main-view across every layout', () => {
    const declarations = edgeDeclarations('.app-container.collapsed .main-view');
    expect(declarations).toContain('border-inline-start');
    expect(declarations).toContain('box-shadow');
    expect(declarations).toMatch(/position:\s*relative/);
    expect(declarations).toMatch(/z-index:\s*25/);
  });
});
