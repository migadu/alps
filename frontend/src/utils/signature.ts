import { escapeHtml } from './html-sanitizer';

/** One setting, including for conflict resolution. Existing plain signatures
 * stay strings and are never parsed as HTML. */
export type Signature = string | { text: string; html: string };

export const signatureText = (signature: Signature) =>
  typeof signature === 'string' ? signature : signature.text;

export function signatureFrom(record: { signature?: string; signature_html?: string }): Signature {
  const text = typeof record.signature === 'string' ? record.signature : '';
  return typeof record.signature_html === 'string' && record.signature_html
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

/** Only local raster images. The signature editor converts pasted logos
 * to one of these formats, never retaining an external image URL. */
export function signatureImage(src: string): boolean {
  return src.slice(src.indexOf(',') + 1).length % 4 === 0 && /^data:image\/(?:png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(src);
}

/** Only a bounded pixel width survives. The image supplies the aspect ratio. */
export function inlineImageWidth(element: Element, limit = 320): number | null {
  const width = element.getAttribute('width') ?? '';
  return /^[1-9]\d{0,3}$/.test(width) && Number(width) <= limit ? Number(width) : null;
}

/** Neither the account record nor this browser's cache is trusted markup.
 * Read it in an inert template. The editor shows the embedded raster data,
 * while the composer replaces each image with a reference to a MIME part. */
export function signatureMarkup(signature: Signature, imageSource: (src: string) => string = src => src): string {
  const plain = escapeHtml(signatureText(signature)).replace(/\r?\n/g, '<br>');
  if (typeof signature === 'string') return plain;
  const template = document.createElement('template');
  template.innerHTML = signature.html;
  function render(node: Node): string {
    if (node.nodeType === Node.TEXT_NODE) return escapeHtml(node.textContent ?? '');
    if (node.nodeType !== Node.ELEMENT_NODE) return '';
    const element = node as Element;
    const tag = element.localName;
    if (tag === 'img') {
      const src = element.getAttribute('src') ?? '';
      if (!signatureImage(src)) return '';
      const width = inlineImageWidth(element);
      const alt = escapeHtml(element.getAttribute('alt') ?? '');
      return `<img src="${escapeHtml(imageSource(src))}" alt="${alt}"${width ? ` width="${width}"` : ''}>`;
    }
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
