export const FOLDER_INBOX = 'INBOX';
export const FOLDER_DRAFTS = 'Drafts';
export const FOLDER_SENT = 'Sent';
export const FOLDER_ARCHIVE = 'Archive';
export const FOLDER_ARCHIVES = 'Archives';
export const FOLDER_SPAM = 'Spam';
export const FOLDER_JUNK = 'Junk';
export const FOLDER_TRASH = 'Trash';

/**
 * What the view of a search across every folder is called where a folder's
 * name would be, in the URL and in what the page hands its components. Not a
 * folder: the server answers it with a search over all of them.
 */
export const ALL_MAILBOXES = '*';

/**
 * Encodes a mailbox name for use as a single path segment in a backend URL
 * (e.g. `/mailboxes/${encodeMailboxPath(name)}/status`).
 *
 * Mailbox names can contain the IMAP hierarchy delimiter, most notably Gmail's
 * special folders under `[Gmail]/` (e.g. `[Gmail]/All Mail`). Go's
 * net/http.ServeMux decodes `%2F` back to `/` before routing, which would split
 * the single-segment `{mbox}` wildcard and make the request 404. We therefore
 * double-encode the name: the extra layer survives ServeMux's decode as a
 * literal `%2F` (so the segment is not split), and the backend handlers undo it
 * with a single `url.PathUnescape`. This is a no-op for ordinary names.
 * See GitHub issue #4.
 *
 * Only use this for the mailbox *path segment*. Mailbox names sent in a request
 * body or query string (e.g. move/copy destination, rename target) must be sent
 * verbatim, not double-encoded.
 */
export function encodeMailboxPath(name: string): string {
  return encodeURIComponent(encodeURIComponent(name));
}

/**
 * The special-use role of a mailbox, independent of its (server- and
 * locale-specific) name.
 */
export type MailboxRole = 'inbox' | 'drafts' | 'sent' | 'archive' | 'junk' | 'trash' | 'all';

// IMAP special-use attribute -> role. Attribute values are matched
// case-insensitively, in the one form they arrive in: one backslash and the
// name, \Sent. The keys below spell that backslash '\\' as TypeScript escapes
// it, and the folder list's JSON does the same ("\\Sent"); neither is a second
// backslash. The server cannot send one: in IMAP an attribute is a backslash
// followed by an atom, and an atom cannot hold a backslash (RFC 3501 §9).
const ATTR_TO_ROLE: Record<string, MailboxRole> = {
  '\\inbox': 'inbox',
  '\\drafts': 'drafts',
  '\\sent': 'sent',
  '\\archive': 'archive',
  '\\junk': 'junk',
  '\\trash': 'trash',
  '\\all': 'all',
};

// Well-known English mailbox names -> role, used only as a fallback when the
// server does not advertise special-use attributes. Keep these aliases aligned
// with provider/imap.listMailboxByType.
const NAME_TO_ROLE: Record<string, MailboxRole> = {
  [FOLDER_INBOX.toLowerCase()]: 'inbox',
  [FOLDER_DRAFTS.toLowerCase()]: 'drafts',
  [FOLDER_SENT.toLowerCase()]: 'sent',
  [FOLDER_ARCHIVE.toLowerCase()]: 'archive',
  [FOLDER_ARCHIVES.toLowerCase()]: 'archive',
  [FOLDER_SPAM.toLowerCase()]: 'junk',
  [FOLDER_JUNK.toLowerCase()]: 'junk',
  [FOLDER_TRASH.toLowerCase()]: 'trash',
  // Exchange's Trash. Was a private regex in message-list's isDiscardableFolder,
  // which meant the Delete All banner knew this name and nothing else did.
  'deleted items': 'trash',
  'deleted': 'trash',
  'draft': 'drafts',
};

/**
 * A role from one of the tables above, or null.
 *
 * The tables are object literals, and a bare `table[key]` also finds what
 * every object inherits: a folder called "constructor" or "toString" came back
 * with Object's own function for a role, which no comparison matches and which
 * reads as truthy wherever a role is tested for at all.
 */
function lookupRole(table: Record<string, MailboxRole>, key: string): MailboxRole | null {
  return Object.hasOwn(table, key) ? table[key] : null;
}

/**
 * Determines the special-use role of a mailbox object (as sent by the backend,
 * carrying an `Attrs` string array and a `Name`/`Mailbox` field).
 *
 * The IMAP special-use attribute is authoritative; the English-name table is
 * only consulted as a fallback for servers that do not advertise attributes.
 * This is what lets Gmail's `[Gmail]/Sent Mail`, `[Gmail]/Trash`, etc. be
 * recognized even though their names are not the usual "Sent"/"Trash".
 * See GitHub issue #4 (secondary). Returns null when the mailbox is not special
 * (or is a \Noselect / \NonExistent placeholder).
 */
