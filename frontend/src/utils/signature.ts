import { escapeHtml } from './html-sanitizer';

/** One setting, including for conflict resolution. Existing plain signatures
 * stay strings and are never parsed as HTML. */
export type Signature = string | { text: string; html: string };

export const signatureText = (signature: Signature) =>
  typeof signature === 'string' ? signature : signature.text;

export function signatureFrom(record: { signature?: string; signature_html?: string }): Signature {
  const text = typeof record.signature === 'string' ? record.signature : '';
  return text && typeof record.signature_html === 'string' && record.signature_html
    ? { text, html: record.signature_html } : text;
}

/** Match Settings.check, including astral characters. */
export function signatureTooLong(signature: Signature): boolean {
  return Array.from(signatureText(signature)).length > 2048
    || (typeof signature !== 'string' && new TextEncoder().encode(signature.html).length > 16384);
}

export function signatureLink(url: string): boolean {
  return /^(?:https?:\/\/|mailto:|tel:)\S+$/i.test(url);
}

/** Neither the account record nor this browser's cache is trusted markup.
 * Read it in an inert template. Rebuild only inline formatting and links,
 * with no styles, images, quote markers or other attributes. */
export function signatureMarkup(signature: Signature): string {
  const plain = escapeHtml(signatureText(signature)).replace(/\r?\n/g, '<br>');
  if (typeof signature === 'string') return plain;
  const template = document.createElement('template');
  template.innerHTML = signature.html;
  function render(node: Node): string {
    if (node.nodeType === Node.TEXT_NODE) return escapeHtml(node.textContent ?? '');
    if (node.nodeType !== Node.ELEMENT_NODE) return '';
    const element = node as Element;
    const tag = element.localName;
    if (tag === 'br') return '<br>';
    if (tag === 'script' || tag === 'style') return '';
    const inner = Array.from(node.childNodes, render).join('');
    if (['strong', 'b', 'em', 'i', 'u', 's'].includes(tag)) return `<${tag}>${inner}</${tag}>`;
    if (tag === 'a') {
      const href = element.getAttribute('href') ?? '';
      if (signatureLink(href)) return `<a href="${escapeHtml(href)}">${inner}</a>`;
    }
    if (tag === 'p' && element.nextSibling) return inner + '<br>';
    return inner;
  }
  return Array.from(template.content.childNodes, render).join('') || plain;
}
