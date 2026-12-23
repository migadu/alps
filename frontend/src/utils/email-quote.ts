import { formatFullDate } from './ui';
import { escapeHtml, sanitizeQuotedHTML } from './html-sanitizer';
import { createDOMDirectionResolver } from './content-direction';
import { stripBidiControls } from './bidi';
import { displayAddress, writtenAddress } from './address-display';
import { addressKey } from './identities';

/**
 * Marks the element that holds a quoted original. The composer keeps what is
 * inside it as one block instead of passing it through its editor's schema.
 */
export const QUOTE_ATTRIBUTE = 'data-alps-quote';

/** An envelope's addresses as recipient pills, each name quoted where it needs to be. */
export function formatAddrs(addrs: any[]): string[] {
  if (!addrs) return [];
  return addrs
    .filter(a => a?.Mailbox && a?.Host)
    .map(a => writtenAddress(a.Name, `${a.Mailbox}@${a.Host}`));
}

/** An envelope address in the one spelling addresses are compared in. */
const envelopeKey = (a: any): string => addressKey(`${a?.Mailbox ?? ''}@${a?.Host ?? ''}`);

/** A setting's address in that spelling: `"Me" <me@x>` and `ME@x` are one. */
const bareKey = (addr: string): string => {
  const trimmed = addr.trim();
  const open = trimmed.lastIndexOf('<');
  const bare = trimmed.endsWith('>') && open !== -1 ? trimmed.slice(open + 1, -1) : trimmed;
  return addressKey(bare);
};

/**
 * `self` is the user's own addresses. A reply is never addressed to them: a
 * Reply All used to keep the user wherever the original named them, so every
 * answer to a group mailed its author a copy. A message the user sent is
 * answered to the people it was sent to.
 */
