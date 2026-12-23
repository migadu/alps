import { imageTypes } from './attachment-utils';
import { cleanSignature, hostedImage, inlineImageWidth, MAX_SIGNATURE_SIZE, signatureFromSource, signatureSize } from './signature';

/** The bounds a logo is first shown in. */
const SHOWN = [320, 160] as const;
/** The bounds it is stored in, and can be enlarged to: twice as many pixels
 * keep it sharp on a dense screen. The server holds a message to them too. */
const STORED = [640, 320] as const;

const fit = (width: number, height: number, [w, h]: readonly [number, number]) => Math.min(1, w / width, h / height);

/** Keep the displayed logo within the same bounds as the stored image. */
export function maxLogoWidth(width: number, height: number): number {
  return Math.max(1, Math.min(STORED[0], Math.floor(STORED[1] * width / height)));
}

/** Image handling for the signature editor only. Keep the original out of
 * storage. A signature lives in one IMAP METADATA entry, images included. */
async function scaleLogo(source: File | string, budget: number) {
  const image = new Image();
  const url = typeof source === 'string' ? source : URL.createObjectURL(source);
  try {
    image.src = url;
    await image.decode();
    const w = image.naturalWidth, h = image.naturalHeight;
    if (!w || !h) throw new Error('Signature image has invalid dimensions');
    const shown = Math.max(1, Math.round(w * fit(w, h, SHOWN)));
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d')!;
    // Preserve transparency. Opaque, photographic pictures usually fit at
    // a higher resolution as JPEG. Never stretch a small original.
    for (let scale = fit(w, h, STORED); scale * Math.max(w, h) >= 1; scale *= 0.8) {
      canvas.width = Math.max(1, Math.round(w * scale));
      canvas.height = Math.max(1, Math.round(h * scale));
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      const logo = (src: string) => ({ src, width: canvas.width, shown, maxWidth: maxLogoWidth(canvas.width, canvas.height) });
      const png = canvas.toDataURL('image/png');
      if (png.length <= budget) return logo(png);
      const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      if (!pixels.some((v, i) => i % 4 === 3 && v !== 255)) {
        // Shown at half its pixels, a picture hides what compression does to
        // it better than it hides missing ones.
        for (const quality of [0.9, 0.8, 0.7, 0.6]) {
          const jpeg = canvas.toDataURL('image/jpeg', quality);
          if (jpeg.length <= budget) return logo(jpeg);
        }
      }
      if (Math.max(canvas.width, canvas.height) <= 48) break;
    }
    throw new Error('Signature image exceeds the available space');
  } finally {
    if (typeof source !== 'string') URL.revokeObjectURL(url);
  }
}

const embedded = (src: string) => {
  const header = src.slice(0, src.indexOf(',')).toLowerCase();
  return imageTypes.some(type => header === 'data:' + type + ';base64');
};

/** What each of `count` images may take beside the `used` bytes of the
 * signature, with some space left to go on writing it. */
const imageBudget = (count: number, used: number) =>
  Math.floor(Math.max(2048, Math.min(48 * 1024, MAX_SIGNATURE_SIZE - 4096 - used)) / count);

/** The images embedded in a signature's source, each as it is written there. */
export function embeddedImages(html: string): string[] {
  const template = document.createElement('template');
  template.innerHTML = html;
  const sources = [...template.content.querySelectorAll('img')].map(img => img.getAttribute('src') ?? '');
  return [...new Set(sources.filter(embedded))];
}

/** Each image of a source, scaled as a pasted logo is. One that is no image
 * maps to null. `used` is what the signature takes beside this source. */
export async function scaleEmbedded(html: string, images: string[], used = 0): Promise<Map<string, string | null>> {
  const rest = images.reduce((left, src) => left.split(src).join(''), html);
  const budget = imageBudget(images.length, used + signatureSize(signatureFromSource(rest)));
  const scaled = new Map<string, string | null>();
  for (const src of images) scaled.set(src, await scaleLogo(src, budget).then(logo => logo.src, () => null));
  return scaled;
}

/** The text of an HTML file, in the encoding its BOM or meta tag names. Word
 * and Outlook write a signature in the encoding of the system they run on, or
 * in UTF-16. */
export async function readHtmlFile(file: File): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let charset: string | undefined;
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    charset = 'utf-8';
  } else if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    charset = 'utf-16le';
  } else if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    charset = 'utf-16be';
  } else {
    charset = /charset\s*=\s*["']?\s*([\w-]+)/i.exec(new TextDecoder('latin1').decode(bytes.subarray(0, 4096)))?.[1];
  }
  try {
    return new TextDecoder(charset ?? 'utf-8').decode(bytes);
  } catch {
    return new TextDecoder().decode(bytes);
  }
}

export const HTML_FILES = '.html,.htm,text/html';

/** The source in an HTML file, without its head and stylesheets. An image it
 * names on the user's disk stays, for the editor to say it is left out. */
export const signatureFile = async (file: File) => cleanSignature(await readHtmlFile(file), src => src || null);

export interface SignaturePaste {
  /** Whether it holds a table or an image on the web, which only the source keeps. */
  layout: boolean;
  /** The markup, once its images are scaled; none when it came with no image to scale. */
  scaled?: Promise<string>;
}

/** Clipboard data must be read before the paste handler returns. A browser
 * can supply the same image as a file and HTML. Replace the image in place
 * so a copied signature keeps its surrounding text and links. An image on the
 * web keeps its address and is never fetched here. One the clipboard names
 * without its bytes, as a path on the user's disk, is for the editor to leave
 * out. `used` is the size of the signature it goes into. */
export function signaturePaste(html: string, files: File[], used: number): SignaturePaste {
  const template = document.createElement('template');
  template.innerHTML = html;
  const images: [HTMLImageElement, File | string][] = [];
  const local = files.filter(file => imageTypes.includes(file.type));
  let hosted = false;
  for (const img of template.content.querySelectorAll('img')) {
    const src = img.getAttribute('src') ?? '';
    const source = local.shift() ?? (embedded(src) ? src : null);
    if (source) images.push([img, source]);
    else if (hostedImage(src)) hosted = true;
  }
  for (const file of local) {
    const img = document.createElement('img');
    template.content.append(img);
    images.push([img, file]);
  }
  const layout = hosted || !!template.content.querySelector('table');
  if (!images.length) return { layout };
  return { layout, scaled: (async () => {
    const budget = imageBudget(images.length, used);
    for (const [img, source] of images) {
      img.removeAttribute('srcset');
      const { src, width, shown, maxWidth } = await scaleLogo(source, budget);
      img.src = src;
      // The source keeps a size the layout gives in any form, as in percent.
      if (layout && ['width', 'height'].some(side => img.getAttribute(side) || img.style.getPropertyValue(side))) continue;
      const given = inlineImageWidth(img);
      if (given) img.width = Math.min(given, maxWidth);
      else if (width > shown) img.width = shown;
    }
    return template.innerHTML;
  })() };
}
