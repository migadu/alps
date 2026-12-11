/**
 * Which style rules reach an element, matched by hand.
 *
 * jsdom does not resolve a shadow root's stylesheet in `getComputedStyle`, so a
 * question about how something is PAINTED has to read the rules itself. jsdom
 * does parse a `<style>` element into a CSSOM, `@supports` and `@media` blocks
 * included, and `Element.matches` answers the selector half.
 *
 * That is not the cascade: no specificity, no inheritance, and every `@media`
 * block counted as if it applied. So the questions these can answer honestly
 * are of the form "does ANY rule that paints X reach this node".
 */

/** Every style rule under `rules`, flattened out of its grouping rules. */
function flatten(rules: CSSRuleList, out: CSSStyleRule[] = []): CSSStyleRule[] {
  for (const rule of Array.from(rules)) {
    if ('selectorText' in rule) out.push(rule as CSSStyleRule);
    const nested = (rule as Partial<CSSGroupingRule>).cssRules;
    if (nested?.length) flatten(nested, out);
  }
  return out;
}

/** CSS text as rules, parsed through a throwaway `<style>` in the document. */
export function rulesOf(cssText: string): CSSStyleRule[] {
  const style = document.createElement('style');
  style.textContent = cssText;
  document.head.append(style);
  try {
    return flatten(style.sheet!.cssRules);
  } finally {
    style.remove();
  }
}

/** False, not a throw, for what jsdom cannot evaluate (`:host`, `::slotted`,
 * pseudo-elements): none of those can match an element inside the shadow root. */
export function ruleMatches(node: Element, rule: CSSStyleRule): boolean {
  try {
    return node.matches(rule.selectorText);
  } catch {
    return false;
  }
}

/** The background a rule sets, shorthand or longhand, or "" for none. */
export function backgroundOf(rule: CSSStyleRule): string {
  return rule.style.getPropertyValue('background') || rule.style.getPropertyValue('background-color');
}

/**
 * Every style rule of `el`'s shadow root.
 *
 * Lit adopts its `static styles` where there is `adoptedStyleSheets`, as in
 * jsdom 31, and appends `<style>` elements where there is not, so both are
 * read. A `<style>` is read from its TEXT, reparsed: jsdom builds no `.sheet`
 * for a `<style>` inside a shadow root. A shadow root with no rules at all
 * throws, so that a "no rule paints this" assertion cannot pass because the
 * rules were never found.
 */
export function shadowRulesOf(el: HTMLElement): CSSStyleRule[] {
  const root = el.shadowRoot;
  const rules = [
    ...(root?.adoptedStyleSheets ?? []).flatMap((sheet) => flatten(sheet.cssRules)),
    ...Array.from(root?.querySelectorAll('style') ?? []).flatMap((style) => rulesOf(style.textContent ?? '')),
  ];
  if (rules.length === 0) throw new Error(`${el.localName} has no style rules in its shadow root`);
  return rules;
}

/** Every background a rule in `el`'s shadow root would give `node`. */
export function backgroundsOf(el: HTMLElement, node: Element): string[] {
  return shadowRulesOf(el)
    .filter((rule) => ruleMatches(node, rule))
    .map(backgroundOf)
    .filter(Boolean);
}

/** Ids, then classes, attributes and pseudo-classes, then types: enough for
 * the selectors of this app's components, not every selector there is. */
function specificity(selector: string): number {
  const s = selector.replace(/::[\w-]+/g, '').replace(/:(?:not|is|has|where)\(/g, ' ').replace(/\)/g, ' ');
  const ids = s.match(/#[\w-]+/g)?.length ?? 0;
  const classes = s.match(/\.[\w-]+|\[[^\]]*\]|:[\w-]+/g)?.length ?? 0;
  const types = s.match(/(?:^|[\s>+~])[a-z][\w-]*/gi)?.length ?? 0;
  return ids * 10_000 + classes * 100 + types;
}

/** A custom property as `node`'s own style, or that of an element above it, sets it. */
function customProperty(node: Element, name: string): string {
  for (let el: Element | null = node; el; el = el.parentElement) {
    const value = (el as HTMLElement).style?.getPropertyValue(name).trim();
    if (value) return value;
  }
  return '';
}

/** `value` with each var() filled in from `node`, or by its fallback. */
function substitute(value: string, node: Element): string {
  let out = value;
  for (let i = 0; i < 8 && out.includes('var('); i++) {
    out = out.replace(/var\(\s*(--[\w-]+)\s*(?:,\s*([^()]*(?:\([^()]*\))?[^()]*))?\)/g,
      (_, name: string, fallback?: string) => customProperty(node, name) || (fallback ?? '').trim());
  }
  return out.trim();
}

/**
 * What `property` comes to on `node`, by the rules of the shadow root it is
 * in: the most specific rule that sets it, the later one on a tie, with each
 * var() taken from the custom properties set on `node` or an element above
 * it, or its fallback. That is how a component paints a value only the page
 * knows, a colour or a position, which it hands over as a custom property.
 *
 * Not the cascade: inheritance, `!important` and an inline declaration of the
 * property itself are left out. A shorthand with a var() in it is not split,
 * so ask for `border`, not `border-color`. Empty when no rule sets it.
 */
export function paintOf(node: Element, property: string): string {
  const root = node.getRootNode();
  if (!(root instanceof ShadowRoot)) throw new Error(`${node.localName} is not in a shadow root`);
  const winner = shadowRulesOf(root.host as HTMLElement)
    .flatMap((rule, order) => {
      const value = rule.style.getPropertyValue(property);
      if (!value) return [];
      return rule.selectorText.split(',').map((s) => s.trim())
        .filter((s) => { try { return node.matches(s); } catch { return false; } })
        .map((s) => ({ value, weight: specificity(s), order }));
    })
    .sort((a, b) => a.weight - b.weight || a.order - b.order)
    .at(-1);
  return winner ? substitute(winner.value, node) : '';
}