export function generateQuote(
  type: 'reply' | 'replyAll' | 'forward',
  message: any,
  textBody: string,
  rawMessageHtml: string | null,
  hasHtml: boolean,
  dateFormat: string = 'auto',
  hourFormat: string = 'auto',
  self: string[] = []
) {
  const originalSubject = message?.Envelope?.Subject || '';
  let subject = originalSubject;
  if (type === 'forward') {
    subject = subject.toLowerCase().startsWith('fwd:') ? subject : `Fwd: ${subject}`;
  } else {
    subject = subject.toLowerCase().startsWith('re:') ? subject : `Re: ${subject}`;
  }

  let to: string[] = [];
  let cc: string[] = [];

  if (type === 'reply' || type === 'replyAll') {
    const envelope = message?.Envelope ?? {};
    const mine = new Set(self.filter(Boolean).map(bareKey));
    const taken = new Set<string>();
    // Each address once, and never one of the user's own.
    const others = (addrs: any[] | undefined): any[] => (addrs || []).filter(a => {
      if (!a?.Mailbox || !a?.Host) return false;
      const key = envelopeKey(a);
      if (mine.has(key) || taken.has(key)) return false;
      taken.add(key);
      return true;
    });

    const author = envelope.ReplyTo?.length > 0 ? envelope.ReplyTo : envelope.From;
    let toAddrs = others(author);
    // An empty list here means the user wrote the original.
    if (type === 'replyAll' || toAddrs.length === 0) {
      toAddrs = [...toAddrs, ...others(envelope.To)];
    }
    let ccAddrs = type === 'replyAll' ? others(envelope.Cc) : [];
    if (toAddrs.length === 0) {
      [toAddrs, ccAddrs] = [ccAddrs, []];
    }
    // A message the user sent only to themselves is answered to them.
    to = toAddrs.length > 0 ? formatAddrs(toAddrs) : formatAddrs(author);
    cc = formatAddrs(ccAddrs);
  }

  const dateStr = message?.Envelope?.Date ? formatFullDate(message.Envelope.Date, dateFormat, hourFormat) : '';
  // The names and addresses in the quote header are plain text in the
  // text/plain part, where nothing can isolate them, so their direction
  // controls go: an override in a sender's name reordered the rest of the
  // header in the message the user sends. Only the header is cleaned; the
  // reply is addressed as the original was.
  //
  // The addresses are written as the reader reads them too, a domain that
  // mixes alphabets in its A-label form: a lookalike is not passed on to the
  // next reader in the letters that imitate another domain.
  const quotedAddress = (a: any) => displayAddress(stripBidiControls(`${a.Mailbox}@${a.Host}`)).text;
  const sender = message?.Envelope?.From?.[0];
  const senderAddress = sender?.Mailbox && sender?.Host ? quotedAddress(sender) : '';
  const senderName = stripBidiControls(sender?.Name || senderAddress || 'Unknown Sender');
  const quotedTo = (message?.Envelope?.To || [])
    .map((a: any) => a.Name ? `${stripBidiControls(a.Name)} <${quotedAddress(a)}>` : quotedAddress(a))
    .join(', ');
  
  let quoteHeader = `On ${dateStr}, ${senderName} wrote:`;
  if (type === 'forward') {
    quoteHeader = `---------- Forwarded message ---------\nFrom: ${senderName} <${senderAddress}>\nDate: ${dateStr}\nSubject: ${originalSubject}\nTo: ${quotedTo}\n`;
  }

  const quotedText = `\n\n${quoteHeader}\n` + textBody.split('\n').map(line => `> ${line}`).join('\n');

  // Everything below builds HTML out of values the SENDER controls: the display
  // name, the address, the subject, the recipient list, and the body itself.
  // They were interpolated raw, so a display name of `<img src=x onerror=…>`
  // — or simply one containing `<` — was injected into the draft the user is
  // about to send.
  const eSenderName = escapeHtml(senderName);
  const eSenderAddress = escapeHtml(senderAddress);
  const eSubject = escapeHtml(originalSubject);
  const eDate = escapeHtml(dateStr);

  // The message body is quoted through a sanitizer that removes what executes
  // on the RECIPIENT's behalf. Without it, replying makes our user a carrier:
  // scripts and `on*` handlers ride out under our user's name. The images
  // stay, as every mail client keeps them; see sanitizeQuotedHTML for why, and
  // inlinePartsOf for the parts their `cid:` references need.
  const safeHtml = hasHtml && rawMessageHtml ? sanitizeQuotedHTML(rawMessageHtml) : '';
  // The plain-text fallback is HTML too, so the body needs escaping before its
  // newlines become `<br>` — `textBody` is not markup and must not become any.
  const escapedBody = escapeHtml(textBody).replace(/\n/g, '<br>');

  // The quote runs the way the original does, not the way the reply does: an
  // English answer to Arabic mail quotes it right to left, with its bar on the
  // right. The side is written as physical properties because Gmail, Outlook
  // and Yahoo drop the logical ones from mail they receive.
  const direction = createDOMDirectionResolver()(
    new DOMParser().parseFromString(safeHtml || escapedBody, 'text/html').body,
  ) ?? 'ltr';
  const quoteStyle = direction === 'rtl'
    ? 'margin:0px 0.8ex 0px 0px;border-right:1px solid rgb(204,204,204);padding-right:1ex'
    : 'margin:0px 0px 0px 0.8ex;border-left:1px solid rgb(204,204,204);padding-left:1ex';

  // The HTML quote is marked so the composer can hold it as one piece. Its
  // editor drops every tag and style it has no node or mark for — tables,
  // fonts, colours, images — so a quote loaded as ordinary content went out
  // with its layout gone. The mark stays in the sent and saved HTML, which is
  // what lets a reopened draft keep the quote whole too.
  let quotedHtml = '';
  if (safeHtml) {
    if (type === 'forward') {
      const toStrs = escapeHtml(quotedTo);
      quotedHtml = `<br><br><div class="gmail_quote" ${QUOTE_ATTRIBUTE} dir="auto"><div dir="ltr" class="gmail_attr">---------- Forwarded message ---------<br>From: ${eSenderName} &lt;${eSenderAddress}&gt;<br>Date: ${eDate}<br>Subject: ${eSubject}<br>To: ${toStrs}<br></div><br>${safeHtml}</div>`;
    } else {
      quotedHtml = `<br><br><div class="gmail_quote" ${QUOTE_ATTRIBUTE} dir="auto"><div dir="ltr" class="gmail_attr">On ${eDate}, ${eSenderName} wrote:<br></div><blockquote class="gmail_quote" dir="${direction}" style="${quoteStyle}">${safeHtml}</blockquote></div>`;
    }
  } else {
    const escapedHeader = escapeHtml(quoteHeader).replace(/\n/g, '<br>');
    quotedHtml = `<br><br><div class="gmail_quote" dir="auto"><div dir="ltr" class="gmail_attr">${escapedHeader}<br></div><blockquote class="gmail_quote" dir="${direction}" style="${quoteStyle}">${escapedBody}</blockquote></div>`;
  }

  return { subject, to, cc, quotedText, quotedHtml };
}
