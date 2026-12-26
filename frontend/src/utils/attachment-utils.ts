import { cidReferencesOf } from './html-sanitizer';
import { Logger } from './logger';

export const imageTypes = ['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/avif', 'image/bmp'];

export function clipboardImages(data: DataTransfer | null): File[] {
  const raw = Array.from(data?.files || []);
  const candidates = raw.length
    ? raw
    : Array.from(data?.items || [])
        .filter(item => item.kind === 'file')
        .map(item => item.getAsFile())
        .filter((file): file is File => !!file);
  return candidates.filter(f => imageTypes.includes(f.type));
}

/** The English fallback for the over-budget refusal, used when a caller has no
 * translation to hand. */
const DEFAULT_TOO_LARGE = 'Attachments exceed the maximum allowed size.';
export interface Attachment {
  uuid?: string;
  partPath?: string;
  filename: string;
  size: number;
  /** A part of the body's markup, not of the attachment tray: it is sent, which
   * is what makes the quote's `cid:` reference resolve, and shown as no chip. */
  inline?: boolean;
  uploading?: boolean;
  progress?: number;
  _tempId?: string; // used to identify the attachment during upload
}

const activeUploads = new Map<string, XMLHttpRequest>();

/**
 * An id for one in-flight upload.
 *
 * `activeUploads` is a module-level map shared by every open composer, so a
 * collision aborts somebody else's upload. The previous
 * `Math.random().toString(36).substring(2, 15)` was generated in a tight loop —
 * once per file in a multi-file selection — which is exactly where a
 * same-millisecond collision is least unlikely.
 */
export function newAttachmentId(): string {
  return (
    globalThis.crypto?.randomUUID?.() ??
    `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`
  );
}

export function abortUpload(tempId: string) {
  const xhr = activeUploads.get(tempId);
  if (xhr) {
    xhr.abort();
    activeUploads.delete(tempId);
  }
}

/**
 * Cancels every in-flight upload among `attachments` — for a composer that is
 * going away whole (discarded, or signed out from under).
 *
 * Without this, an upload still streaming when the session ends finishes into a
 * composer that no longer exists, and deposits its bytes in a server-side
 * session that is being torn down.
 */
export function abortUploads(attachments: Attachment[]): void {
  for (const att of attachments) {
    if (att.uploading && att._tempId) abortUpload(att._tempId);
  }
}

export async function deleteAttachment(uuid: string) {
  try {
    await fetch(`/attachments/${uuid}`, {
      method: 'DELETE', headers: { 'X-Requested-With': 'XMLHttpRequest' }
    });
  } catch (err) {
    Logger.error('Failed to delete attachment from server:', err);
  }
}

/** Asks for files of the types `accept` names. `use` is not called when the dialog is cancelled. */
export function pickFiles(accept: string, use: (files: File[]) => void) {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = accept;
  input.onchange = () => {
    const files = Array.from(input.files ?? []);
    if (files.length) use(files);
  };
  input.click();
}

export function handleAttachClick(
  composerId: string,
  maxBytes: number,
  currentBytes: number,
  onFileAdded: (tempId: string, file: File) => void,
  onProgress: (tempId: string, progress: number) => void,
  onComplete: (tempId: string, uuids: string[]) => void,
  onError: (tempId: string, err: any) => void,
  refusal?: string
) {
  const input = document.createElement('input');
  input.type = 'file';
  input.multiple = true;

  input.onchange = (e: Event) => {
    const files = Array.from((e.target as HTMLInputElement).files || []);
    if (files.length === 0) return;

    uploadFiles(files, composerId, maxBytes, currentBytes, onFileAdded, onProgress, onComplete, onError, refusal);
  };

  input.click();
}

export function uploadFiles(
  files: File[],
  composerId: string,
  maxBytes: number,
  currentBytes: number,
  onFileAdded: (tempId: string, file: File) => void,
  onProgress: (tempId: string, progress: number) => void,
  onComplete: (tempId: string, uuids: string[]) => void,
  onError: (tempId: string, err: any) => void,
  /** The translated over-budget message. Passed in because this module is not a
   * component and cannot reach the i18n store, which alps provides through Lit
   * context rather than as a singleton. */
  refusal?: string
) {
  let incomingBytes = 0;
  for (const file of files) {
    incomingBytes += file.size;
  }

  if (maxBytes >= 0 && (currentBytes + incomingBytes) > maxBytes) {
    // Translated, like every other message this app shows. This one was an
    // English string literal in a UI that ships eight locales.
    window.dispatchEvent(new CustomEvent('show-toast', {
      detail: {
        message: refusal || DEFAULT_TOO_LARGE,
        type: 'error',
        duration: 5000
      }
    }));
    return; // Abort upload of all these files
  }

  for (const file of files) {
    const tempId = newAttachmentId();
    onFileAdded(tempId, file);

    const formData = new FormData();
    formData.append('attachments', file);

    const xhr = new XMLHttpRequest();
    activeUploads.set(tempId, xhr);
    xhr.open('POST', `/attachments?composer_id=${encodeURIComponent(composerId)}`, true);

    xhr.setRequestHeader('X-Requested-With', 'XMLHttpRequest');
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        const progress = Math.round((event.loaded / event.total) * 100);
        onProgress(tempId, progress);
      }
    };

    xhr.onload = () => {
      activeUploads.delete(tempId);
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const data = JSON.parse(xhr.responseText);
          const uuids = Array.isArray(data) ? data : (data.uuids || []);
          if (uuids.length > 0) {
            onComplete(tempId, uuids);
          } else {
            onError(tempId, new Error('No UUID returned from server'));
          }
        } catch (err) {
          onError(tempId, err);
        }
      } else {
        try {
          const errorData = JSON.parse(xhr.responseText);
          onError(tempId, new Error(errorData.error || 'Unknown error'));
        } catch (e) {
          onError(tempId, new Error('Upload failed with status ' + xhr.status));
        }
      }
    };

    xhr.onerror = () => {
      activeUploads.delete(tempId);
      onError(tempId, new Error('Network error during upload'));
    };

    xhr.onabort = () => {
      activeUploads.delete(tempId);
      // Do not trigger onError if user aborted explicitly
    };

    xhr.send(formData);
  }
}