export function mailboxRole(mb: any, advertised?: Set<MailboxRole>): MailboxRole | null {
  if (!mb) return null;
  // Another person's Sent is not this user's, nor a shared Trash the Trash
  // Delete files into: a folder of another namespace has no role here.
  if (mailboxNamespace(mb) !== null) return null;
  const attrs: any[] = Array.isArray(mb.Attrs) ? mb.Attrs : [];
  const lowerAttrs = attrs.map(a => (typeof a === 'string' ? a.toLowerCase() : ''));
  for (const a of lowerAttrs) {
    const role = lookupRole(ATTR_TO_ROLE, a);
    if (role) return role;
  }
  // Do not let non-selectable placeholders masquerade as a special mailbox.
  if (lowerAttrs.includes('\\noselect') || lowerAttrs.includes('\\nonexistent')) {
    return null;
  }
  const name = nameInNamespace(mb);
  const byName = lookupRole(NAME_TO_ROLE, name.toLowerCase());
  // A name is a guess, and only for a role the server has not assigned itself.
  // This used to answer by name for ANY mailbox lacking an attribute, even when
  // another mailbox carried that very attribute — so beside a \Trash called
  // "Papierkorb", a leftover folder called "Trash" was trash as well, and
  // findMailboxNameByRole returned whichever the server happened to list first.
  return byName && advertised?.has(byName) ? null : byName;
}

/**
 * Resolves the role of a mailbox identified by name, preferring the special-use
 * attributes of the matching entry in `mailboxes` (when available) and falling
 * back to the well-known English name otherwise.
 */
export function mailboxRoleByName(name: string, mailboxes: any[] = []): MailboxRole | null {
  if (!name) return null;
  const advertised = advertisedRoles(mailboxes);
  const mb = (mailboxes || []).find(m => (m?.Name || m?.Mailbox) === name);
  if (mb) return mailboxRole(mb, advertised);
  const byName = lookupRole(NAME_TO_ROLE, name.toLowerCase());
  return byName && advertised.has(byName) ? null : byName;
}

/**
 * Finds the actual name of the mailbox fulfilling a special-use role (e.g. the
 * real Trash mailbox), preferring the special-use attribute and falling back to
 * a well-known name. Returns `fallback` when no matching mailbox is found, so a
 * caller can still attempt a move/copy against the conventional name.
 */
export function findMailboxNameByRole(role: MailboxRole, mailboxes: any[], fallback: string): string {
  const advertised = advertisedRoles(mailboxes);
  const mb = (mailboxes || []).find(m => mailboxRole(m, advertised) === role);
  return mb ? (mb.Name || mb.Mailbox || fallback) : fallback;
}

/**
 * The folder that is shown as `role`'s special folder, or null when no folder
 * has the role: the one the sidebar draws with the role's icon and caption,
 * and the page names by its role.
 *
 * Two folders can have one role. Dovecot's stock configuration marks both
 * INBOX.Sent and INBOX.Sent Messages \Sent, and on a server without special-use
 * attributes "Deleted Items" and "Trash" are both Trash by name. Only one of
 * them is shown as the special folder; drawn alike, the two could not be told
 * apart. Every other folder of the role is an ordinary folder under its own
 * name. That one is the first top-level folder of the role the server lists,
 * which keeps the role's place at the top of the sidebar, or, without one, the
 * first of the role anywhere: the folder the actions file into
 * (findMailboxNameByRole).
 */
export function specialMailboxName(role: MailboxRole, mailboxes: any[] = []): string | null {
  const advertised = advertisedRoles(mailboxes);
  const nameOf = (mb: any): string => mb.Name || mb.Mailbox || '';
  const holders = (mailboxes || []).filter(mb => mailboxRole(mb, advertised) === role);
  // The sidebar splits a name without a delimiter at dots.
  const topLevel = holders.find(mb => mailboxLevels(nameOf(mb), delimiterOf(mb, '.')).length === 1);
  const special = topLevel ?? holders[0];
  return special ? nameOf(special) : null;
}

/**
 * The folder sent mail is kept in: the one the server marks as Sent, else the
 * first that goes by one of the names mail clients give it.
 */
