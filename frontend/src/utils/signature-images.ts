import { imageTypes } from './attachment-utils';
import { inlineImageWidth } from './signature';

/** Keep the displayed logo within the same bounds as the stored image. */
export function maxLogoWidth(width: number, height: number): number {
  return Math.max(1, Math.min(320, Math.floor(160 * width / height)));
}

/** Image handling for the signature editor only. Keep the original out of
 * storage. Signatures live in one small IMAP setting with the other fields. */
async function scaleLogo(source: File | string, budget: number) {
  const image = new Image();
  const url = typeof source === 'string' ? source : URL.createObjectURL(source);
  try {
    image.src = url;
    await image.decode();
    const w = image.naturalWidth, h = image.naturalHeight;
    if (!w || !h) throw new Error('Signature image has invalid dimensions');
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d')!;
    // Preserve transparency. Opaque, photographic pictures usually fit at
    // a higher resolution as JPEG. Never stretch a small original.
    for (let scale = Math.min(1, 320 / w, 160 / h); scale * Math.max(w, h) >= 1; scale *= 0.8) {
      canvas.width = Math.max(1, Math.round(w * scale));
      canvas.height = Math.max(1, Math.round(h * scale));
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      const maxWidth = maxLogoWidth(canvas.width, canvas.height);
      const png = canvas.toDataURL('image/png');
      if (png.length <= budget) return { src: png, maxWidth };
      const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      if (!pixels.some((v, i) => i % 4 === 3 && v !== 255)) {
        const jpeg = canvas.toDataURL('image/jpeg', 0.9);
        if (jpeg.length <= budget) return { src: jpeg, maxWidth };
      }
      if (Math.max(canvas.width, canvas.height) <= 48) break;
    }
    throw new Error('Signature image exceeds the available space');
  } finally {
    if (typeof source !== 'string') URL.revokeObjectURL(url);
  }
}

/** Clipboard data must be read before the paste handler returns. A browser
 * can supply the same image as a file and HTML. Replace the image in place
 * so a copied signature keeps its surrounding text and links. Never fetch
 * external images, including those the clipboard names without their bytes. */
export function signaturePaste(html: string, files: File[]): Promise<string> | undefined {
  const template = document.createElement('template');
  template.innerHTML = html;
  const images: [HTMLImageElement, File | string][] = [];
  const local = files.filter(file => imageTypes.includes(file.type));
  for (const img of template.content.querySelectorAll('img')) {
    const src = img.getAttribute('src') ?? '';
    const header = src.slice(0, src.indexOf(',')).toLowerCase();
    const source = local.shift() ?? (imageTypes.some(type => header === 'data:' + type + ';base64') ? src : null);
    if (source) images.push([img, source]);
    else img.remove();
  }
  for (const file of local) {
    const img = document.createElement('img');
    template.content.append(img);
    images.push([img, file]);
  }
  if (!images.length) return;
  return (async () => {
    // Leave space for the rest of the signature inside its 16 KiB limit.
    const budget = Math.floor(12288 / images.length);
    for (const [img, source] of images) {
      img.removeAttribute('srcset');
      const { src, maxWidth } = await scaleLogo(source, budget);
      img.src = src;
      const width = inlineImageWidth(img);
      if (width) img.width = Math.min(width, maxWidth);
    }
    return template.innerHTML;
  })();
}
