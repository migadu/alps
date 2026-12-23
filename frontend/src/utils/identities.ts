import { canonicalAddress } from './idn';
import { stripBidiControls } from './bidi';

/**
 * The other addresses the user sends from: an alias, or an address of their
 * own elsewhere that their mail server lets them send as. They are kept in
 * the account's settings, and the composer offers them beside the account's
 * own address. A one-off From address never enters this list.
 */
export interface Identity {
  /** The display name a message from it goes out under; empty is the
   * account's own display name. */
  name: string;
  address: string;
}

/** The server's caps (plugins/base, checkIdentities): how long a name and an
 * address may be, in characters. How many identities there may be is the
 * server's max_identities, which the settings carry as `maxIdentities`; this
 * is its default, for until they are read. */
export const DEFAULT_MAX_IDENTITIES = 30;
export const MAX_IDENTITY_NAME = 256;
export const MAX_IDENTITY_ADDRESS = 254;

/** The letters a dot-atom local part is written in (RFC 5322, atext). */
const LOCAL_PART = /^[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+(\.[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+)*$/;

/** Two spellings of one address: its domain in A-label form, and either case. */
export const addressKey = (address: string): string => (canonicalAddress(address.trim()) ?? address.trim()).toLowerCase();

/** Whether `a` and `b` are the same address. */
export function sameAddress(a: string, b: string): boolean {
  return !!a && !!b && addressKey(a) === addressKey(b);
}

/**
 * `raw` as an identity's address, its domain in A-label form, or null when it
 * is not one bare address. A local part is held to what the server reads
 * without quoting, so nothing this takes is refused there.
 */
export function identityAddress(raw: string): string | null {
  const canonical = canonicalAddress(raw.trim());
  if (!canonical || [...canonical].length > MAX_IDENTITY_ADDRESS) return null;
  return LOCAL_PART.test(canonical.slice(0, canonical.lastIndexOf('@'))) ? canonical : null;
}

/** Why an address cannot be added beside `others`, or null when it can. */
export type IdentityProblem = 'invalid' | 'own' | 'duplicate';

export function identityProblem(raw: string, own: string, others: readonly Identity[]): IdentityProblem | null {
  const address = identityAddress(raw);
  if (!address) return 'invalid';
  if (sameAddress(address, own)) return 'own';
  if (others.some((other) => sameAddress(other.address, address))) return 'duplicate';
  return null;
}

/** The identities the settings record holds, as far as they read as identities. */
export function identitiesFrom(value: unknown): Identity[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((entry): entry is { name?: unknown; address: string } => !!entry && typeof entry.address === 'string' && !!entry.address)
    .map((entry) => ({ name: typeof entry.name === 'string' ? entry.name : '', address: entry.address }));
}

/** The identity `address` names, if it is one. */
export function findIdentity(identities: readonly Identity[] | undefined, address: string | undefined): Identity | null {
  if (!address) return null;
  return identities?.find((identity) => sameAddress(identity.address, address)) ?? null;
}

/**
 * A sender as one line of plain text, `Name <address>`, the name and the
 * address each in an isolate: a menu's option holds text alone, and a name
 * in another direction, or an override in it, would otherwise carry the
 * address with it (see utils/bidi). The name's own direction controls go, so
 * none can close the isolate early.
 */
export function senderLabel(name: string, address: string): string {
  const ltrAddress = `\u2066${address}\u2069`;
  const clean = stripBidiControls(name).trim();
  return clean ? `\u2068${clean}\u2069 <${ltrAddress}>` : ltrAddress;
}

/** An envelope address as the reader holds one. */
interface EnvelopeAddress {
  Mailbox?: string;
  Host?: string;
}

const envelopeAddress = (a: EnvelopeAddress | undefined): string =>
  a?.Mailbox && a?.Host ? `${a.Mailbox}@${a.Host}` : '';

/**
 * The sender of a message the user wrote, a draft or a sent one, from its
 * single From. One from anybody else is never passed here: its From is not
 * the user's (see replySender for what an answer to it starts from).
 */
export function draftSender(
  from: EnvelopeAddress[] | undefined, own: string, identities: readonly Identity[] | undefined, allowCustomFrom = false,
): { from?: string; customFrom?: string } {
  if (from?.length !== 1) return {};
  const address = envelopeAddress(from[0]);
  if (sameAddress(address, own)) return {};
  const identity = findIdentity(identities, address);
  if (identity) return { from: identity.address };
  const customFrom = allowCustomFrom && identityAddress(address);
  return customFrom ? { customFrom } : {};
}

/** What an answer reads of the message it answers. */
interface AnsweredEnvelope {
  From?: EnvelopeAddress[];
  ReplyTo?: EnvelopeAddress[];
  To?: EnvelopeAddress[];
  Cc?: EnvelopeAddress[];
}

/**
 * The identity a reply to, or a forward of, a message starts from: the one
 * the message was sent from, as a message the user sent is answered from the
 * address it left from, else the first one it was addressed to, in To and
 * then in Cc. The account's own address, met first, is the account, which is
 * no identity at all: undefined, as for a message that names none of them.
 */
export function senderForMessage(
  envelope: AnsweredEnvelope | undefined,
  own: string,
  identities: readonly Identity[] | undefined,
): string | undefined {
  if (!envelope || !identities?.length) return undefined;
  for (const address of [envelope.From?.[0], ...(envelope.To ?? []), ...(envelope.Cc ?? [])].map(envelopeAddress)) {
    if (!address) continue;
    if (sameAddress(address, own)) return undefined;
    const identity = findIdentity(identities, address);
    if (identity) return identity.address;
  }
  return undefined;
}

/** The domain of `address` in A-label form, or '' for a bare user name. */
const domainOf = (address: string): string => {
  const key = addressKey(address);
  const at = key.lastIndexOf('@');
  return at < 0 ? '' : key.slice(at + 1);
};

/**
 * The unlisted address of the user's that a message was sent to: the only one
 * in To and Cc on a domain the user sends from. Undefined where the message
 * names the account or an identity, which it is answered from instead, and
 * where it names several such addresses, as any of them can be a colleague's
 * or a list's. For the same reason the addresses an answer goes to are not
 * counted.
 */
function receivingAddress(
  envelope: AnsweredEnvelope, own: string, identities: readonly Identity[] | undefined,
): string | undefined {
  const from = (envelope.From ?? []).map(envelopeAddress);
  const recipients = [...(envelope.To ?? []), ...(envelope.Cc ?? [])].map(envelopeAddress);
  if ([...from, ...recipients].some((address) => sameAddress(address, own) || findIdentity(identities, address))) return undefined;
  const domains = new Set([own, ...(identities ?? []).map((identity) => identity.address)].map(domainOf).filter(Boolean));
  const answered = new Set([...from, ...(envelope.ReplyTo ?? []).map(envelopeAddress)].map(addressKey));
  const found = new Map(recipients
    .filter((address) => domains.has(domainOf(address)) && !answered.has(addressKey(address)))
    .map((address) => [addressKey(address), address]));
  const [address] = found.values();
  return found.size === 1 ? identityAddress(address) ?? undefined : undefined;
}

/**
 * What a reply to a message starts from. `sent` is whether the message is one
 * of the user's own, in Sent: it is answered from the address it left from, a
 * one-off one included. Any other message is answered from the identity it
 * names (see senderForMessage), or, where the user asked for it
 * (`fromReceived`), from the unlisted address it was sent to. A one-off
 * address needs the server to offer them (`allowCustomFrom`).
 */
export function replySender(
  envelope: AnsweredEnvelope | undefined,
  own: string,
  identities: readonly Identity[] | undefined,
  { sent = false, fromReceived = false, allowCustomFrom = false } = {},
): { from?: string; customFrom?: string } {
  const sender = sent ? draftSender(envelope?.From, own, identities, allowCustomFrom) : {};
  if (sender.from || sender.customFrom) return sender;
  const from = senderForMessage(envelope, own, identities);
  if (from) return { from };
  const customFrom = envelope && !sent && fromReceived && allowCustomFrom && receivingAddress(envelope, own, identities);
  return customFrom ? { customFrom } : {};
}