export function sentMailboxName(mailboxes: any[]): string {
  const named = (Array.isArray(mailboxes) ? mailboxes : [])
    .map(mb => ({ name: (mb.Name || mb.Mailbox) as string, attrs: (mb.Attrs || []) as unknown[] }))
    .filter(mb => mb.name);
  const marked = named.find(mb => mb.attrs.some(a =>
    typeof a === 'string' && (a.toLowerCase() === '\\sent' || a.toLowerCase() === '\\\\sent')));
  const sentNames = ['sent', 'sent messages', 'sent items', 'sent-mail'];
  return (marked ?? named.find(mb => sentNames.includes(mb.name.toLowerCase())))?.name ?? FOLDER_SENT;
}

/**
 * The role of the folder called `name` when it is shown as that role's folder
 * (specialMailboxName), and null for any other, a second folder of a role
 * among them. Until the list has loaded, a well-known name stands for its
 * role, as in mailboxRoleByName.
 */
export function specialMailboxRole(name: string, mailboxes: any[] = []): MailboxRole | null {
  const role = mailboxRoleByName(name, mailboxes);
  if (!role) return null;
  const special = specialMailboxName(role, mailboxes);
  return special === null || special === name ? role : null;
}

/**
 * The roles this server assigns itself, by special-use attribute (RFC 6154).
 *
 * Per ROLE, not per server: a server that advertises \Sent and \Trash but no
 * \Junk still gets "Spam" recognised by name, while no folder can be Trash by
 * name once one carries \Trash. \Inbox is left out — INBOX is reserved by name
 * in IMAP itself, and a server marking it says nothing about the other roles.
 */
export function advertisedRoles(mailboxes: any[] = []): Set<MailboxRole> {
  const roles = new Set<MailboxRole>();
  for (const mb of mailboxes || []) {
    if (mailboxNamespace(mb) !== null) continue;
    const attrs: any[] = Array.isArray(mb?.Attrs) ? mb.Attrs : [];
    for (const a of attrs) {
      const role = typeof a === 'string' ? lookupRole(ATTR_TO_ROLE, a.toLowerCase()) : null;
      if (role && role !== 'inbox') roles.add(role);
    }
  }
  return roles;
}

/**
 * Whether the folder listing says which folders are subscribed.
 *
 * The server reports a subscription as the \Subscribed attribute on LIST,
 * which alps asks for with RETURN (SUBSCRIBED), and the listing carries it on
 * as `Subscribed`. A server that answers without it — one that ignores the
 * option, or a store that keeps no subscriptions — leaves every folder false,
 * which reads exactly like "subscribed to nothing". So a listing in which no
 * folder at all is subscribed is taken to say nothing, and no folder is put
 * away on its word. An account really subscribed to nothing is shown whole,
 * which is the safe reading of that too.
 */
export function reportsSubscriptions(mailboxes: any[] = []): boolean {
  return (mailboxes || []).some(mb => mb?.Subscribed === true);
}

/**
 * Whether messages dragged onto this folder's row in the sidebar may be filed
 * there. `mb` is the listed mailbox, or undefined for a path segment drawn only
 * because a deeper folder is named through it.
 *
 * Not the folder on screen, which the Move to picker leaves out as well: a move
 * into it changes nothing. Not a \Noselect or \NonExistent entry, nor a segment
 * with no mailbox at all, since neither can hold a message and the server would
 * refuse the MOVE after the rows had already left the list. And not Drafts or
 * Sent, decided by ROLE: what they hold is alps's own filing of what the user
 * wrote, a received message dropped among the drafts would be offered for
 * editing, and both sit right under the Inbox, where a drag aimed at the Inbox
 * ends up by a few pixels. A user's own folder that is merely called "Drafts",
 * beside a server that marks another one \Drafts, takes mail like any other:
 * mailboxRole guesses by name only for a role no folder carries. Nor a folder
 * shared with the user that they may not file into (no 'i' right): the server
 * refuses the MOVE there too.
 */
export function acceptsDroppedMessages(mb: any, mailboxes: any[], viewing: string): boolean {
  if (!mb) return false;
  const name: string = mb.Name || mb.Mailbox || '';
  if (!name || name === viewing) return false;
  const attrs: any[] = Array.isArray(mb.Attrs) ? mb.Attrs : [];
  const lowerAttrs = attrs.map(a => (typeof a === 'string' ? a.toLowerCase() : ''));
  if (lowerAttrs.includes('\\noselect') || lowerAttrs.includes('\\nonexistent')) return false;
  if (!mayInMailbox(mb, 'i')) return false;
  const role = mailboxRole(mb, advertisedRoles(mailboxes));
  return role !== 'drafts' && role !== 'sent';
}

/**
 * The namespace a listed folder is in (RFC 2342), as the folder list says:
 * 'other' for a folder another user shares with this one, 'shared' for one
 * shared among several, and null for the user's own.
 */
