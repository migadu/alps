# ALPS Configuration Reference

This document lists every configuration section and key ALPS reads, with its type, default and meaning. The configuration file uses the TOML format and is passed with `alps -config <path>`. [`config.example.toml`](../config.example.toml) is a commented example. The defaults below are what ALPS uses when a key is left out, and the example sets some keys to other values (for example `write_timeout_sec = 30`, and `output = "stderr"` and `format = "console"` in `[logging]`).

Keys and sections ALPS does not know are ignored, so a misspelt key (for example `write_timeout = 60`) keeps its default. ALPS logs a warning at startup for each one, once the log is open, naming the key but not its value: `Unknown configuration key: server.write_timeout (ignored)`. An unknown section is named, and so is each key in it. The tables whose keys are free-form are not checked: a plugin's `options`, and under `[provider] type = "multi"` the `password` table of a backend. The keys of a `[provider.<type>]` section for a type other than the one `[provider] type` selects are reported too. A known key with a value of the wrong type still stops startup, except inside a plugin's `options`, which are read leniently (see each option).

---

## 1. Server Configuration (`[server]`)
This section contains core settings for the ALPS HTTP server, session management, and limits.

| Option | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `addr` | String | `":1323"` | The address and port on which the server listens. |
| `debug` | Boolean | `false` | Debug mode. It changes the defaults of `[logging] format` (to console) and `level` (to debug), so with neither set ALPS logs console text at debug level. It also turns on protocol traces, which go through `[logging]` as `protocol trace` lines at debug level, with the protocol (`imap`, `caldav`, `carddav` or `managesieve`) in `protocol` and the exchange in `data`: the IMAP exchange of every IMAP backend (OR-ed with `[provider.imap] debug`), CalDAV and CardDAV requests and responses with their bodies, and the ManageSieve exchanges. They are logged only while `level` is debug. IMAP traces show the login name and a redaction marker in place of the authentication exchange. ManageSieve redacts the authentication argument. ALPS also redacts the `Authorization`, `Proxy-Authorization`, `Cookie` and `Set-Cookie` headers in the CalDAV and CardDAV traces. With it, the HTTP server's TLS handshake errors are logged at debug level; without it they are dropped. The traces carry message content and other sensitive traffic, so keep `debug` off in production. |
| `proxy_protocol_v2_from` | Array | `[]` | IPs or CIDRs of TCP proxies that must send a PROXY v2 header on `addr` before TLS or HTTP. A bare IP means `/32` or `/128`. ALPS skips blanks and stops at startup on an invalid entry. Other peers connect normally. See [TCP passthrough](TLS.md#tcp-passthrough-with-proxy-protocol-v2). |
| `trusted_proxies`| Array | `[]` | IPs or CIDR blocks of the reverse proxies in front of ALPS (e.g. `["127.0.0.1/32"]`). A bare IP means `/32` (IPv4) or `/128` (IPv6), blank entries are skipped, and any other entry that does not parse stops startup. Only from these peers does ALPS read `X-Forwarded-For` / `X-Real-IP` (the client address used by the rate limiter and the logs) and `X-Forwarded-Proto` / `X-Forwarded-Host` (the origin the CSRF check expects, and whether cookies are marked `Secure`). Set this for HTTP proxies forwarding these headers — see [Running behind a reverse proxy](TLS.md#5-reverse-proxies). |
| `trusted_origins`| Array | `[]` | (Optional) Additional origins accepted by the CSRF check, in addition to the one ALPS derives from the request (e.g. `["https://webmail.example.com"]`). Use when the proxy cannot set `X-Forwarded-Proto`/`X-Forwarded-Host`. |
| `hsts_include_subdomains` | Boolean | `false` | Extends the two-year HTTP Strict Transport Security policy sent on HTTPS responses to every subdomain of the host. Enable only if all subdomains support HTTPS. See [TLS](TLS.md#1-overview). |
| `enforce_domain` | String | None | (Optional) The one domain to open the webmail under, e.g. `"webmail.example.com"`, with a port when the public one is not 443. Opened under any other domain, ALPS redirects the browser there over HTTPS, at the same path. Requests that name an IP address, `localhost` or no host are answered as before. A value with a scheme or a path, an IP address, or a name without a dot stops startup. See [One Domain](TLS.md#6-one-domain) for certificates, proxies, open tabs and security keys. |
| `login_key` | String | None | (Optional) A Fernet key: 32 bytes, written in base64 (URL-safe or standard) or hex, as `Fernet.generate_key()` writes it (see `config.example.toml`). An invalid key stops startup (`invalid login key`). It encrypts the `alps_login_token` cookie, which restores a session after a restart within the original absolute deadline and up to 30 days with "Stay signed in after closing the browser" or `session_minutes` otherwise. Linked accounts also require it: linking is refused without it, and the stored credentials of linked accounts are encrypted with it. The separate CalDAV and CardDAV passwords users save in Settings are encrypted with it too: without it, those connections can use only the mail username and password. The secret of a user's authenticator app is encrypted with it as well: without it, no authenticator app can be added (see [WEBAUTHN.md](WEBAUTHN.md#authenticator-app-totp)). Without it, no session survives a restart. Changing it ends every kept sign-in, account links made under the old key stop working until the accounts are linked again, users have to enter their separate CalDAV and CardDAV passwords again, and each authenticator app has to be removed and added again after a sign-in with a security key or a recovery code. Every node serving the same hostname needs the same key. See [SESSIONS.md](SESSIONS.md) and [CDAV.md](CDAV.md#connections-in-settings). |
| `dav_allow_private_servers` | Boolean | `false` | Lets the CalDAV and CardDAV servers that users enter in Settings use the plain-HTTP schemes (`http+insecure://`, `caldav+insecure://`, `carddav+insecure://`) and loopback, private and other non-public addresses. Off, ALPS reaches those servers over HTTPS only, at public addresses only. The servers set in `[plugin.caldav]`, `[plugin.carddav]` and the `multi` backends are never restricted. See [CDAV.md](CDAV.md#personal-servers). |
| `temp_dir` | String | `$TMPDIR`, else `/tmp` (Unix) | (Optional) Sets `TMPDIR` for the whole ALPS process at startup. This moves attachment upload temp files (`multipart-*`) and the BIMI avatar cache (`alps-avatars`). Create the directory beforehand, readable only by the user ALPS runs as. With [`-pledge` on OpenBSD](OPERATIONS.md#8-restricting-the-process-on-openbsd), the directory must exist and resolve below the process's root. See [ATTACHMENTS.md](ATTACHMENTS.md). |
| `session_minutes` | Integer | `30` | The Auto-logout time, in minutes, of an account that has no Auto-logout time saved in its settings: a session that gets no request for that long ends with reason `idle`. For such an account `GET /settings` answers it as `auto_logout`, so Settings shows it (a value other than 15, 30, 60, 120 or 360 is listed as its number of minutes, beside those), and the page signs the user out after that long with no activity in any open tab. Saving other settings does not store it, so the account follows `session_minutes` until the user picks an Auto-logout time. A saved Auto-logout time (Never, 15, 30, 60, 120 or 360 minutes) replaces `session_minutes` and is capped only by `max_session_minutes`. 0 or a negative value means the default of 30. It is also the floor of `absolute_session_hours`. See [SESSIONS.md](SESSIONS.md#session-lifetime). |
| `max_session_minutes` | Integer | `0` (no cap) | The longest idle timeout a user can choose under Auto-logout: a longer choice is capped to it. "Never" becomes this value, or one year when it is unset. It does not bound a session's total life: that is `absolute_session_hours`. |
| `absolute_session_hours` | Integer | `168` (7 days) | The longest a session may live, however much it is used. It is floored at `session_minutes`. 0 or unset means the default, and any negative value (e.g. `-1`) disables the ceiling. A session that reaches it ends with reason `max-age`. |

### 1.1 HTTP Server Timeouts
These settings bound how long the server waits on a client, so slow or stalled connections do not hold its resources.

| Option | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `read_timeout_sec` | Integer | `10` | Max time allowed to read the entire HTTP request, headers and body. An attachment upload, or a message sent encrypted with files or images, that takes longer fails with 408 `upload_timed_out`. |
| `write_timeout_sec` | Integer | `60` | Runs from the end of a request's headers to the end of its response, so it bounds an upload's body, the handling and the response together. The example config sets 30. Contact lists and searches use their own five-minute write deadline ([CDAV.md](CDAV.md#4-frontend--synchronization)), and a search of all folders has at least a minute ([SEARCH.md](SEARCH.md#searching-all-folders)). For large attachments over slow links, raise both this and `read_timeout_sec`, or put a proxy in front that buffers request bodies. |
| `idle_timeout_sec` | Integer | `120` | Max time to wait for the next request when using HTTP keep-alive connections. |
| `imap_timeout_sec` | Integer | `30` | An alias of `[provider] timeout_sec`, used only when `[provider] type` is `"imap"` and `timeout_sec` is unset or 0. It is ignored for `"multi"` (set `[provider] timeout_sec` there) and for `"maildir"`. It then bounds what `timeout_sec` bounds: the connect, and the wait for each of the IMAP server's answers, LOGIN and every other command included (see [`[provider]`](#provider)). |
| `smtp_timeout_sec` | Integer | `30` | Bounds opening the connection (the TCP connect, with the TLS handshake for `smtps://`), then for `smtp://` the greeting, EHLO and STARTTLS together, and after that each SMTP command and the wait for the server's answer after the message data. |

0 or a negative value in any of these keys means its default. The event stream (`GET /events`) lifts both the read and the write deadline for itself.

### 1.2 Session Limits
Caps the number of concurrent sessions, which bounds the memory the sessions hold.

| Option | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `max_sessions` | Integer | `10000` | Max concurrent sessions on one node, across all users. At capacity, [session priority](SESSIONS.md#session-lifetime) and then least recent use determine which session ends. A pending sign-in cannot displace a signed-in browser. 0 keeps the default, and any negative value (e.g. `-1`) turns the cap off. |
| `max_sessions_per_user` | Integer | `10` | Max concurrent sessions of one user on one node. Counts the mailbox address case-insensitively and applies the same priority before the global limit. 0 keeps the default, and any negative value (e.g. `-1`) turns the cap off. |
| `background_connection` | Boolean | `true` | Each session opens a second mail connection, when first needed, for work the user is not waiting for (checks for new mail, sender verdicts, the search of Sent for a conversation's replies, draft saves, messages a conversation reads ahead) and for a search of all folders, and closes it after a minute unused; the next such work opens it again and waits for its sign-in. A session opens no more than this one beside its own. A connection it gave up on mid-command (the browser went away) stays open until that command returns; meanwhile the session opens no background connection, but its own work does not wait for a busy one and opens its own connection beside it. If the mail server refuses the second one, for instance at its per-user connection limit, the work runs on the session's own connection and the session goes on; with `push_new_mail` on, the second connection stays open while a mail page is, which costs more than speed (see [Pushing new mail](#14-pushing-new-mail)). A session whose own connection is refused at the limit carries on with its background connection when the server says why with `[LIMIT]` (RFC 5530), as Sora does; a server that refuses with a bare `NO` ends the session. `false` keeps one connection per session. |
| `push_new_mail` | Boolean | `false` | While a mail page is open, its session waits on its background connection for the mail server's news of the Inbox (IMAP IDLE) and pushes it to the page over an event stream (`GET /events`, Server-Sent Events), which then checks at once rather than at its next check. Pushed are messages that arrive in the Inbox or leave it; flags, and the other folders, come with the checks, which keep running at the user's interval. One tab of a browser holds the stream and tells the others. Needs `background_connection`, a mail server with IDLE, and a browser that offers `navigator.locks`, which browsers do only in a secure context: a deployment served over plain HTTP, other than on `localhost`, gets no push. See [Pushing new mail](#14-pushing-new-mail) for what it costs and what a reverse proxy must allow. |
| `condstore` | Boolean | `false` | Each mail connection asks the server to number the changes to its messages (IMAP CONDSTORE, RFC 7162), and a page of a folder whose messages are all still there has only the flags that changed read again, so a star or a read in another client is listed at the next check. A server that does not list CONDSTORE is used as with `condstore` off. See [Numbered changes](#15-numbered-changes). |
| `push_subscribed_folders` | Boolean | `false` | With `push_new_mail` on, the session also asks the mail server, on the same background connection, for the news of the subscribed folders (IMAP NOTIFY, RFC 5465), and pushes it as it pushes the Inbox's: a folder on screen is checked at once, and the sidebar's counts of the others follow. Pushed are messages that arrive in a folder or leave it, as for the Inbox; flags, the folders not subscribed and searches come with the checks, which run a third as often while the stream carries the folders' news (every 15 minutes at the default 5). Needs a mail server with NOTIFY: without it, or where it refuses, the Inbox alone is pushed. No connection is added; the cost is the mail server's (see [Pushing new mail](#14-pushing-new-mail)). |

### 1.3 Attachment Limits
| Option | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `max_attachment_mib` | Integer | `32` | Upper bound on raw attachment size per composer; reduced for advertised upstream message limits and MIME overhead. |
| `max_session_attachment_mib` | Integer | `128` | Max total attachment size uploaded across all composers in a single session. |
| `max_global_attachment_mib` | Integer | `1024` | Max total attachment size stored on the server across all users. |

0 or a negative value means the default, so none of these limits can be turned off. See [ATTACHMENTS.md](ATTACHMENTS.md) for how they are enforced.

### 1.3.1 Identity Limit
| Option | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `max_identities` | Integer | `30` | Most sending addresses (identities) an account may keep beside its own, in Settings > Identity. At most `100`: ALPS does not start with a higher value. |

0 or a negative value means the default. The identities are kept in the account's `base.settings` record, one METADATA entry on the mail server, so a higher limit lets that entry grow: check what your mail server allows an entry before raising it. Lowering the limit removes nothing: an account that has more keeps them, can still edit and remove them, and adds none until it is under the limit. See [From addresses and identities](MAIL_SERVER.md#8-from-addresses-and-identities).

### 1.4 Pushing new mail
`push_new_mail` is off by default, because of what it costs and what it asks of the network in front of ALPS:

- **Two IMAP connections for every open mail page.** Without push, a session's background connection closes after a minute unused, so a session mostly holds one. With push, every session with a mail page open holds two for as long as the page is open: its own and the background one, in IDLE on the Inbox. Every session connects from ALPS's one address, and mail servers count connections per user and address: Sora's example configuration allows `max_connections_per_user_per_ip = 5` (8 through its proxy), and `max_connections_per_ip = 200`, which, all ALPS's sessions coming from one address, is about 100 open mail pages across all users. So with push and the per-user limit, a user with mail open in two browsers holds four connections; a third signs in on the fifth and gets no push, its second connection refused; and a sign-in from a fourth is refused for the limit. ALPS gives way within a session (a session refused a connection of its own at the limit takes over its background connection), not across the sessions of an account: raise the per-user limits for ALPS's address, or keep push off.
- **The mail server works for every open page.** The server watches the Inbox for each connection in IDLE: Sora re-checks a mailbox in IDLE every 15 seconds (`idlePollInterval` in Sora's `server/imap/idle.go`), more work for each open session than the one status check every 5 minutes that a page makes by default. IDLE is begun again every 25 minutes: RFC 2177 asks clients to begin it again at least every 29, as a server may log off a client idle for 30 (RFC 3501 §5.4).
- **With `push_subscribed_folders`, the mail server watches every subscribed folder of every open page.** Sora's NOTIFY watch reads, every 15 seconds for each connection, the account's folder list and the counts of each subscribed folder (`notifyPollInterval` in Sora's `server/imap/notify.go`), more than the IDLE's look at the Inbox. It answers the NOTIFY with the counts of each folder it watches, once for each background connection. It tells of a flag set or cleared in a folder too, with the folder's counts unchanged, which ALPS passes over. When more than 100 folders changed between two looks it stops telling (`NOTIFICATIONOVERFLOW`); ALPS asks again at once, and the pages check, as when the stream comes up. A folder's first STATUS after the connection leaves it is checked against its last trustworthy UIDNEXT. If selected changes made that value unknown, ALPS checks conservatively once more; this can repeat a refresh, but does not miss an arrival balanced by an expunge.
- **The event stream is a long-lived HTTP request.** It stays open for as long as the page. A reverse proxy must not buffer it: ALPS answers with `Cache-Control: no-cache` and `X-Accel-Buffering: no`, which nginx honours; other proxies may need buffering turned off for `/events`. It must let the request stay open: ALPS writes a heartbeat (a comment line) every 20 seconds, which keeps it within the usual idle timeouts (nginx `proxy_read_timeout`, 60 s by default; HAProxy `timeout server`). ALPS's own `read_timeout_sec` and `write_timeout_sec` do not apply to it.
- **In a cluster the stream must reach the node holding the session**, as every request of the session already must, since that node holds its IMAP connections.
- **Only in a secure context.** One tab of a browser holds the stream, chosen with `navigator.locks`, which browsers offer only over HTTPS and on `localhost`: elsewhere no tab opens one, rather than every tab (browsers allow six HTTP/1.1 connections to a host, and a stream per tab would leave the tabs waiting for their own requests).

A failed or refused IDLE never signs anyone out: the pages check at their interval until it is back. It is tried again after a minute, then twice as long after each failure in a row, up to about half an hour.

### 1.5 Numbered changes
A session keeps the pages of a folder it has listed while the folder's counts (messages, unread, UIDVALIDITY and UIDNEXT) stay as they were read. Without `condstore`, a flag changed in another client that leaves the unread count as it was, such as a star, is not listed until the page expires (`ttl_minutes`); one that moves it, such as a message read, has every page of the folder read again in full.

With `condstore` on:

- **Each connection asks for it once.** Straight after sign-in, where the server lists CONDSTORE, ALPS sends `ENABLE CONDSTORE` (or, on a server without ENABLE, lets the first `STATUS` asking for `HIGHESTMODSEQ` turn it on). The server's own capability list is read: `IMAP4rev2` alone is not taken for CONDSTORE, which RFC 9051 does not include. QRESYNC is not turned on, even where the server lists it: under it the server reports messages taken out of the selected folder with `VANISHED`, which the IMAP client ALPS uses does not count down its messages for.
- **The counts carry the latest change.** The `STATUS` and `LIST-STATUS` ALPS sends ask for `HIGHESTMODSEQ` too, which costs no extra round trip, and `GET /mailboxes/{mbox}/status` answers it as `highestmodseq`. Change numbers are decimal strings in JSON, preserving the full 63-bit IMAP range through the browser; counts and UIDs remain numbers.
- **Only the flags are read again.** When the folder holds the messages a page was read with (the same UIDVALIDITY, as many messages, the same UIDNEXT) and only the change number moved, the next listing of the page sends one `UID FETCH <the page's messages> (FLAGS) (CHANGEDSINCE <the page's number>)` and lays what it answers over the page, instead of reading the page again. A read or a mark as unread keeps the folder's pages and the folder list; only the conversations held of the folder are dropped.
- **The pages notice.** A page reads its listing again when the change number moved, as it does when a count moves.
- **No STATUS for the selected folder while it is unchanged.** RFC 9051 asks a client not to send `STATUS` for the mailbox it has selected. A check of the folder selected on the connection it runs on, often the Inbox on the background connection, sends a `NOOP` and, in the same round trip, `UID FETCH 1:* (FLAGS) (CHANGEDSINCE <the number last read>)`. When the server tells of no message arriving or going and the `FETCH` answers none, the status read last stands; otherwise it is read with `STATUS`, which costs a second round trip. A flag change the server tells of on the `NOOP` is not relied on alone: the IMAP client may hand it on only after the `NOOP` has been answered, so the `FETCH` is what says it. `GET /mailboxes/{mbox}/status` with `with=` asks for its folders together: the selected one among them is checked this way, and the others with `STATUS`, all sent before the first answer is awaited.

What it costs: one round trip as each connection signs in, the session's own and its background one. A change made in ALPS moves the number too, so the check after it reads the page again, from the session and with that one `FETCH`.

### 1.6 Master users
A master user signs in to another user's mailbox with one login that holds the mailbox, a separator and the master user's name: `user@example.com@admin` on Sora, or `user@example.com*admin` on a Dovecot with `auth_master_user_separator = *`. ALPS sends the login to every server as it was given, and the servers decide who may sign in and what a master user may do. A submission server may refuse a master user's login, and then a master user cannot send.

With the separator, ALPS tells the mailbox from the master user's name, and the session's address is the mailbox's: the address a message is sent from and a meeting organized from, where the servers allow it, and the one ALPS recognizes as the user's own. Without it, the whole login is taken for the address, which is no address to send from.

| Option | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `master_user_separator` | String | None | The separator between the mailbox and the master user's name, such as `"@"` or `"*"`. It is looked for after a quoted local part. An `"@"` is looked for after the mailbox's own `@`. A login without it is the user's own. Unset, every login is the user's own. |

The multi provider routes a master user's login by the mailbox's domain. Under `imap` and `multi`, a mailbox without a domain is completed with `default_domain`, as a bare login is. The session limits, the usual login rate limits and the sign-in token still go by the login as given. The [separate limit on second-factor codes](RATELIMIT.md#3-username-based-rate-limits) follows the mailbox address.

---

## 2. Rate Limiting (`[server.rate_limit]`)
Limits how often passwords, authenticator codes and recovery codes can be tried. The limits apply to sign-in and to every other check of an account's password or code: the current password asked for by a password change and by changes to the second factor, sign-ins with an authenticator app's code or a recovery code, and the password given when linking another account. Each node counts on its own unless `[cluster]` is enabled. See [RATELIMIT.md](RATELIMIT.md) for what counts as an attempt and how lockouts work.

| Option | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `enabled` | Boolean | `true` | Enables or disables the rate limiter. Only `enabled = false` turns limiting off. |
| `ip_requests_per_minute` | Integer | `5` | Max attempts from one IP address in the last minute. Every recorded attempt counts: credentials accepted, credentials refused, or ended in an error (such as a mail server that cannot be reached). Reaching it refuses the address's further attempts with a wait of 60 seconds; it locks nothing. |
| `ip_requests_per_hour` | Integer | `20` | Max attempts from one IP address in the last hour whose credentials were refused. Successful attempts and attempts that ended in an error do not count, and a success from the address clears the count. Once the count has reached the limit, the address's next attempt is refused and locks the address out for `lockout_minutes`. |
| `username_fails_per_quarter`| Integer | `5` | Max refused attempts for one account in the last 15 minutes, from any address. Reaching it refuses the account's further attempts with a fixed wait of 15 minutes; it locks nothing. |
| `username_fails_per_hour` | Integer | `10` | Max refused attempts for one account in the last hour. Once it is reached, the account's next attempt is refused and locks the account out for `lockout_minutes`. A success for the account clears its failures and lifts its lockout. |
| `global_requests_per_second`| Integer | `100` | Max attempts recorded in the last second across all accounts and addresses: successes, refused credentials and errors alike, and in a cluster the attempts the other nodes report as well. Reaching it refuses every protected request with a wait of 1 second. |
| `lockout_minutes` | Integer | `15` | How long, in minutes, an address or an account stays locked out after reaching an hourly limit. |

Requests the limiter refuses are not counted in any tier, so retrying during a wait or a lockout does not extend it. A value of 0 or below in any of the integer keys, `lockout_minutes` included, keeps that key's default, so no single tier can be turned off.

---

## 3. Caching (`[cache]`)
Controls the application-level data cache.

| Option | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `enabled` | Boolean | `true` | `false` keeps cached items for one second instead of `ttl_minutes`, which comes close to no cache. |
| `ttl_minutes` | Integer | `10` | Time-to-live for cached items before they expire. |
| `max_part_kib` | Integer | `1024` | The largest message part, in KiB, kept in the cache. A larger part (a large attachment, most often) is read from the mail server again each time it is asked for, rather than held in memory. The browser keeps its own copy, which it revalidates without the part being read again. |

0 or a negative value in `ttl_minutes` or `max_part_kib` means the default.

---

## 4. Logging (`[logging]`)
Configures output destination, format, and verbosity.

Each key has its default whether or not the others are set: an omitted `output` is stdout, an omitted `format` is console with `[server] debug` on and JSON otherwise, and an omitted `level` is debug with `debug` on and info otherwise. With no `[logging]` keys at all, ALPS therefore logs to stdout: JSON at `info`, or console text at `debug` when `[server] debug` is on.

| Option | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `output` | String | `"stdout"` | Choose `"stdout"`, `"stderr"`, `"syslog"` (facility daemon, tag `alps`, with debug, info, warning or err priority according to the level), or a file path like `"/var/log/alps.log"`. A file is created with mode 0644 in a directory that must already exist. A file that cannot be opened, or a syslog that cannot be reached, falls back to stderr. With [`-pledge` on OpenBSD](OPERATIONS.md#8-restricting-the-process-on-openbsd), ALPS refuses syslog and symbolic links anywhere in the log path. ALPS reopens the file on `SIGHUP`, so a rotation tool such as newsyslog or logrotate can signal it after moving the file aside (see [OPERATIONS.md](OPERATIONS.md)). |
| `format` | String | `"json"`, or `"console"` when `[server] debug = true` | Log format. Exactly `"json"` gives JSON lines, for production. Any other value gives console text (key=value). |
| `level` | String | `"info"`, or `"debug"` when `[server] debug = true` | Minimum log severity: `"debug"`, `"info"`, `"warn"` (or `"warning"`), or `"error"`, in any case. An unknown value means info. |
| `access` | Boolean | `true` | Logs one `request` line per HTTP request at `info`: method, path (without the query string), status, bytes, `duration_ms`, client `ip` and, once signed in, `user` and `session`. |

Once an HTTP response has started, ALPS keeps its status and body as sent. It logs a client disconnect during that response at debug level and other handler errors at error level.

What is logged about users, whatever `access` says:

| Message | Level | Fields |
| :--- | :--- | :--- |
| `sign-in` | info | `user`, `ip`, `session`, `2fa`, `remember`, `restored`, `agent` |
| `sign-in awaits second factor` | info | `user`, `ip`, `session` |
| `sign-in failed` | warn | `user`, `ip`, `reason` (`bad credentials`, `rate limited`, `connection limit`, `second factor refused`, `authenticator code refused`, `recovery code refused`, `error`), plus `agent`, `detail`, `session` or `error`. With `bad credentials`, `error` says why the login was refused, such as the mail server's answer or, under `multi`, `no mail provider configured for domain ...`; the password is never logged |
| `session restored` | info | `user`, `ip`, `session` — a browser signed back in with its login token, e.g. after a restart |
| `session not restored` | warn | `user`, `ip`, `error` — a login token could not restore a session because the mail server failed (not because the password was refused) |
| `account switch` | info | `user`, `to`, `ip`, `session` (the new one), `2fa_trusted` |
| `account switch awaits second factor` | info | `user`, `to`, `ip`, `session` (the new one) |
| `session ended` | info | `user`, `session`, `duration`, `reason` (`sign-out`, `idle`, `max-age`, `switched`, `evicted`, `auth-error`, `mail-server-unavailable`) |

A `sign-in` completed with a second factor also carries `factor` (`security key`, `authenticator app` or `recovery code`, the last with `recovery_codes_left`).

`session` is a short hash of the session token, which ties a session's lines together; the token itself is never logged. `ip` is the client address used by the rate limiter, including addresses received through [configured proxies](RATELIMIT.md#client-addresses-behind-a-proxy).

Only the errors found before the log is opened go elsewhere, to stderr. Everything else follows `output`, `format` and `level`: the TLS manager's and the cluster's lines, the IMAP provider's warnings, the notes the IMAP provider logs at debug level when debug is on, and the protocol traces of `[server] debug` and `[provider.imap] debug`. The traces are debug lines, so a `level` above debug leaves them out, as the example's `level = "info"` does.

---

## 5. WebAuthn (`[webauthn]`)
Settings required for WebAuthn (Two-Factor Authentication).

| Option | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `rpid` | String | Hostname of the matched origin | Set a fixed RP ID to share keys between trusted subdomains, for example `"example.com"`. |
| `display_name` | String | `"Alps Webmail"` | The application name displayed during authentication. |
| `origins` | Array | Built-in Let's Encrypt domains on HTTPS port 443 when `rpid` is unset, otherwise localhost | Exact browser origins including scheme and any non-default port, without a trailing slash. An explicit list replaces the defaults. |

When both `origins` and `rpid` are omitted and ALPS serves TLS with `provider = "letsencrypt"`, every valid hostname in `[tls.letsencrypt] domains` supplies one HTTPS origin. With `rpid` omitted, ALPS uses the matched hostname as the RP ID. Set `origins` to restrict the list, use another public port, or configure a fixed `rpid`. When there are no inherited or explicit origins, including with `origins = []`, ALPS allows only `http://localhost:1323` and `http://localhost:5173`. See [WebAuthn](WEBAUTHN.md) for examples and how to preserve existing keys.

---

## 6. TLS Configuration (`[tls]`)
Handles Transport Layer Security for secure connections.

| Option | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `enabled` | Boolean | `false` | Enables TLS termination in ALPS. Leave it off behind a TLS-terminating reverse proxy. |
| `provider` | String | None (required when enabled) | Exactly `"file"` (manual certs) or `"letsencrypt"` (automatic ACME). Any other value, or none, stops startup. |
| `cert_file` | String | None | Path to the TLS certificate chain (required if provider is `"file"`). |
| `key_file` | String | None | Path to the TLS private key (required if provider is `"file"`). |

With `"file"`, the pair is read once at startup: a renewed certificate takes effect after a restart (`SIGHUP` only reopens the log file). Both providers accept TLS 1.2 and later. See [TLS.md](TLS.md).

### 6.1 Let's Encrypt (`[tls.letsencrypt]`)
| Option | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `email` | String | None (required) | Email address for ACME registration. Start-up fails without it. |
| `domains` | Array | None (required) | List at least one hostname for certificates. These names also supply the default [WebAuthn origins](#5-webauthn-webauthn). Only the listed domains get certificates, and a handshake whose SNI is an IP address is refused. A handshake without SNI, as a client connecting to an IP address usually sends, gets the `default_domain` certificate. |
| `default_domain` | String | The first entry of `domains` | (Optional) Domain used for connections that send no SNI. |
| `storage_provider`| String | `"s3"` | `"s3"`: certificates are shared through the `[tls.letsencrypt.s3]` bucket, with a local copy in `cache_dir`. The bucket must be reachable at startup, or ALPS does not start. `"file"`: `cache_dir` only, for a single node. Any other value stops startup. Because the default is `"s3"`, a single node without an S3 bucket must set `storage_provider = "file"`. With `[cluster]` enabled it must be `"s3"`. |
| `cache_dir` | String | `"cert-cache"`| Local filesystem cache directory for certificates. A relative path is relative to the working directory of the ALPS process. |
| `sync_interval_minutes`| Integer | `5` | How often a node uploads to S3 the certificates it could store only in `cache_dir` while S3 was failing. A check with nothing waiting for upload does nothing, so this interval is not how a node learns of a renewed certificate. A node looks for a certificate in S3 when it loads the certificate into memory (with no copy in `cache_dir`, or a copy already inside its renewal window) and when the certificate's renewal comes due; a copy inside its renewal window is compared with S3 at most once an hour (see [TLS.md](TLS.md#s3-storage-multi-node--cluster)). Applies only to `"s3"`; zero or a negative value means 5. |
| `acme_http_addr` | String | `":80"` | Address for the HTTP-01 challenge handler. Every node runs it, the followers of a cluster included. It answers other requests with 404, or with `[server] enforce_domain` set redirects them to that domain over HTTPS. It uses the `[server]` `read_timeout_sec`, `write_timeout_sec` and `idle_timeout_sec`, and a shutdown drains it together with `[server] addr` (see [OPERATIONS.md](OPERATIONS.md#sigint-and-sigterm)). |
| `directory_url` | String | `""` (Let's Encrypt production) | An ACME directory URL, such as Let's Encrypt staging. Any other URL than production gets its own `cache_dir`, suffixed with a hash of the URL, and its own S3 folder under `prefix`, named after the same hash (see [TLS.md](TLS.md#staging-directory-and-rsa-certificates)), so its certificates stay apart from production ones. |
| `warm_rsa_certs` | Boolean | `false` | Also pre-issue RSA certificates beside the ECDSA ones. |

### 6.2 Let's Encrypt S3 Storage (`[tls.letsencrypt.s3]`)
| Option | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `endpoint` | String | None (AWS S3) | S3-compatible endpoint (e.g., `"minio.example.com:9000"`). An endpoint without a scheme gets `https://`, and requests to it use path-style addressing. Leave it unset for AWS S3. |
| `bucket` | String | None | Name of the bucket to store certs. It is checked at startup, and ALPS does not start if it cannot be reached. |
| `access_key` | String | None | (Optional) S3 access key. Used only when `secret_key` is set too; otherwise the AWS default credential chain applies (environment, shared configuration, instance role). |
| `secret_key` | String | None | (Optional) S3 secret key. See `access_key`. |
| `region` | String | `us-east-1` with an `endpoint` | (Optional) S3 region. Without an `endpoint`, the AWS SDK resolves it on its own. |
| `prefix` | String | None | (Optional) The folder in the bucket that holds the certificates. `"alps"` and `"alps/"` both store them under `alps/`. Unset, they are stored at the bucket root. |

---

## 7. Cluster (`[cluster]`)
For any deployment of several ALPS nodes, not only one using Let's Encrypt. The cluster elects the leader that keeps the shared Let's Encrypt certificates issued and renewed, shares sign-in rate-limit events between the nodes (without it each node counts alone), and tells the other nodes when an account enrols a security key. With Let's Encrypt it requires `storage_provider = "s3"`. If the cluster cannot start, ALPS exits rather than running as a single node, and a node whose startup fails after it has joined leaves the cluster before it exits. In a cluster, recovery codes are offered only to accounts whose 2FA record is kept in the mail server's IMAP METADATA. See [CLUSTER.md](CLUSTER.md), [RATELIMIT.md](RATELIMIT.md) and [WEBAUTHN_COORDINATION.md](WEBAUTHN_COORDINATION.md).

| Option | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `enabled` | Boolean | `false` | Enables cluster gossip protocol. |
| `node_id` | String | The host name | Must be unique per node. The member with the lexicographically smallest `node_id` is the leader, and that node takes the leadership whenever it rejoins. With Let's Encrypt, the leader issues and renews every domain's certificate ahead of need, and only the certificates the leader obtains are stored, in S3 and `cache_dir`; the followers read them from there. A follower places an ACME order of its own when it finds no certificate, or when its renewal comes due before the leader's renewed certificate is in S3. A certificate a follower obtains on a miss is served from memory and not stored; one it obtains at renewal is dropped, and the renewal is tried again 30 to 60 minutes later. Changing a node's `node_id` can move the leadership, so keep it stable. |
| `bind` | String | `"0.0.0.0"`| The IPv4 or IPv6 address to listen on for gossip, optionally with a port (`"10.0.0.1:7946"`, `"[2001:db8::1]:7946"`), which then wins over `port`. With `0.0.0.0` or `::` the node advertises an automatically detected private IP (with `::` on OpenBSD and DragonFly, where a listener on `::` serves IPv6 only, a private IPv6 address); with a specific address it binds to and advertises that address. Anything else, such as a host name or an interface name, stops startup (`cluster.bind: ...`). |
| `port` | Integer | `7946` | Gossip protocol port, used over TCP and UDP. 0 means 7946. The port in use, from `bind` or from this key, must be 1 to 65535, or startup stops. |
| `secret_key` | String | None (required) | Key that encrypts and authenticates the gossip: standard base64 that decodes to exactly 32 bytes (e.g. `openssl rand -base64 32`), the same on every node. Required unless `allow_insecure = true`. The environment variable `CLUSTER_SECRET_KEY`, when set, takes precedence over this value. |
| `allow_insecure` | Boolean | `false` | Permits gossip without `secret_key`, unencrypted and unauthenticated, for a fully trusted network only. |
| `peers` | Array | None | The other nodes' gossip addresses (e.g., `["node2:7946", "node3:7946"]`). A peer without a port uses this node's `port`. Joined at startup and every 30 seconds; a literal IP address already among this node's members is skipped. Host names are retried so DNS can discover missing nodes, and only membership growth is logged as a rejoin at info level ([CLUSTER.md](CLUSTER.md#peers)). |

---

## 8. Provider & Servers
Configures the backend mail services.

### `[provider]`

| Option | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `type` | String | `"imap"` | Mail provider protocol (`"imap"`, `"maildir"`, or `"multi"`). |
| `timeout_sec` | Integer | `30` | Timeout of the IMAP backends, in seconds: the TCP connect (plus the TLS handshake for `imaps://`), and the wait for each of the server's answers: the greeting, LOGIN and every later command. A fetched message, or a part of one, has a fixed 5 minutes to arrive instead. ALPS's own waits for the answers to IDLE, DONE, ENABLE, NOTIFY, the STATUS after an IDLE, and the STATUS and UID lookup around an APPEND to a server without UIDPLUS use the same limit. An answer that does not come in time closes the connection. With `multi` it applies to every backend; `maildir` ignores it. For the `imap` provider, `[server] imap_timeout_sec` is used in its place when `timeout_sec` is unset or 0. |

A `[provider.<type>]` section matching `type` is required.

### `[provider.imap]`
| Option | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `server` | String | None | Direct URL to IMAP server (e.g. `"imaps://imap.example.com:993"`). Required, and must carry a scheme: `imaps://` (implicit TLS, default port 993), `imap://` (STARTTLS required, default port 143) or `imap+insecure://` (implies `insecure`). |
| `default_domain` | String | None | The domain of the address a bare username stands for, for a server that signs users in with a username lacking `@domain`. The user still signs in with the bare username, but `username@default_domain` is the user's address: messages are sent from it and meetings are organized from it. A login that contains an `@` is not changed. A value that is not a domain stops startup. |
| `insecure` | Boolean | `false` | Allows a plaintext connection, with no TLS and no STARTTLS, on `imap://`, the same as the `imap+insecure://` scheme. The password then crosses the network in clear text. It has no effect on `imaps://`. It does not relax certificate verification, which is never turned off for IMAP: a server with a private CA needs that CA in the host's trust store (see [Environment variables](#11-environment-variables)). |
| `client_cert_file`, `client_key_file` | String | None | A TLS client certificate and its private key, as PEM files, for a server that asks for one. The certificate file holds the certificate, followed by any intermediates. Set both or neither: one without the other, a file that cannot be read, a key that does not match the certificate, or a certificate for a plaintext connection (`imap+insecure://`, or `imap://` with `insecure`) stops startup. ALPS presents it whenever the server asks, on `imaps://` and STARTTLS alike, and still signs in with the user's password: the certificate identifies the ALPS installation, not the user, and every session presents the same one. The files are read once, at startup, so a renewed certificate takes effect after a restart. See [MAIL_SERVER.md](MAIL_SERVER.md#client-certificates). |
| `debug` | Boolean | `false` | Log the IMAP protocol exchange for this provider, through `[logging]` at debug level, so only while `[logging] level` is debug. OR-ed with `[server] debug`. Dumps message content and other sensitive traffic, so keep it off in production. |
| `authserv_ids` | Array | `[]` | Authserv-ids of the receiving mail servers whose `Authentication-Results` field is trusted for a message's verdict (e.g. `["mx.example.com"]`). Matched in any case. That verdict drives the sender's BIMI logo, the sender badge (verified on a DMARC or BIMI pass, failed on a failing DMARC, DKIM or SPF result with no pass) and the written warning shown above a message that failed. Empty means the topmost field is read, so a message the server did not stamp is judged by a field its sender wrote. |

### `[provider.maildir]`
| Option | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `auth_passwd_file`| String | None | Path to the Dovecot-style authentication password file. **Required**; startup fails without it. |
| `path` | String | None | (Optional) A pattern for each user's own maildir, not a root shared by all users. ALPS replaces `%u` (the local part, or the whole login when it has no `@`), `%d` (the domain, empty when the login has no `@`) and `%n` (the whole login), and the result is the user's maildir itself: the directory holding `cur`, `new`, `tmp`, the `.Folder` directories and `alps_store.json`. ALPS adds nothing to it, so include `%n`, or `%u` (together with `%d` when logins span several domains); otherwise several accounts share one maildir. When unset, each user's maildir is `<home>/Maildir`, with `<home>` from the user's entry in `auth_passwd_file`. See [MAILDIR.md](MAILDIR.md#the-maildir-path). |

### `[provider.multi]`
Routes incoming user logins across multiple email backends. Domain resolution priority:
1. **Explicit Domain Mapping**: `[provider.multi.domains."example.com"]` (any provider type like `imap` or `maildir`).
2. **Grouped Routes**: `[[provider.multi.routes]]` matching the domain from `domains = ["d1.com", "d2.com"]`.
3. **Template Pattern**: `template = "imaps://mail.%d:993"` where `%d` is replaced with the user's domain (also supports `%u` for the local part, checked as described under `template` below).
4. **RFC 6186 DNS Autodiscovery**: `autodiscover = true` queries `_imaps._tcp.<domain>` then `_imap._tcp.<domain>` SRV records for domains listed in `autodiscover_domains`. A target that resolves to a private, loopback or other non-public address is skipped (see the allowlist paragraph below).
5. **Default Fallback Provider**: `[provider.multi.default]` used if no previous rules match. When the template or autodiscovery applies to a domain, a failure there (a server that cannot be reached, a lookup that finds no usable record) ends the sign-in: routing does not go on to `default`.

| Option | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `default_domain` | String | None | Fallback domain assumed if a user logs in with a username lacking `@domain`. The user still signs in with the bare username, but `username@default_domain` is the user's address: messages are sent from it and meetings are organized from it. |
| `template` | String | None | Server URL pattern containing `%d` (domain) or `%u` (local part). A template holding `%n` stops startup, because a full login cannot form a server host name. The domain must be a host name of dot-separated labels of lowercase letters, digits and inner hyphens (the login's domain is lowercased first). When the template holds `%u`, the local part must be 1 to 128 ASCII characters with no space, control character or any of `: / ? # @ [ ] \ %`. A login that fails either check is refused as wrong credentials. |
| `template_domains` | Array of Strings | `[]` | Domain allowlist for template routing. Required when `template` is set, and startup stops without it: the template builds a server address out of the login, so an unlisted domain never matches and routing falls through to the next rule. |
| `autodiscover` | Boolean | `false` | Automatically look up RFC 6186 DNS SRV records for IMAP servers. |
| `autodiscover_domains` | Array of Strings | `[]` | Domain allowlist for autodiscovery. Required when `autodiscover = true`, and startup stops without it: the lookup lets a domain's DNS choose the server ALPS connects to, so an unlisted domain is never looked up and routing falls through to `default`. |
| `domains` | Table | None | Map of domain strings to provider configurations (e.g. `[provider.multi.domains."example.com"]`). |
| `smtp`, `carddav`, `caldav`, `managesieve` | String | None | Set *inside* a `domains` entry, a `routes` entry or `default`: the endpoint logins that land there should use. Each takes the same URL form as its global counterpart and is checked at startup by the same rules: one that cannot be used stops startup, with an error naming the entry and the service. Omitted, that backend defers to the matching global setting. |
| `password` | Table | None | A sub-table of a backend (`[provider.multi.routes.password]`), replacing `[plugin.password.options]` for logins that land there. Replaced whole, not merged: separate backends mean separate admin APIs and credentials. |
| `routes` | Array of Tables | None | Grouped routes specifying `domains` list and provider configuration. |
| `default` | Table | None | Fallback provider configuration table when no domain match occurs. |

Each `[provider.multi.domains."d"]`, each `[[provider.multi.routes]]` entry and `[provider.multi.default]` takes `type` (default `"imap"`) plus that provider's own keys: `server`, `insecure`, `client_cert_file`, `client_key_file`, `debug` and `authserv_ids` for `imap`; `auth_passwd_file` and `path` for `maildir`. They also take the `smtp`, `carddav`, `caldav` and `managesieve` endpoints and a `password` sub-table. `default_domain` belongs in `[provider.multi]` itself, and one in any of these tables stops startup. A `routes` entry without `domains`, a value of the wrong type in any of these tables (a `password` that is not a table included), or a `multi` section with none of `domains`, `routes`, `template`, `autodiscover` and `default`, stops startup. An `imap` backend presents only the client certificate it names itself, not that of `[provider.imap]` or of another backend. Backends reached through `template` or `autodiscover` are always IMAP, with no `authserv_ids`, `insecure`, client certificate or `debug` of their own (only `[server] debug` applies), and a template that does not form an `imaps://`, `imap://` or `imap+insecure://` URL with a host stops startup. Each ALPS process caches the autodiscovery result for a domain: an answer for 15 minutes, a failed lookup for 30 seconds. `[provider] timeout_sec` applies to every backend.

A single IMAP server whose users sign in with bare usernames does not need `multi`: [`[provider.imap]`](#providerimap) takes a `default_domain` of its own. With `maildir`, or without a `default_domain`, ALPS knows no address for a bare username, and the user cannot send from the account itself. The calendar then organizes from the first address the CalDAV server lists for the user (`calendar-user-address-set`), when it lists one.

Every backend a login touches follows the domain that chose its mail store, so a user does not read from one host and then send, sync contacts or calendars, edit filters or change a password somewhere unrelated. A backend that names no endpoint for a service defers to that service's global setting rather than borrowing one from an unrelated backend; domains reached by `template` or `autodiscover` have no entry of their own and fall to `default`, then to the global setting. With `type = "multi"`, the `caldav`, `carddav` and `managesieve` plugins load without a global `server` when some backend names their endpoint, provided `enabled` lets them through (see [Plugins](#9-plugins-pluginname)). A login whose backend names no endpoint for a service, with no global server, gets that service as not configured. `[smtp] server` stays required even when every backend names its own `smtp`.

The CalDAV endpoint named here must carry a scheme. Start-up can fall back to DNS discovery for the global `[plugin.caldav] server`, but a login must not cost a discovery round trip, so a per-backend endpoint without a scheme, or with a scheme CalDAV does not take, stops startup.

Both allowlists accept an entry `"*"`, which matches every domain. With it, any login chooses the server ALPS connects to, through the template or its domain's DNS, so use it only on a deployment that untrusted users cannot reach. The addresses the remote-content proxy refuses stay refused either way: loopback, private, link-local, multicast and unspecified addresses, `0.0.0.0/8`, CGNAT (`100.64.0.0/10`), `192.0.0.0/24`, `198.18.0.0/15` and `240.0.0.0/4`, broadcast included (see [The Address Check](OPERATIONS.md#the-address-check)). The check is made again against the address each connection reaches. A domain not on a list misses that rule, and routing goes on to the next one.


### `[smtp]`
Configures the SMTP server used for sending emails.

| Option | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `server` | String | None (required) | SMTP server URI (e.g., `"smtps://smtp.example.com:465"`, `"smtps://[2001:db8::1]"`). Start-up fails without it, even when every `[provider.multi]` backend names its own `smtp`. It must carry a scheme: `smtps://` (implicit TLS, default port 465), `smtp://` (STARTTLS required, default port 587) or `smtp+insecure://` (plaintext, default port 587). Any host without a port, bracketed IPv6 included, gets these defaults. |
| `allow_custom_from` | Boolean | `true` | Offers **Custom address…** in the composer's From menu for all accounts, including those on `[provider.multi]` backends. Set to `false` to limit the menu to the account and saved identities. Each submission server must enforce the authenticated user's sender permissions. See [From addresses and identities](MAIL_SERVER.md#8-from-addresses-and-identities). |
| `insecure` | Boolean | `false` | Allows a plaintext connection, with no TLS and no STARTTLS, on `smtp://`, the same as the `smtp+insecure://` scheme. The password then crosses the network in clear text. It has no effect on `smtps://`. Certificate verification is never turned off for SMTP. |
| `client_cert_file`, `client_key_file` | String | None | A TLS client certificate and its private key, as PEM files, presented to `server` whenever it asks for one, on `smtps://` and STARTTLS alike. The same rules as for [`[provider.imap]`](#providerimap) apply: both or neither, a certificate for a plaintext connection stops startup, `AUTH PLAIN` with the user's password still follows, and the files are read once, at startup. It is presented to `server` alone, and to a `[provider.multi]` backend's `smtp` only where that names the same host and port; another submission server is sent none. See [MAIL_SERVER.md](MAIL_SERVER.md#client-certificates). |

See [MAIL_SERVER.md](MAIL_SERVER.md) for what ALPS needs from the IMAP and SMTP servers.

---

## 9. Plugins (`[plugin.<name>]`)
Each plugin may have a configuration section. Common properties:
- `enabled`: Boolean. It selects which plugins load (see below): `enabled = false` keeps a plugin out, `enabled = true` puts it on an allow-list, and a section that leaves `enabled` out keeps the plugin's defaults. The `password` plugin loads only with `enabled = true`.
- `server`: URL of the backend service (used by CalDAV, CardDAV, ManageSieve).
- `options`: Map of plugin-specific settings.

Which plugins load is decided at startup in two steps:
1. **`enabled` decides which plugins may load.** `base` always loads, whatever its section says. A plugin whose section says `enabled = false` does not load. While no section sets `enabled = true`, every other plugin may load, whether its section leaves `enabled` out or it has no section, except `password`, which needs `enabled = true`. As soon as one section sets `enabled = true`, those sections form an allow-list, and only `base` and the plugins whose own sections set `enabled = true` may load: a plugin without a section, or whose section leaves `enabled` out, is then left out too. A plugin left out here is not set up at all: its `server` and `options` are not read, and the shipped plugins log nothing for it.
2. **Each plugin that may load is set up.** `base` and `gpg` always are, and `password` only when an `endpoint` or `command` is configured, in its options or in a `[provider.multi]` backend's `password` block. `caldav` and `carddav` are set up when they have a section, with or without a `server`, or when a `[provider.multi]` backend names their endpoint. `managesieve` is set up only when its section sets `server` or a backend names a `managesieve` endpoint; a section with neither leaves it out, and startup logs `ManageSieve enabled without a server or routed endpoint; plugin disabled`. A `server` is parsed in this step, so one that cannot be used stops startup (a `caldav` bare host whose DNS discovery fails sets the plugin up without a server instead).

Each name on the allow-list that has not loaded after these steps is then logged as a warning, once: `Enabled plugin "<name>" did not load; check its name and backend configuration`. That covers a misspelt section name, such as `[plugin.carddv]`, and a plugin that step 2 leaves out, such as `managesieve` without a server.

Then:
- A `caldav` or `carddav` plugin loaded without a `server` gives a user whose `multi` backend names no endpoint only its Settings section, where the user can set up a server of their own; Calendar and Tasks, or Contacts, appear once there is one (see [CDAV.md](CDAV.md#connections-in-settings)). `managesieve` fails each request as not configured for a login whose backend names no endpoint when another backend's endpoint loaded it. `config.example.toml` enables all three with their `server` lines commented out, so CalDAV and CardDAV load without a default server and ManageSieve stays off, with the two startup lines above.
- The `password` plugin loads only with `[plugin.password] enabled = true`, which also turns on the allow-list of step 1, so a configuration with password change sets `enabled = true` for every other plugin it wants as well. Without it, Settings offers no Password page.

### Core Plugins
| Plugin Name | Description | Key Settings |
| :--- | :--- | :--- |
| `base` | Core email functionality. | None |
| `caldav` | Calendar support. | `server`, `options.week_start` |
| `carddav` | Contacts support. | `server` |
| `managesieve` | Email filters and the auto-reply (Sieve `vacation`). | `server` |
| `gpg` | End-to-End Encryption. | None |
| `password` | Password change, see below. | `enabled`, `options` |

### Endpoint Schemes (`server`)
- **caldav**: `caldavs://` or `https://` (HTTPS); `caldav+insecure://`, `http+insecure://` or `http://` (HTTP). A bare host name, with no port or path, is resolved by CalDAV DNS discovery at startup, and if discovery fails the plugin loads without a server, with a log line. Any other value, such as another scheme, a host and port without a scheme, or a URL without a host, stops startup. A per-backend endpoint under `multi` must carry one of these schemes.
- **carddav**: `carddavs://` or `https://` (HTTPS); `carddav+insecure://`, `http+insecure://` or `http://` (HTTP). A scheme is required: a bare host, another scheme, or a URL without a host stops startup.
- **managesieve**: `managesieves://`, `managesieve://`, `sieve://` or a bare host name all open a plain TCP connection (default port 4190) and require STARTTLS before authenticating; `managesieves://` is not implicit TLS. `managesieve+insecure://` or `sieve+insecure://` allow a connection without TLS to a server that offers no STARTTLS. A server that offers it is upgraded, and its certificate verified, as on the other schemes. Any other scheme, or a URL without a host, stops startup.

The CalDAV and CardDAV servers that users enter in Settings take fewer schemes (see [CDAV.md](CDAV.md#personal-servers) and `dav_allow_private_servers` in [section 1](#1-server-configuration-server)). See [CDAV.md](CDAV.md) for contacts and calendars and [FILTERS.md](FILTERS.md) for filters and the auto-reply.

### CalDAV Options (`[plugin.caldav] options`)
| Option | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `week_start` | Integer or String | `1` | First day of the week for users who have not picked one in Settings: `0` (Sunday) or `1` (Monday), also as `"0"`, `"1"`, `"sunday"`, `"sun"`, `"monday"` or `"mon"` in any case. Any other value means 1. `first_day_of_week` is accepted as an alias when `week_start` is absent. |

No other plugin reads `options`, apart from `password`.

### Password Plugin (`[plugin.password]`)
Changes user passwords through an external HTTP API, or a command run on the ALPS host.

With `enabled = true`, the plugin loads only when something can change a password: an `endpoint` or a `command` in `[plugin.password.options]`, or a `[provider.multi]` backend whose `password` block sets one of them. Otherwise it stays off, as without `enabled`, and startup logs `password: enabled without an endpoint, command or routed backend; plugin disabled`, then the warning `Enabled plugin "password" did not load` (see above).

| Option | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `enabled` | Boolean | `false` | Toggle the password change feature. Without it, the plugin does not load: Settings has no Password page and there is no `/password/change` route. |

With `enabled = true`, a global options block that cannot run stops startup. A per-domain block (the `password` sub-table of a `[provider.multi]` backend) is checked when it is used. The HTTP request and the command each time out after 15 seconds. See [PASSWORD_CHANGE.md](PASSWORD_CHANGE.md).

#### `[plugin.password.options]`
| Option | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `min_length` | Integer | `0` | Minimum number of Unicode code points in the new password, for either backend. `0` disables the ALPS minimum. |
| `endpoint` | String | None | API Endpoint URL (supports `{email}`, `{local}` and `{domain}`, described below, each escaped as a URL path segment). Set `endpoint` or `command`, not both. |
| `method` | String | `"POST"` | HTTP method, upper-cased. |
| `auth_type` | String | `"none"` | Authentication type (`"none"`, `"basic"`, `"bearer"`). An unknown value means none. |
| `username` | String | None | Basic auth username. |
| `password` | String | None | Basic auth password. |
| `token` | String | None | Bearer token. |
| `payload` | String | `"json"` | Payload format (`"json"`, `"form"`). `"form"` is matched in any case, and any other value means JSON. |
| `command` | Array | None | A program and its arguments on a Unix host, run in place of the HTTP request (supports `{email}`, `{local}`, `{domain}`). The program must be an absolute path to an executable file, with no placeholder in it. `{old_password}` and `{new_password}` are refused in the arguments. Cancellation and timeout stop its process group. See [Running a Command](PASSWORD_CHANGE.md#running-a-command). |
| `stdin` | String | `"{new_password}\n"` | What the command reads on standard input, the only place the passwords may appear (supports `{old_password}`, `{new_password}` and the above). Allowed only with `command`. |
| `command_policy_exit_codes` | Boolean | `false` | With a `command`, enables localized messages for exit status `10` (too short) and `11` (too weak). Enable it for a command or wrapper with those exit statuses. |

`{email}` is the login exactly as the user signed in with it, which is the session's username, not an address worked out from it: a user who signs in with a bare username (for instance with a `default_domain` under `[provider.imap]` or `[provider.multi]`) gives that bare username. `{local}` is the part of the login before the first `@`, or the whole login when it has none, and `{domain}` the part after it, or empty.

#### `[plugin.password.options.payload_mapping]`
Optional, and used only with `endpoint`. Each entry is `<field sent> = "<internal variable>"`, where the internal variable is one of `username` (the same value as `{email}`), `local`, `domain`, `old_password` and `new_password`. For example `password = "new_password"` sends a field `password` holding the new password. Only mapped fields are sent in the JSON or form body, and an entry naming an unknown variable is dropped. Without a mapping the body is empty: `{}` in JSON, and no content in a form.

---

## Domain Configuration (`[domain]`)

Optional per-domain defaults and branding loaded from external HTTPS services after sign-in. Both endpoints are disabled by default.

| Option | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `defaults_endpoint` | String | Disabled | Absolute `https://` URL returning default preferences for accounts without a saved `base.settings` entry. Must have a hostname and no credentials or fragment. |
| `branding_endpoint` | String | Disabled | Absolute `https://` URL returning per-domain branding applied while signed in. Must have a hostname and no credentials or fragment. |
| `timeout` | String | `"2s"` | Positive Go duration (for example `"2s"`, `"500ms"`) bounding each endpoint request. |

An invalid endpoint URL or non-positive `timeout` stops startup.

### Request and response format

- **Request**: After sign-in, the authenticated settings API requests each configured endpoint at most once per server session using `GET <endpoint>?domain=<lowercase-domain>` with `Accept: application/json`. Any existing query parameters on the configured URL are preserved. For example, `GET /defaults?domain=example.org`. The mailbox local-part and login credentials are never sent. Accounts without `@domain` skip both lookups.
- **Concurrency and cancellation**: When both endpoints are configured, the defaults and branding requests run concurrently, each bounded by `timeout`. Lookups are detached from browser disconnect cancellation so a cancelled initial request cannot poison the session's cached result.
- **Response**: Return HTTP `200 OK` with a JSON object body of at most 16 KiB (`16384` bytes). Redirects are not followed. All fields in the JSON object are optional; omitted or invalid fields leave the corresponding values unchanged.
- **Error handling**: HTTP `404` and `204` are ignored quietly (logged at `debug`). Other non-200 statuses (including blocked 3xx redirects), transport errors, timeouts, bodies over 16 KiB, and invalid JSON leave local values in place and log a `warn` line naming only the domain (never the mailbox name).
- **Initial load**: When either endpoint is configured, ALPS shows a loader during the initial settings read and opens the mailbox as soon as the read finishes, even if the browser still has changes to save. The sign-in page always keeps the deployment `[branding]`.

### Defaults (`defaults_endpoint`)

Defaults are requested only when the store reports no `base.settings` entry. Even an empty saved object skips the lookup, and a store read error does not count as absence. Reading defaults never creates a record. The first settings save includes the inherited values, and subsequent sessions use the saved record. Inherited preferences stay with the account and do not change the theme or language of the sign-in page or another account in the same browser.

```json
{
  "theme": "nord",
  "mode": "dark",
  "signature": "Regards,\nExample",
  "language": "it",
  "auto_logout": 60,
  "hour_format": "24",
  "date_format": "YYYY-MM-DD",
  "week_start": 1,
  "calendar_display_zone": "Europe/Zurich",
  "show_remote_content": "ask",
  "compose_format": "html",
  "preferred_view": "html",
  "layout": "vertical",
  "density": "compact",
  "enable_threading": true,
  "calendar_event_duration": 30
}
```

| Field | Type | Accepted values |
| :--- | :--- | :--- |
| `theme` | String | Built-in theme (`"alps"`, `"migadu"`, `"nord"`, `"ocean"`, or `"pixel"`) or `"default"`. An explicit `"default"` overrides the browser's choice with the deployment default theme. Unknown values are ignored. |
| `mode` | String | `"light"`, `"dark"`, or `"auto"` (`"system"` is accepted as an alias for `"auto"`). An explicit `"auto"` overrides the browser's choice. Unknown values are ignored. |
| `language` | String | An [ALPS language code](LOCALIZATION.md) or `"auto"`. Unknown codes (including underscore variants such as `en_US`) are ignored. |
| `signature` | String | Plain-text signature of up to 2,048 Unicode characters (runes). Longer values are ignored so saving settings is never blocked. |
| `auto_logout` | Integer | Idle timeout in whole minutes, `0` (`"Never"`) to `525600` (1 year). Capped by `[server] max_session_minutes` when set, and applied immediately to the active server session. Out-of-range values are ignored. |
| `hour_format` | String | `"12"`, `"24"`, or `"auto"`. Unknown values are ignored. |
| `date_format` | String | `"auto"`, `"YYYY-MM-DD"`, `"MM/DD/YYYY"`, or `"DD.MM.YYYY"`. Unknown values are ignored. |
| `week_start` | Integer | `0` (Sunday) or `1` (Monday). Other values are ignored. |
| `calendar_display_zone` | String | Named IANA time zone (up to 64 characters, e.g. `"Europe/Zurich"`; `"Local"` is rejected). Unknown zones are ignored. |
| `show_remote_content` | String | `"ask"`, `"trusted"` or `"always"`. Unknown values are ignored. |
| `compose_format` | String | `"html"` or `"text"`. Unknown values are ignored. |
| `preferred_view` | String | `"html"` or `"text"`. Unknown values are ignored. |
| `layout` | String | `"vertical"`, `"horizontal"`, or `"full"`. Unknown values are ignored. |
| `density` | String | `"loose"`, `"normal"`, `"compact"`, or `"ultra-compact"`. Unknown values are ignored. |
| `enable_threading` | Boolean | `true` or `false`. Clamped to `false` when the IMAP server does not advertise `THREAD`. |
| `calendar_event_duration` | Integer | Default duration for new timed calendar events in whole minutes, `1` to `1440`. Out-of-range values are ignored. |

### Branding (`branding_endpoint`)

Branding is independent of saved preferences, is never written to the store, and is cleared immediately on sign-out and account switching (including switches awaiting a second factor).

```json
{"name":"Example Mail","logo":"https://example.org/logo.png","favicon":"https://example.org/icon.png","support_url":"https://example.org/help","accent_color":"#1565C0"}
```

| Field | Type | Accepted values |
| :--- | :--- | :--- |
| `name` | String | Display name shown as the desktop header logo tooltip and used as the accessible link label when `support_url` is set. |
| `logo` | String | Absolute `https://` URL (no credentials, fragment, backslashes, or control characters). Loaded directly when same-origin with webmail, or through ALPS's authenticated [resource proxy](OPERATIONS.md#the-remote-content-proxy) when cross-origin (must be publicly reachable from the server). Falls back to the deployment logo if loading fails. |
| `favicon` | String | Absolute `https://` URL with the same validation and origin/proxy rules as `logo`. Applied as `<link rel="icon">` while signed in and removed on sign-out or account switch. |
| `support_url` | String | Absolute `https://` URL with the same validation rules. Wraps the desktop header logo in an external link (`target="_blank" rel="noopener noreferrer"`). |
| `accent_color` | String | Six hexadecimal digits after `#` (`#RRGGBB`, case-insensitive). Updates the accent color, primary fills, hover states, and light tints across themes, with automatic contrasting text on primary buttons. |

---

## 10. Branding (`[branding]`)
What a deployment changes about how ALPS looks. Without this section ALPS looks as it ships: the Alps theme and the edelweiss as its logo. These settings reach the browser inside the page itself, so the sign-in page is drawn branded from its first paint.

| Option | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `default_theme` | String | `"alps"` | Colour theme for anyone who has not picked one: `"alps"`, `"migadu"`, `"nord"`, `"ocean"` or `"pixel"`. `"pixel"` also draws the icons as pixel art, sets the text in a pixel typeface, and gives the interface square corners (a button's or a count's corner pixel cut away), thick edges, hard shadows and square tick boxes of its own; its panes have no line between them, each told by its ground. A theme picked in Settings stays that user's. Light or dark still follows each user's Theme Mode. |
| `logo` | String | The default theme's own logo, else the edelweiss | The logo in the edelweiss's place, on the sign-in page and in the header, and the icon of the browser tab and the home screen. A logo ALPS ships, by name: `"migadu"` (the Migadu mammoth, in the theme's colours), or `"alps"` for the edelweiss. Or a folder holding a favicon package: `favicon.svg`, `favicon-96x96.png`, `favicon.ico`, `apple-touch-icon.png`, `web-app-manifest-192x192.png` and `web-app-manifest-512x512.png`, the files RealFaviconGenerator writes, each at most 1 MiB. The page shows its `favicon.svg`. With `default_theme = "migadu"` the Migadu logo is shown unless this names another. |

ALPS refuses to start with a theme it does not know, or a `logo` that is neither a built-in name nor a folder (a file, for example, or a path that does not exist or that ALPS may not look into). It also refuses a favicon package with one of the six files missing, over 1 MiB, or unreadable. A relative folder path is taken from ALPS's working directory.

---

## 11. Environment Variables
Everything else is set in the configuration file. These variables are read as well:

| Variable | Effect |
| :--- | :--- |
| `CLUSTER_SECRET_KEY` | When set, used in place of `[cluster] secret_key`. |
| `TMPDIR` | The temp directory when `[server] temp_dir` is unset. `temp_dir` sets it for the process. |
| `ZONEINFO` | A directory or uncompressed `.zip` archive that Go checks for named time zones before the system database. With [`-pledge` on OpenBSD](OPERATIONS.md#8-restricting-the-process-on-openbsd), ALPS retains read access to that entire directory or archive. |
| The AWS SDK's own variables | Read by the S3 client of `[tls.letsencrypt.s3]`, through the AWS default configuration, for the credentials and region the file does not set. |
| `HTTPS_PROXY`, `HTTP_PROXY`, `NO_PROXY` | Go's standard proxy settings. They apply to the HTTP requests ALPS makes to the CalDAV and CardDAV servers, the `[domain]` endpoints, the password plugin's `endpoint`, Let's Encrypt and S3. ALPS's own fetches of remote content for messages (`GET /proxy`) and of BIMI logos never go through a proxy, nor do the requests to CalDAV and CardDAV servers that users enter in Settings while `dav_allow_private_servers` is off. IMAP, SMTP and ManageSieve connect directly. |
| `SSL_CERT_FILE`, `SSL_CERT_DIR` | On Linux and the BSDs, Go reads the trusted CA certificates from these when they are set. They apply to the TLS connections ALPS opens to the IMAP, SMTP, ManageSieve, CalDAV and CardDAV servers. IMAP, SMTP and ManageSieve always verify the server's certificate, so a server with a private CA needs that CA in the host's trust store. |

The password plugin's `command` gets none of these: it runs with `PATH` as its only environment variable.
