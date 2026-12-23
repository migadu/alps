import { escapeHtml, sanitizeQuotedHTML } from './html-sanitizer';

/** One setting, including for conflict resolution. Existing plain signatures
 * stay strings and are never parsed as HTML. */
export type Signature = string | { text: string; html: string };

export const signatureText = (signature: Signature) =>
  typeof signature === 'string' ? signature : signature.text;

/** By content: one read back from the server is a new object each time. */
export const sameSignature = (a: Signature, b: Signature) =>
  signatureText(a) === signatureText(b) && (typeof a === 'string' ? '' : a.html) === (typeof b === 'string' ? '' : b.html);

export function signatureFrom(record: { signature?: string; signature_html?: string }): Signature {
  const text = typeof record.signature === 'string' ? record.signature : '';
  return typeof record.signature_html === 'string' && record.signature_html
    ? { text, html: record.signature_html } : text;
}

/** The most a formatted signature takes as the server stores it (maxSignatureEntry). */
export const MAX_SIGNATURE_SIZE = 60 * 1024;

/** Its size there, as JSON written by Go: each of these characters takes six bytes. */
export function signatureSize(signature: Signature): number {
  const stored = JSON.stringify({ text: signatureText(signature), html: typeof signature === 'string' ? '' : signature.html });
  return new TextEncoder().encode(stored.replace(/[<>&\u2028\u2029]/g, '\\u0000')).length;
}

/** What the server would refuse. The text is counted as Settings.check does, astral characters included. */
export function signatureTooLong(signature: Signature): boolean {
  return Array.from(signatureText(signature)).length > 2048
    || (typeof signature !== 'string' && signatureSize(signature) > MAX_SIGNATURE_SIZE);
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
export function inlineImageWidth(element: Element, limit = 640): number | null {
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

/** Marks a signature the composer holds as one block, as QUOTE_ATTRIBUTE marks a quote. */
export const SIGNATURE_ATTRIBUTE = 'data-alps-signature';

/** An image the recipient's client loads from the web. */
export const hostedImage = (src: string) => /^https?:\/\/\S/i.test(src);

/** What the rich text editor writes. The other attributes of a link are ones
 * it once kept from a paste, and change nothing in a message. */
const RICH_ATTRIBUTES: Record<string, string[]> = {
  p: [], br: [], strong: [], b: [], em: [], i: [], u: [], s: [],
  a: ['href', 'target', 'rel', 'class'], img: ['src', 'alt', 'width'],
};

/**
 * Whether the markup holds anything the rich text editor cannot: a table, a
 * style, an image on the web. Such a signature is edited as its source, and
 * the composer keeps it whole. Read off the markup rather than recorded beside
 * it, so the account's record needs no field for it.
 */
export function signatureHasLayout(html: string): boolean {
  const template = document.createElement('template');
  template.innerHTML = html;
  return [...template.content.querySelectorAll('*')].some(el => {
    const allowed = RICH_ATTRIBUTES[el.localName];
    return !allowed || [...el.attributes].some(attr => !allowed.includes(attr.name))
      || (el.localName === 'img' && !signatureImage(el.getAttribute('src') ?? ''));
  });
}

/**
 * The markup of a signature with its layout, without what runs or restyles the
 * message around it: a quoted original is cleaned the same way. `image` gives
 * the source each image goes out with, or null to leave the image out.
 */
export function cleanSignature(html: string, image: (src: string) => string | null): string {
  const body = new DOMParser().parseFromString(sanitizeQuotedHTML(html), 'text/html').body;
  for (const img of body.querySelectorAll('img')) {
    img.removeAttribute('srcset');
    const src = image((img.getAttribute('src') ?? '').trim());
    if (src) img.setAttribute('src', src);
    else img.remove();
  }
  // The composer reads its own marks back from a saved draft. Copied in with
  // a signature, one would make a block of its own inside this one.
  for (const el of body.querySelectorAll('*')) {
    for (const { name } of [...el.attributes]) if (name.startsWith('data-alps-')) el.removeAttribute(name);
  }
  return body.innerHTML.trim();
}

const LINE_TAGS = new Set([
  'p', 'div', 'table', 'tr', 'ul', 'ol', 'li', 'hr', 'pre', 'blockquote', 'center', 'address',
  'section', 'article', 'header', 'footer', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
]);

/**
 * A signature's text, line by line as it is laid out. A line break in the
 * source is a space, and the cells of a row share a line unless one of them
 * has several of its own.
 */
export function signatureTextOf(html: string): string {
  const tidy = (text: string) => text.split('\n').map(line => line.replace(/[^\S\n]+/g, ' ').trim()).filter(Boolean).join('\n');
  function read(node: Node): string {
    if (node.nodeType === Node.TEXT_NODE) return (node.textContent ?? '').replace(/\s+/g, ' ');
    if (node.nodeType !== Node.ELEMENT_NODE) return '';
    const tag = (node as Element).localName;
    if (tag === 'br') return '\n';
    if (tag === 'tr') {
      const cells = Array.from(node.childNodes, child => tidy(read(child))).filter(Boolean);
      return '\n' + cells.join(cells.some(cell => cell.includes('\n')) ? '\n' : ' ') + '\n';
    }
    const inner = Array.from(node.childNodes, read).join('');
    return LINE_TAGS.has(tag) ? '\n' + inner + '\n' : inner;
  }
  return tidy(read(new DOMParser().parseFromString(html, 'text/html').body));
}

/** The signature a cleaned source stands for: none when nothing in it shows. */
export function signatureFromSource(html: string): Signature {
  const text = signatureTextOf(html);
  return text || /<(?:img|hr|svg)\b/i.test(html) ? { text, html } : '';
}

/** Text that is the source of a signature, as copied from a file or a signature generator. */
export const looksLikeSource = (text: string) =>
  /^\s*<(?:!--|(?:!doctype|html|head|meta|style|body|table|div|p|span|a|img|font|center|b|strong)\b[^>]*>)/i.test(text) && />\s*$/.test(text);