export function mailboxNamespace(mb: any): 'other' | 'shared' | null {
  const ns = mb?.Namespace;
  return ns === 'other' || ns === 'shared' ? ns : null;
}

/**
 * Whether the user holds `right` on a listed folder (RFC 4314 §2.1: 'i' to
 * file messages into it, 'k' to make folders under it, 'x' to delete or
 * rename it, 'a' to say who else has access).
 *
 * The folder list carries the rights only for the folders of other people,
 * where the server keeps them; a folder without them is the user's own, and
 * nothing in it is held back. A folder of another namespace whose rights are
 * not known allows nothing that could be refused.
 */
export function mayInMailbox(mb: any, right: string): boolean {
  const rights = mb?.Rights;
  if (typeof rights === 'string') return rights.includes(right);
  return mailboxNamespace(mb) === null;
}

/**
 * The part of a listed folder's name after its namespace's prefix, which is
 * how the sidebar names it among the shared folders: "Team" for sora's
 * "Shared/Team". '' for the namespace's own root ("Shared"), which is no
 * folder of anyone's.
 */
export function nameInNamespace(mb: any): string {
  const name: string = mb?.Name || mb?.Mailbox || '';
  const prefix: string = typeof mb?.NamespacePrefix === 'string' ? mb.NamespacePrefix : '';
  if (prefix && name.startsWith(prefix)) return name.slice(prefix.length);
  const delimiter = delimiterOf(mb);
  if (prefix && delimiter && prefix === name + delimiter) return '';
  return name;
}

/**
 * Is `name` a folder nested under `parent`?
 *
 * A bare `name.startsWith(parent)` is what the folder verbs used, and it is
 * wrong in the direction that costs the user their place: deleting `Arch` also
 * matched `Archive`, so the view navigated away from a folder that still
 * exists, and renaming `Work` dragged `Workshop` with it.
 *
 * The next character after the prefix has to be a SEPARATOR, and the separator
 * is per-mailbox in IMAP — `.` on Dovecot, `/` on some servers, `[Gmail]/…` on
 * Gmail — so rather than hardcode one, anything that is not alphanumeric counts.
 * That is deliberately loose: it admits every delimiter a server might report
 * while still refusing the `Archive`/`Arch` case this exists for.
 *
 * Pass `delimiter` when the caller knows it, and the test is exact.
 */
export function isDescendantMailbox(name: string, parent: string, delimiter?: string): boolean {
  if (!name || !parent || name === parent) return false;
  if (!name.startsWith(parent)) return false;
  const rest = name.slice(parent.length);
  if (delimiter) return rest.startsWith(delimiter);
  return /^[^A-Za-z0-9]/.test(rest);
}

/**
 * `name` is `parent` itself, or nested under it — the question the folder verbs
 * are actually asking when they decide whether the view has to move.
 */
export function isSelfOrDescendantMailbox(name: string, parent: string, delimiter?: string): boolean {
  return name === parent || isDescendantMailbox(name, parent, delimiter);
}

/**
 * The hierarchy delimiter the SERVER reported for this mailbox, or `''`.
 *
 * IMAP hands the delimiter back per mailbox on LIST, and it is not the same
 * everywhere — `.` on Dovecot, `/` on several others, and Gmail's `[Gmail]/…`.
 * `folder-list` has always read it (`mb.Delimiter || mb.Delim`) to build the
 * tree; this puts the same lookup where non-tree callers can reach it, so the
 * sidebar and the header can stop disagreeing about where a name is split.
 */
export function mailboxDelimiter(name: string, mailboxes: any[] = []): string {
  if (!name) return '';
  return delimiterOf(mailboxes.find(m => (m.Name || m.Mailbox) === name));
}

/**
 * A listed mailbox's hierarchy delimiter, as a string.
 *
 * The listing sends it as a character code (47 for `/`), and a code where a
 * string is expected fails without a sound: `'Trash/Old'.startsWith(47)` looks
 * for the text "47". A folder inside Trash was never recognised as one, so it
 * could only ever be moved to Trash again, never deleted.
 *
 * A server without a hierarchy reports none (NIL, sent as 0), and that is
 * `''`. `fallback` is for a mailbox that says nothing at all.
 */
export function delimiterOf(mb: any, fallback = ''): string {
  const delim = mb?.Delimiter || mb?.Delim;
  if (typeof delim === 'number') return delim > 0 ? String.fromCharCode(delim) : '';
  return typeof delim === 'string' && delim ? delim : fallback;
}

/** A mailbox name's levels. Without a delimiter the name is one level. */
export function mailboxLevels(name: string, delimiter: string): string[] {
  return delimiter ? name.split(delimiter) : [name];
}