/** Uploads a file the composer lists already, and answers the server's id for it. */
export function uploadFile(file: File, composerId: string): Promise<string> {
  return new Promise((resolve, reject) => uploadFiles(
    [file], composerId, -1, 0,
    () => {}, () => {}, (_tempId, uuids) => resolve(uuids[0]), (_tempId, error) => reject(error),
  ));
}

/** A part of another message, as a composer names it to the server. */
export interface CarriedPart {
  name: string;
  size: number;
  type: string;
  partPath: string;
  inline?: boolean;
  /** Stable across draft saves, whose part paths are renumbered. */
  contentId?: string;
}

/**
 * The size of the data in a base64 body of `encoded` octets, as the server
 * estimates an attachment's. The encoded size counts the CRLF that ends each
 * line of 76 characters (RFC 2045): counted as data, the line breaks read a
 * file 2.6% larger than it is. Each full line of 78 octets holds one; the last
 * line may end in one or not, and as base64 comes in groups of four
 * characters, the count that leaves a multiple of four is the one that fits.
 * The result is the file's size, or up to two bytes more for padding.
 */
function base64DecodedSize(encoded: number): number {
  let chars = encoded - 2 * Math.floor(encoded / 78);
  if (chars % 4 !== 0) chars = Math.max(0, encoded - 2 * Math.ceil(encoded / 78));
  return Math.floor((chars * 3) / 4);
}

/**
 * The original's inline parts, for a reply or forward to carry.
 *
 * The quote keeps the original's `cid:` images, as every mail client's does,
 * and a `cid:` names a part of the message it came in: without the part, the
 * recipient gets a broken image. The message's attachment rows leave these
 * parts out, as parts of the body, so they are read off its structure,
 * numbered as the server numbers parts. They are carried as inline, so they
 * are the body's images and not chips the user never attached.
 *
 * A part with a Content-ID is one of them when `quote`, the quoted HTML,
 * shows it by that Content-ID, whatever its disposition (Outlook and Apple
 * Mail file their inline images as attachments), or when it is filed inline,
 * as the server takes it for the body's. Every part with a Content-ID used to
 * be taken, and Exchange gives an ordinary file one too: the server lists such
 * a file as an attachment, and a reply carried it unseen, to the recipients
 * again.
 */
export function inlinePartsOf(structure: any, quote: string): CarriedPart[] {
  const shown = cidReferencesOf(quote);
  const parts: CarriedPart[] = [];
  const walk = (node: any, path: string) => {
    if (!node) return;
    const filedInline = String(node.Extended?.Disposition?.Value ?? '').toLowerCase() === 'inline';
    if (node.ID && (filedInline || shown.has(String(node.ID).replace(/^<|>$/g, '')))) {
      const encoded = Number(node.Size) || 0;
      parts.push({
        name: node.Extended?.Disposition?.Params?.filename || node.Params?.name || 'image',
        // The structure reports the encoded size, and these parts are base64.
        size: String(node.Encoding).toLowerCase() === 'base64' ? base64DecodedSize(encoded) : encoded,
        type: node.Type && node.Subtype ? `${node.Type}/${node.Subtype}`.toLowerCase() : 'application/octet-stream',
        partPath: path || '1',
        inline: true,
        contentId: String(node.ID).replace(/^<|>$/g, ''),
      });
    }
    if (Array.isArray(node.Children)) {
      node.Children.forEach((child: any, i: number) => walk(child, path ? `${path}.${i + 1}` : `${i + 1}`));
    }
  };
  walk(structure, '');
  return parts;
}

/**
 * What a composer opened on a message carries of it: `files`, attachments as
 * the server lists them, and the body's own parts that are not among them.
 *
 * A file that is also a part of the body, as an image filed with no
 * disposition or as an attachment, stays a file to the user, and keeps the
 * Content-ID the HTML shows it by: an encrypted message can hold the images
 * its text shows, and no other file.
 */
export function carriedParts(files: any[], structure: any, html: string): CarriedPart[] {
  const own = inlinePartsOf(structure, html);
  const listed = files.map((a): CarriedPart => {
    const partPath = a.Path ? a.Path.join('.') : undefined;
    const contentId = own.find(part => part.partPath === partPath)?.contentId;
    return {
      name: a.Filename || 'attachment',
      size: a.Size || 0,
      type: a.MIMEType || 'application/octet-stream',
      partPath,
      ...(contentId && { contentId }),
    };
  });
  return [...listed, ...own.filter(part => !listed.some(a => a.partPath === part.partPath))];
}
