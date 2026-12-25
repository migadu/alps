// Base64 has no "-", so no line of a part can be taken for this one.
const boundary = 'alps-encrypted-body';

/**
 * One text of the message, as MIME stores a text: its line breaks CRLF, its
 * bytes UTF-8. In base64 no line is long and nothing depends on what a client
 * does with 8-bit text or with spaces at the end of a line.
 */
function textPart(mediaType: string, text: string): string {
    const bytes = new TextEncoder().encode(text.replace(/\r\n|\r|\n/g, '\r\n'));
    const lines: string[] = [];
    // 57 bytes make a line of 76 characters, the longest MIME allows.
    for (let at = 0; at < bytes.length; at += 57) {
        lines.push(btoa(String.fromCharCode(...bytes.subarray(at, at + 57))));
    }
    return [
        `Content-Type: ${mediaType}; charset=utf-8`,
        'Content-Transfer-Encoding: base64',
        '',
        ...lines,
        '',
    ].join('\r\n');
}

/**
 * The MIME entity that is encrypted into a PGP/MIME message (RFC 3156): the
 * plain text and, for a message written in rich text, its HTML beside it. It
 * says what each is, which a bare encrypted text cannot.
 */
export function mimeEntity(text: string, html: string): Uint8Array {
    const plain = textPart('text/plain', text);
    if (!html) return new TextEncoder().encode(plain);
    return new TextEncoder().encode([
        `Content-Type: multipart/alternative; boundary="${boundary}"`,
        '',
        `--${boundary}`,
        plain,
        `--${boundary}`,
        textPart('text/html', html),
        `--${boundary}--`,
        '',
    ].join('\r\n'));
}
