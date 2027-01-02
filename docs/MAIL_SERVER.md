# Mail Server Requirements

ALPS keeps no mail of its own. It reads and files mail on an IMAP server, keeps its per-account records on that server as IMAP METADATA, and sends through an SMTP submission server. This document says what ALPS needs from those two servers: how it connects and signs in, which IMAP capabilities it uses and what it does without each one, which folders it files into, how it handles a server's `[LIMIT]` refusals, and how a message is submitted and filed.

The configuration keys named here are described in [CONFIGURATION.md](CONFIGURATION.md): the IMAP server under [`[provider.imap]`](CONFIGURATION.md#providerimap), per-domain servers under [`[provider.multi]`](CONFIGURATION.md#providermulti), and the submission server under [`[smtp]`](CONFIGURATION.md#smtp).

The IMAP sections apply to the `imap` provider and to `multi` backends of type `imap`. The `maildir` provider needs no IMAP server (see [MAILDIR.md](MAILDIR.md)), but it still sends through SMTP.

The IMAP client accepts extra spaces around and between attributes in server `FETCH` responses,
including the UID-only responses QQ Mail sends when ALPS checks messages before a copy or move.

---

## 1. IMAP Connection and Sign-In

`[provider.imap] server` must carry one of these schemes:

| Scheme | Transport | Default port |
| --- | --- | --- |
| `imaps://` | Implicit TLS | 993 |
| `imap://` | STARTTLS, always. The connection fails if the server does not upgrade it. | 143 |
| `imap+insecure://` | Plaintext, no TLS | 143 |

`[provider.imap] insecure = true` makes `imap://` plaintext as well. It does not relax certificate checks, and it never changes `imaps://`. TLS certificates are checked against the host's system roots.

`[provider] timeout_sec` (default 30 seconds) bounds the TCP connect, with the TLS handshake for `imaps://`, and the wait for each of the server's answers: the greeting, `LOGIN` and every later command. A fetched message, or a part of one, has a fixed 5 minutes to arrive instead. An answer that does not come in time closes the connection; a sign-in whose `LOGIN` goes unanswered gets the 503 of a lost connection (below). For the `imap` provider, `[server] imap_timeout_sec` is used when `timeout_sec` is unset. [CONFIGURATION.md](CONFIGURATION.md#provider) has the details.

ALPS signs in with the IMAP `LOGIN` command, sending the username and password the user typed on the sign-in page. It does not use `AUTHENTICATE` (SASL) or OAuth, so the server must accept `LOGIN` on the connection ALPS opens, which for `imap://` is after STARTTLS. The server's answer decides what the sign-in gets:

| Answer to `LOGIN` | ALPS answers the sign-in with |
| --- | --- |
| `OK` | The session, or the request for a second factor |
| `NO` without one of the codes below | 401 `{"error":"Failed to login"}`: wrong username or password |
| `NO [UNAVAILABLE]`, `NO [SERVERBUG]`, `NO [PRIVACYREQUIRED]`, `BAD`, or a lost connection | 503 `{"error":"Mail service temporarily unavailable","code":"service_unavailable"}` |
| `NO [LIMIT]` | 503 `{"error":"connection_limit"}`: the account holds as many connections as the server allows |

Whitespace around a username is dropped before it is used, at sign-in and when another account is linked. A username that then still holds whitespace or a control character is not sent to the server: the sign-in gets 400 `{"error":"Login name must not contain whitespace","code":"invalid_login_name"}`, and the sign-in page says so before it sends anything. Linking another account refuses such a name the same way. A mail server that would tidy the name up is not asked to, so an account has one name. A browser that holds a login token from an earlier version for a name with whitespace, around it or in it, is signed out and signs in again, and an account linked under one is linked again.

A server that lists `LOGINDISABLED` on the connection ALPS opens is not sent the credentials at all: ALPS closes the connection, and the sign-in gets the same 503. `PRIVACYREQUIRED` and `LOGINDISABLED` both say that the server wants a protected connection, so check the scheme of `server` (above).

Only the plain `NO` counts as a failed attempt for the username in ALPS's own sign-in limits (see [RATELIMIT.md](RATELIMIT.md#limits-set-by-the-mail-server)). ALPS's log line for such a refusal (`sign-in failed`, reason `bad credentials`) carries the server's answer in `error`; the browser gets only the 401.

Each session keeps its own IMAP connection, and by default opens a second one for background work when it first has some, closing it once it has gone unused for a minute. With `push_new_mail` on, that second connection stays open while a mail page is open. While a command the session gave up on is still running, the session can hold a third for a moment. Every connection comes from ALPS's own address, so the server's per-user and per-address connection limits must leave room for them. See [SESSIONS.md](SESSIONS.md#the-session-architecture), and `background_connection` and `push_new_mail` in [CONFIGURATION.md](CONFIGURATION.md#12-session-limits).

### Client Certificates

A server can ask for a TLS client certificate during the handshake. With `[provider.imap] client_cert_file` and `client_key_file` set, ALPS presents that certificate whenever the server asks, on `imaps://` and on `imap://` after STARTTLS, even where it does not match the CAs the server lists as acceptable: the server decides. Without them, it presents none. The same keys in `[smtp]` do this for submission (see [section 6](#6-smtp-submission)).

The certificate is presented in addition to the password, not in its place: ALPS still signs in with `LOGIN` (and `AUTH PLAIN` for SMTP) and the user's password, and does not use SASL `EXTERNAL`. So the server must accept a certificate together with a password login. It identifies the ALPS installation, not the user: every session presents the same certificate. This lets a server take password logins only from the machines that hold it, such as the ALPS nodes. On a cluster, every node needs the files.

A server that refuses the certificate, or requires one when none is configured, fails the handshake. The sign-in then gets the 503 of a lost connection, and ALPS logs `sign-in failed` with the TLS error. A `multi` backend presents only the certificate it names itself, and the servers that `template` and `autodiscover` find are never sent one (see [CONFIGURATION.md](CONFIGURATION.md#providermulti)).

---

## 2. METADATA: Where ALPS Keeps Its Records

ALPS has no database. It keeps an account's settings (identities among them), linked accounts, security keys, authenticator app and recovery codes, GPG keyring and own CalDAV and CardDAV connections on the IMAP server as server METADATA (RFC 5464). These are entries on mailbox `""`, all under `/private/vendor/alps/`. ALPS uses this store when the server lists `METADATA` or `METADATA-SERVER`. [ARCHITECTURE.md](ARCHITECTURE.md#4-stateless-persistence-imap-metadata) lists the entries and what each one holds.

ALPS does not check for METADATA at startup. On a server without it, ALPS still starts and signs users in, but each IMAP connection gets a store of its own, in memory:

- Settings (identities included), linked accounts and security keys last only as long as that one connection. A reconnect or a new sign-in starts empty again, and the session's background connection does not see them.
- ALPS logs this once per process: `alps/provider: IMAP server doesn't support the METADATA extension, using transient store instead`.
- Two-factor sign-in, with security keys or an authenticator app, needs METADATA, since a key or an app added without it is not kept. An authenticator app is not offered without it. In a cluster, recovery codes and the authenticator app also need the METADATA store. See [WEBAUTHN.md](WEBAUTHN.md#storage-mechanism) and [WEBAUTHN_COORDINATION.md](WEBAUTHN_COORDINATION.md), which also say how ALPS lists the versioned entries.

Use a server without METADATA only for trying ALPS out.

A formatted signature with images takes one entry of up to 60 KiB, so the server should accept values of that size. When it refuses one as too large, ALPS tells the user that the signature could not be saved and keeps the one before it. Signatures with up to 16 KiB of HTML are kept in the settings entry.

---

## 3. IMAP Capabilities

ALPS needs an IMAP4rev1 (RFC 3501) or IMAP4rev2 (RFC 9051) server. It uses each capability below when the server lists it, and falls back as shown when the server does not.

| Capability | What ALPS uses it for | Without it |
| --- | --- | --- |
| `METADATA` or `METADATA-SERVER` (RFC 5464) | The per-account records (section 2) | The records last for one connection only |
| `UIDPLUS` (RFC 4315) | The new UID of a saved draft (APPENDUID) and of moved or copied messages (COPYUID), and `UID EXPUNGE`, which removes only the messages being deleted | Before each APPEND, ALPS reads the folder's UIDNEXT with STATUS and then finds the new copy by its Message-ID. A permanent delete ends with a plain `EXPUNGE`, which removes every message in that folder marked `\Deleted`, including ones another client marked and could still undelete. |
| `MOVE` (RFC 6851) | Moving messages between folders | COPY, then the same delete as above, with its plain `EXPUNGE` when the server also lacks UIDPLUS |
| `SORT` (RFC 5256) | Listing by message date | Flat listings and searches sorted by date come back in UID order, the order mail was filed in. Threaded listings are dated by ALPS from the message envelopes. Search All without `MULTISEARCH` reads the date of every match before it shows a page. |
| `THREAD=REFS`, `THREAD=REFERENCES` or `THREAD=ORDEREDSUBJECT` (REFERENCES and ORDEREDSUBJECT: RFC 5256) | Conversations, built with the first algorithm the server lists in the order REFS, REFERENCES, ORDEREDSUBJECT | Flat listings only |
| `MULTISEARCH` (RFC 7377) | Search All: one search across all subscribed folders | Search All searches each subscribed folder in turn. |
| `LIST-EXTENDED` (RFC 5258) or `LIST-STATUS` (RFC 5819) | Folders and subscriptions in one `LIST ... RETURN (SUBSCRIBED)`, with the counts as well under LIST-STATUS. Where the server also lists `SPECIAL-USE` (RFC 6154), the `RETURN` asks for `SPECIAL-USE` too, so that the special-use attributes (section 4) come with it | A plain LIST followed by an LSUB. A server that lists these but answers `RETURN` with `BAD` gets a plain LIST from then on, for as long as that connection is open. |
| `NAMESPACE` (RFC 2342) | Telling other users' and shared folders from the user's own. The sidebar shows them under "Shared folders". | Every folder counts as the user's own, and only top-level folders are looked at for Sent and Drafts (section 4) |
| `ACL` (RFC 4314) | Folder sharing, and `MYRIGHTS` on other people's folders, so that only the actions the user may take are offered there | No sharing. Other people's folders are shown without the actions that need a right. |
| `QUOTA` (RFC 9208) | The storage meter in the account menu | No meter |
| `PREVIEW` (RFC 8970) | A line of each message's text under its subject in the list. A listing asks `PREVIEW (LAZY)`, so the server answers only the previews it has at hand; the page then asks for the rest in the background (`GET /mailboxes/{mbox}/previews`). Each preview is asked for once per session. With **Show message previews** off (Settings → Appearance), the list shows none and the page does not ask for the rest. | No previews |
| `BINARY` (RFC 3516) | Reader parts and non-text downloads fetched with `BINARY.PEEK`, decoded by the server. Text downloads are read as stored and transfer-decoded by ALPS to preserve the file's bytes. | Parts are fetched as stored and decoded by ALPS. A part the server refuses as BINARY is fetched as stored as well. |
| `IDLE` (RFC 2177) | Only with `push_new_mail = true`: arrivals in and removals from the Inbox pushed to open pages | Pages check for mail at the user's check-mail interval |
| `NOTIFY` (RFC 5465) | Only with `push_subscribed_folders = true` as well: news of the subscribed folders | Only the Inbox is pushed |
| `CONDSTORE` (RFC 7162), through `ENABLE` (RFC 5161) where listed | Only with `condstore = true`: a page whose messages are all still there has only its changed flags read again | A page is read again in full when the folder's counts change. A flag change that leaves the counts as they were, such as a star set in another client, shows once the cached page expires. |

A part's type, transfer encoding and file name come from its MIME header (`BODY[n.MIME]`). What that header leaves out is taken from the message's `BODYSTRUCTURE`, so a server that answers no MIME header for the one part of a message that is not a multipart needs nothing special.

### Off Unless Configured

IDLE, NOTIFY and CONDSTORE are not used until the operator turns them on in `[server]`:

- **IDLE** (or a server that lists IMAP4rev2) is used only with `push_new_mail = true`, which is off by default, and with `background_connection` on, which is the default. ALPS then waits in IDLE on the Inbox on the session's background connection.
- **NOTIFY** is used only with `push_subscribed_folders = true` as well as `push_new_mail`.
- **CONDSTORE** is used only with `condstore = true`. ALPS turns it on with `ENABLE CONDSTORE` where the server lists ENABLE. Otherwise the first STATUS that asks for HIGHESTMODSEQ turns it on. **QRESYNC** is never enabled, even where the server lists it.

What each one costs and asks of the network is in [CONFIGURATION.md](CONFIGURATION.md#14-pushing-new-mail) (push) and [CONFIGURATION.md](CONFIGURATION.md#15-numbered-changes) (CONDSTORE).

### What IMAP4rev2 Counts For

A server that lists `IMAP4rev2` counts as having the capabilities that IMAP4rev2 includes. Of the ones ALPS uses, that is NAMESPACE, UIDPLUS, ENABLE, IDLE, LIST-EXTENDED, LIST-STATUS and MOVE. It does not count as having CONDSTORE, SORT, THREAD, MULTISEARCH, BINARY, ACL, QUOTA, NOTIFY or METADATA, so a server must list those itself. A server that lists QRESYNC counts as having CONDSTORE.

### Threading and Sorting

Use threading (Settings > Reading & Composing) is on by default when the server lists one of the THREAD algorithms. Without one, every listing is flat. A listing is also flat when:

- the folder holds more than 10,000 messages. Such a folder is never threaded.
- the server refuses the `THREAD` command (`NO` or `BAD`). ALPS lists the folder flat and logs the refusal once per IMAP connection and folder.

Messages are listed by message date unless the user picks the order mail arrived in the folder. A date order needs SORT for flat lists, as the table above says. A folder of more than 10,000 messages is listed by date with one SORT over the folder, sent again only when a message arrives or goes. It is listed in the order its mail arrived instead when the server has no SORT or refuses it, or when the folder holds more than 100,000 messages.

### Searching All Folders

The search-results banner offers **Search All** on every IMAP account. With `MULTISEARCH`, ALPS sends one `ESEARCH IN (subscribed)`. Without it, ALPS selects and searches each subscribed folder in turn; with `SORT`, each folder answers its matches in date order, and ALPS reads the dates of only those that can reach the page shown. Unsubscribed folders are not searched. See [SEARCH.md](SEARCH.md#searching-all-folders) for the query syntax and how the results are listed.

### Folder Sharing (ACL)

**Share…** appears on a folder of the user's own when the server lists ACL and its NAMESPACE answer has an other-users namespace, since without one nobody the folder is shared with could reach it. On a folder in another namespace, it appears when the user holds the administer right `a` there.

The dialog offers three levels:

| Level | Shown as | Rights granted (RFC 4314) |
| --- | --- | --- |
| `read_only` | Can read | `lrs` |
| `read_write` | Can read and organise | `lrswite` |
| `full` | Full access | `lrswipkxte` |

None of them grants the administer right `a`, so a person a folder is shared with cannot share it further. Rights that match none of the levels, set by another client, are shown as "Custom access". The person is named by one email address, with no display name or angle brackets. `anyone`, identifiers that start with `-`, and the user's own address are refused.

The routes are `GET /mailboxes/{mbox}/sharing` (the user's rights and the other people with access), `PUT /mailboxes/{mbox}/sharing/{identifier}` with `{"level": "..."}`, and `DELETE /mailboxes/{mbox}/sharing/{identifier}`. Their errors are 501 `not_supported` (no ACL), 400 `invalid_identifier`, `self` or `invalid_level`, 404 `unknown_identifier` (the server does not know that person), and 422 `refused` (the server answered `BAD`, or `NO` without a response code).

### Storage Quota (QUOTA)

`GET /quota` sends `GETQUOTAROOT INBOX` and answers the usage and limit, in bytes, of the quota root that limits `STORAGE` and is fullest as a share of its limit. A STORAGE limit of 0 counts as full. The account menu shows the meter, warns from 80% ("Mailbox N% full"), and turns critical from 95% ("new mail may be refused").

---

## 4. Special-Use Folders

ALPS never creates special folders. The account must already have them.

**Filed by the backend.** ALPS stores each sent copy in Sent and each draft in Drafts. It finds them in a `LIST` of the user's own folders (not other people's, and not `\Noselect` placeholders):

- A folder carrying the special-use attribute, `\Sent` or `\Drafts` (RFC 6154), is used first.
- Otherwise ALPS takes a folder by name, compared in any case after the personal namespace prefix (such as `INBOX.`): `Sent` for Sent, and `Drafts`, or else `Draft`, for Drafts.
- Without NAMESPACE, only top-level folders are looked at.

Without a Sent folder, a send is answered as sent, with a warning that no copy was saved in Sent (section 7). Without a Drafts folder, draft saves fail.

**Used by the page.** Delete moves messages into Trash, Archive into Archive, and Report spam into Junk. The page finds those folders, and draws Sent, Drafts and the others in the sidebar, by the attributes `\Trash`, `\Archive`, `\Junk`, `\Sent`, `\Drafts` and `\All`. For a role no folder of the user's own carries as an attribute, it matches the folder's name in any case, after the personal namespace prefix (such as `INBOX.`): `Trash`, `Deleted` or `Deleted Items`, `Archive` or `Archives`, `Junk` or `Spam`, `Sent`, `Drafts` or `Draft`. When no folder has the role, the action names a folder called `Trash`, `Archive` or `Junk`, and the server refuses the move if that folder does not exist. Folders in other people's namespaces never take a role.

Mark the special folders with special-use attributes on the server: a folder that carries one is found by it, whatever its name.

**Deleting a folder.** In the sidebar, Delete immediately removes a personal folder with no messages or subfolders. A folder with mail or subfolders gets a Move to Trash prompt and can be restored with Undo. Inside Trash and in other people's namespaces, Delete still asks for confirmation before permanent deletion.

ALPS checks for subfolders with `LIST` and asks for the total message count with `STATUS` immediately before `DELETE`. IMAP has no conditional `DELETE`, so a message delivered between those two commands can still be lost.

---

## 5. When the Server Says `[LIMIT]`

ALPS treats a `NO [LIMIT]` (RFC 5530) as the server asking it to back off, not as a failure of the request:

- **Sign-in.** A `LOGIN` refused with `[LIMIT]` gets 503 `{"error":"connection_limit"}`, and the sign-in page says that too many connections are open to the account (section 1).
- **A session's own connection.** When a session has to reconnect and the server refuses it with `[LIMIT]`, a session that holds a background connection carries on with that one rather than ending. A session without one ends, and so does a session whose reconnect the server refuses with a bare `NO`. See `background_connection` in [CONFIGURATION.md](CONFIGURATION.md#12-session-limits).
- **Searches.** A search with a query whose SEARCH, SORT or ESEARCH the server refuses with `[LIMIT]` gets HTTP 429 `{"error":"search_rate_limited"}`. When the refusal's text names a wait, as `wait 42s` or `wait 1m5s`, ALPS adds `Retry-After` and `"retry_after"` in seconds. A refused THREAD does not get this answer: the results are listed flat instead. Nor does a listing, with a query or without, whose session ends because its reconnect was refused at the limit (the bullet above): it gets 503 `{"error":"mail_server_unavailable"}`, as every request does then.
- **Listings.** A folder listing without a query is never refused this way. When the server refuses its SORT or SEARCH, ALPS lists the folder by message number, and a refused THREAD gives a flat list.

See [SEARCH.md](SEARCH.md#when-the-mail-server-limits-searches) for what the user sees and [RATELIMIT.md](RATELIMIT.md#limits-set-by-the-mail-server) for how these differ from ALPS's own rate limits.

---

## 6. SMTP Submission

`[smtp] server` is required whatever the provider, `maildir` and `multi` included. Without it ALPS exits at startup with `no SMTP server specified in config file ([smtp] server)`.

| Scheme | Transport | Default port |
| --- | --- | --- |
| `smtps://` | Implicit TLS | 465 |
| `smtp://` | STARTTLS, required. The send fails if the server does not offer it. | 587 |
| `smtp+insecure://` | Plaintext, no TLS | 587 |

These ports apply to any host written without a port, a bracketed IPv6 address included. `[smtp] insecure = true` makes `smtp://` plaintext, including the `smtp://` URLs that `multi` names per domain. It does not relax certificate checks, and it never changes `smtps://`. TLS certificates are checked against the host's system roots. Over plaintext, the user's password crosses the network unencrypted.

`[smtp] client_cert_file` and `client_key_file` name a TLS client certificate that ALPS presents whenever the submission server asks for one, before `AUTH PLAIN`, as for IMAP (see [Client Certificates](#client-certificates)). A server that refuses it fails the send as a failed connection, which is tried again (below). The certificate goes to `[smtp] server` alone: a `multi` backend's `smtp` that names another host or port is sent none.

ALPS keeps no SMTP connection open. For each send it:

1. Connects. For `smtp://` it reads the greeting, says EHLO and upgrades with STARTTLS.
2. Says `EHLO localhost`, or `HELO` if the server answers EHLO with 500 or 502.
3. Authenticates with `AUTH PLAIN`, using the same username and password the user signed in with. ALPS sends it without checking the server's EHLO list, so the submission server must accept AUTH PLAIN and those credentials on that connection, which for `smtp://` is after STARTTLS.
4. Sends `MAIL FROM` with the address chosen in From (the account's own address or an identity, see section 8), one `RCPT TO` for each To, Cc and Bcc recipient, and the message. When the server lists `SIZE` (RFC 1870), `MAIL FROM` carries the message's size, and a message larger than the server's limit is not sent at all: the send gets 413 `message_too_large` (see [ATTACHMENTS.md](ATTACHMENTS.md)).
5. Sends `QUIT`, also when a command was refused or the send failed, waiting at most a second for its answer, and closes the connection.

Because `MAIL FROM` is the chosen From address, the submission server must let the login send as each of its identities' addresses.

**Timeouts.** `[server] smtp_timeout_sec` (default 30) limits the TCP connect, with the TLS handshake for `smtps://`. For `smtp://` it then limits the greeting, the first EHLO and STARTTLS together, and after that, for every scheme, each command and the server's answer to the message. A connection whose setup runs out of time is closed.

**Retries.** A send is tried up to 3 times in all, with pauses of 1 second and then 2 seconds, and on a fresh connection each time. It is tried again only after a failed connection or a temporary (4xx) reply. These are not tried again:

- refused credentials, which is any error reply to AUTH, 4xx included. The send gets 403 `{"error":"Forbidden"}`, and the server's reply is logged as a warning with the login it refused.
- a permanent (5xx) reply.
- a connection lost after the message was written, since the server may already have it, and a second attempt could deliver it twice.
- a send whose browser request has already gone away. Each attempt checks this before `MAIL FROM`.

Calendar invitations that ALPS mails itself (iMIP) are submitted the same way (see [CDAV.md](CDAV.md)).

### Per-Domain SMTP Under `multi`

With the `multi` provider, each `[provider.multi.domains."<domain>"]` table, each `[[provider.multi.routes]]` entry and `[provider.multi.default]` can set `smtp = "..."`, with the same schemes. A value that cannot be used stops startup. A login is routed by its domain, or by `default_domain` when it has none. A backend that names no `smtp` uses the global `[smtp] server`. A login that no domain table or route names, such as one reached through `template` or `autodiscover`, takes the `smtp` of `[provider.multi.default]`, and the global server when that names none. See [CONFIGURATION.md](CONFIGURATION.md#providermulti).

---

## 7. How a Message Is Sent

1. **The From is checked.** The server writes the From header itself, using the account's address, a saved identity or, where enabled, a one-off address (section 8).
2. **The message is submitted** over SMTP as in section 6. It goes out without a Bcc header; the Bcc recipients are only in the SMTP envelope.
3. **A reply marks the original.** The message replied to is flagged `\Answered`. If that fails, the failure is logged and the send still counts as done.
4. **ALPS files the sent copy itself.** It stores the message as submitted, with a Bcc header added when there were Bcc recipients so that the user can see who they were, flagged `\Seen`, with IMAP `APPEND` into the account's Sent folder (section 4). After a network error during the APPEND, ALPS does not store the copy again: on another connection it looks in Sent for the copy by its Message-ID and carries on when it is there. When it is not, the filing counts as failed, since the first APPEND may still complete.
5. **The draft is removed.** When the message was sent from a draft, that draft is deleted.

The draft is removed even when filing the copy failed, so that it cannot be sent a second time. Once the submission server has accepted the message, the send is answered as sent (200), whatever happens to the copy and the draft. When no Sent folder exists, or filing the copy or removing the draft fails, the answer carries a `warning`: `not_filed_in_sent`, `draft_not_removed`, or `not_filed_in_sent_and_draft_not_removed`. ALPS logs the failures (`Sent message cleanup: filing=... draft=...`). The composer closes, and the page shows the warning until the user dismisses it: "Message sent, but no copy could be saved in Sent.", or, when the draft is still there, a warning not to send it again.

Because ALPS files the sent copy over IMAP, the submission server should not also save a copy of each submitted message into Sent, or every sent message appears there twice.

Drafts are saved the same way, with `APPEND` into Drafts, flagged `\Seen` and `\Draft`, and with their Bcc header kept. The draft being replaced is then deleted, which on a server without UIDPLUS means a plain `EXPUNGE` (section 3). See [ATTACHMENTS.md](ATTACHMENTS.md) for how a draft save handles its attachments.

---

## 8. From Addresses and Identities

The account's own address is the login when it contains an `@`. Under `imap` and `multi`, a bare login is completed with `default_domain` when one is set ([CONFIGURATION.md](CONFIGURATION.md#providerimap)). Otherwise the login itself is the address. A message from it goes out under the display name in Settings > Identity.

**Identities** are the other addresses a user sends from, such as aliases. They are listed under Settings > Identity > Sending addresses, and are kept as the `identities` list in the account's `base.settings` record (section 2), not in an entry of their own. Each settings save checks them:

- at most `max_identities` identities (`[server]`, default 30, see [CONFIGURATION.md](CONFIGURATION.md#131-identity-limit)). An account that already has more, as after the limit was lowered, may save as many as it has, and no more.
- a name of at most 256 characters. An empty name means the account's display name is used.
- an address of at most 254 characters, written as one bare address, with no display name and no angle brackets.
- not the account's own address, and no address twice (compared in any case).

**The message list** leaves the account's address and its identities out of the names and avatars when other participants are present. For mail between the user's own addresses, it shows the first address alone.

**The composer's From menu** offers **Custom address…** by default, even without saved identities. A new message starts with the account's own address. Set `allow_custom_from = false` under `[smtp]` to limit the menu to the account and saved identities. With that setting, the menu is hidden when the account has no identities.

**One-off addresses.** Choose **From → Custom address…** to edit the address in place. The part before `@` is selected, so you can type a new name and keep the domain. Press Escape to undo the edit, or use the arrow beside the address to switch back to the account or a saved identity. An incomplete address blocks sending and saving to Drafts until corrected. For example, a mailbox with wildcard sending permission can use `ada.shop@example.com` for one purchase. ALPS uses the account's display name and keeps the address when you reopen the draft. It does not add an identity (except the first one for [an account without an address](#an-account-without-an-address)). Make sure replies to that address reach you.

**The sender of a reply.** Reply, Reply all and Forward start from the first of the account's address and its identities that the message names, in From, then To, then Cc, and from the account when it names none. Two cases can start a reply, but not a forward, from an address that is not saved. Both need `allow_custom_from`:

- **A message in Sent that left from a one-off address** is answered from that address, and to the people it was sent to.
- **A message sent to an unsaved address of the user's**, with **Settings > Identity > Reply from the address a message was sent to** turned on (`reply_from_received`, off by default). ALPS takes the address from To and Cc when the message names neither the account nor an identity, and exactly one recipient is on the domain of the account or of an identity. With several, any of them could be a colleague or a list, so the reply starts from the account. It also does when the address is not in To or Cc, as with a Bcc or most mailing lists. ALPS cannot tell a single colleague's address from one of the user's, as in a message to a colleague with the user in Bcc: the composer shows the sender, and the submission server decides whether it may be used. Reply all leaves the chosen address out of the recipients.

**The server's check.** When sending or saving a draft, the composer names only the address. ALPS checks the account and saved identities, refreshing the settings from the mail server on a miss in case another browser added an identity. It accepts an unlisted sender only with `allow_custom_from` enabled and only as one bare address subject to the same length and syntax checks as a saved identity. Otherwise it answers 403 `{"code":"sender_not_allowed"}`.

**The mail server has the final say.** The option applies to all accounts and all submission servers on the installation. Every submission server must check which addresses the authenticated login may use. ALPS uses the chosen address for both the From header and SMTP `MAIL FROM`. If the submission server refuses an alternate sender, ALPS returns `sender_not_allowed` and the composer stays open for correction. A permanent refusal of `MAIL FROM` counts, as does a later permanent refusal with an enhanced status code of 5.1.7 or 5.1.8, or with the text "sender address rejected". A refusal of the account's own address is reported as a failed send.

**Reply-To and Bcc myself** are per-account settings in the same record:

- `reply_to`: the composer adds the account's Reply-To only when sending from the account's own address, or from the identity that stands in for it. Replies to an identity or one-off address go back to that address. The server refuses a Reply-To that is not a valid address.
- `bcc_myself`: the composer adds the account's own address to Bcc when sending or saving a draft, unless it is already there. When the account's address is only a bare user name, the copy goes to the identity or one-off address the message is sent from.

### An account without an address

When the account's own address is only a bare user name, nothing can be sent from it.

- **While no address is saved**, a send from the account is answered with the same 403 `sender_not_allowed`, before any mail server is asked, and the composer asks for another From address. Drafts are still saved, without a From header until the user picks a sender.
- **The first address a message is sent from** is saved as an identity, so the user is asked only once. This is the one case in which a one-off address enters the settings.
- **The first identity in the list then stands in for the account.** New messages start from it, with the account's Reply-To, and the From menu no longer offers the user name.
- **When the account gets an address later**, as when the administrator sets `default_domain`, new messages start from that one. If it is also in the list of identities, the composer and the settings show it once, and it leaves the list with the next change the user makes there.
