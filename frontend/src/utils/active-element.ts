/**
 * `<input>` types where a space is a CHARACTER. Every other type (radio,
 * checkbox, button, file, the pickers) takes a space as activation, which is why
 * "is it a field" is the wrong question to ask.
 */
const SPACE_IS_TEXT = new Set(['', 'text', 'search', 'url', 'email', 'password', 'tel', 'number']);

/** Whether this element would consume a space bar as typed text. */
export function consumesSpaceAsText(el: Element | null): boolean {
  if (!el) return false;
  if ((el as HTMLElement).isContentEditable) return true;
  const tag = el.tagName;
  if (tag === 'TEXTAREA') return true;
  // A space opens a native select rather than typing into it, but it is still
  // the browser's key to handle.
  if (tag === 'SELECT') return true;
  if (tag === 'INPUT') return SPACE_IS_TEXT.has(((el as HTMLInputElement).type || '').toLowerCase());
  const role = el.getAttribute('role');
  return role === 'textbox' || role === 'searchbox';
}

/**
 * Multi-line text entry, where Enter is a newline and the arrows move between
 * lines. Narrower than consumesSpaceAsText on purpose: a single-line field can
 * give the arrows away to the menu around it.
 */
export function isMultilineTextEntry(el: Element | null): boolean {
  if (!el) return false;
  return el.tagName === 'TEXTAREA' || (el as HTMLElement).isContentEditable;
}

/**
 * Whether a keystroke is the input method's, as the Enter that picks a Chinese
 * or Japanese candidate and the Escape that drops one are. The IME takes it,
 * and a field that acted on it as well submitted, or closed, while its text
 * was still being composed. `isComposing` says so, except in Safari, which
 * ends the composition before the key reaches the page; there the key's code
 * is still 229, the IME's.
 */
export function isComposingKey(e: KeyboardEvent): boolean {
  return e.isComposing || e.keyCode === 229;
}

/** The focused element, looking inside shadow roots. */
export function deepActiveElement(): Element | null {
  let el: Element | null = document.activeElement;
  while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
  return el;
}

/** Whether the focus is in `el`, inside its shadow root and those within it too. */
export function hasFocusWithin(el: Element): boolean {
  for (let node: Node | null = deepActiveElement(); node; node = node instanceof ShadowRoot ? node.host : node.parentNode) {
    if (node === el) return true;
  }
  return false;
}

/**
 * Whether nothing has the focus. The element that had it was removed, or
 * turned off, and the page's body took it, where the next Tab starts again
 * from the top of the page.
 */
export function focusIsLost(): boolean {
  const active = deepActiveElement();
  return !active || active === document.body || active === document.documentElement;
}
