import { attachmentPartUrl } from '../../../frontend/src/utils/attachment-url';

/** A file that may hold a public key: where the server has it, or its bytes. */
export type KeyFile = { url: string } | { content: Uint8Array };

// A key with many signatures takes some tens of kilobytes. A larger file, or
// more files than this, is not read when a message is opened.
export const maxKeyFileSize = 512 * 1024;
const maxFiles = 5;

/** Whether a file may hold a public key, by its type (RFC 3156, 7) or its name. */
function isKeyFile(type: string, name?: string | null): boolean {
    const media = type.toLowerCase();
    if (media === 'application/pgp-keys') return true;
    return /\.asc$/i.test(name ?? '') && media !== 'application/pgp-signature' && media !== 'application/pgp-encrypted';
}

/** The files of a stored message that may hold a public key. What an
 * encrypted part holds is not among them: see enclosedKeyFiles. */
export function storedKeyFiles(mailbox: string, uid: string | number | undefined, structure: any): KeyFile[] {
    const found: KeyFile[] = [];
    const walk = (node: any, path: number[]) => {
        if (!node) return;
        const type = `${node.Type || ''}/${node.Subtype || ''}`.toLowerCase();
        if (Array.isArray(node.Children)) {
            if (type !== 'multipart/encrypted') node.Children.forEach((child: any, i: number) => walk(child, [...path, i + 1]));
            return;
        }
        const name = node.Extended?.Disposition?.Params?.filename || node.Params?.name;
        if (!isKeyFile(type, name) || Number(node.Size) > maxKeyFileSize) return;
        const url = attachmentPartUrl(mailbox, uid, { Path: path.length ? path : [1] });
        if (url) found.push({ url });
    };
    walk(structure, []);
    return found.slice(0, maxFiles);
}

/** The files of a decrypted message that may hold a public key. */
export function enclosedKeyFiles(parts: { mimeType: string; filename: string | null; content: ArrayBuffer | Uint8Array | string }[]): KeyFile[] {
    return parts.filter(part => isKeyFile(part.mimeType, part.filename))
        .map(({ content }) => ({ content: typeof content === 'string' ? new TextEncoder().encode(content) : new Uint8Array(content) }))
        .filter(({ content }) => content.length <= maxKeyFileSize)
        .slice(0, maxFiles);
}
