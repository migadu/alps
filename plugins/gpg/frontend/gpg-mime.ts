// Base64 has no "-", so no line of a part can be taken for one of these.
const boundary = 'alps-encrypted-body';
const relatedBoundary = 'alps-encrypted-related';
const mixedBoundary = 'alps-encrypted-mixed';

/** A file or an image that is encrypted with the message. */
export interface EnclosedPart {
    /** What the HTML refers to it by, or empty. */
    contentId: string;
    /** Its media type, with a charset where it has one. */
    type: string;
    filename: string;
    content: Uint8Array;
}

/** Bytes in base64, in lines as long as MIME allows. */
export function base64Lines(bytes: Uint8Array): string[] {
    const lines: string[] = [];
    // 57 bytes make a line of 76 characters.
    for (let at = 0; at < bytes.length; at += 57) {
        lines.push(btoa(String.fromCharCode(...bytes.subarray(at, at + 57))));
    }
    return lines;
}

/** A part in base64, in which no line is long and nothing depends on what a
 * client does with 8-bit text or with spaces at the end of a line. */
function part(headers: string[], bytes: Uint8Array): string {
    return [...headers, 'Content-Transfer-Encoding: base64', '', ...base64Lines(bytes), ''].join('\r\n');
}

/** One text of the message, as MIME stores a text: its line breaks CRLF, its bytes UTF-8. */
function textPart(mediaType: string, text: string): string {
    return part([`Content-Type: ${mediaType}; charset=utf-8`], new TextEncoder().encode(text.replace(/\r\n|\r|\n/g, '\r\n')));
}

/** A file name as a header parameter: quoted, or as RFC 2231 writes one that is not plain ASCII. */
function filenameParameter(name: string): string {
    if (/^[\x20-\x7e]*$/.test(name)) return `filename="${name.replace(/["\\]/g, '\\$&')}"`;
    const encoded = Array.from(new TextEncoder().encode(name), byte => {
        const char = String.fromCharCode(byte);
        return /[\w.-]/.test(char) ? char : `%${byte.toString(16).toUpperCase().padStart(2, '0')}`;
    });
    return `filename*=UTF-8''${encoded.join('')}`;
}

/**
 * The part of a file or an image. One carried from another message comes with
 * the type and the Content-ID its sender gave it, so what cannot stand in a
 * header is left out, as the server leaves it out of a message that is not
 * encrypted. Nor can a file be a multipart, which would be read as parts of
 * the message: browsers call a saved web page one.
 */
function enclosedPart(disposition: 'inline' | 'attachment', { contentId, type, filename, content }: EnclosedPart): string {
    const headers = [
        `Content-Type: ${/^(?!multipart\/)[\w.+-]+\/[\w.+-]+(?:; ?charset="?[\w.:-]+"?)?$/i.test(type) ? type : 'application/octet-stream'}`,
        `Content-Disposition: ${disposition};\r\n ${filenameParameter(filename)}`,
    ];
    if (/^[\x21-\x7e]{1,900}$/.test(contentId) && !/[<>]/.test(contentId)) headers.push(`Content-ID: <${contentId}>`);
    return part(headers, content);
}

/** A multipart entity. Each part ends in a line break of its own. */
function multipart(contentType: string, separator: string, parts: string[]): string {
    return [
        `Content-Type: ${contentType}; boundary="${separator}"`,
        '',
        ...parts.flatMap(entity => [`--${separator}`, entity]),
        `--${separator}--`,
        '',
    ].join('\r\n');
}

/**
 * The MIME entity that is encrypted into a PGP/MIME message (RFC 3156): the
 * plain text and, for a message written in rich text, its HTML beside it. It
 * says what each is, which a bare encrypted text cannot. The images the HTML
 * shows stand beside the two, where a client looks a `cid:` reference up, and
 * the attached files after all of it.
 */
export function mimeEntity(text: string, html: string, images: EnclosedPart[] = [], files: EnclosedPart[] = []): Uint8Array {
    let entity = textPart('text/plain', text);
    if (html) entity = multipart('multipart/alternative', boundary, [entity, textPart('text/html', html)]);
    if (html && images.length) {
        entity = multipart('multipart/related; type="multipart/alternative"', relatedBoundary,
            [entity, ...images.map(image => enclosedPart('inline', image))]);
    }
    if (files.length) {
        entity = multipart('multipart/mixed', mixedBoundary, [entity, ...files.map(file => enclosedPart('attachment', file))]);
    }
    return new TextEncoder().encode(entity);
}
