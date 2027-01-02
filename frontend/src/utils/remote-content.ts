/**
 * Whether a message's remote content loads without being asked.
 *
 * `verdictKnown` is true once the message's own body response has arrived,
 * which carries the server's sender verification; `verdictFailed` is its
 * `HasBimiFailed`. A list row carries no verdict.
 */
export interface RemoteContentDecision {
  setting: 'ask' | 'always' | 'trusted';
  from: string | undefined;
  verdictKnown: boolean;
  verdictFailed: boolean;
  isTrusted: (address: string) => boolean;
}

export function remoteContentAllowed(o: RemoteContentDecision): boolean {
  return o.setting === 'always'
    || (o.setting === 'trusted' && !!o.from && o.verdictKnown && !o.verdictFailed && o.isTrusted(o.from));
}

/** Whether the remote-content banner offers "Always load from {sender}". */
export function offersAlwaysLoad(o: RemoteContentDecision): boolean {
  return o.setting === 'trusted' && !!o.from && o.verdictKnown && !o.verdictFailed && !o.isTrusted(o.from);
}

/** The most characters of a name the server keeps with a trusted sender. */
const MAX_NAME = 256;

/**
 * The display name to store with a sender added from a message: trimmed, cut
 * to what the server keeps, and empty when it only repeats the address.
 */
export function trustedSenderName(name: string | undefined, address: string): string {
  const trimmed = [...(name ?? '').trim()].slice(0, MAX_NAME).join('').trim();
  return trimmed.toLowerCase() === address.toLowerCase() ? '' : trimmed;
}

/** A message's From address, or undefined when it has none. */
export function senderAddressOf(message: any): string | undefined {
  const sender = message?.Envelope?.From?.[0];
  return sender?.Mailbox && sender?.Host ? `${sender.Mailbox}@${sender.Host}` : undefined;
}
