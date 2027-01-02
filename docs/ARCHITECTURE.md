# ALPS Architecture Overview

ALPS is a webmail and Personal Information Management (PIM) suite: mail, contacts, calendars, mail filters and OpenPGP. It keeps no database of its own. It sits on top of an existing IMAP and SMTP server, works on each user's behalf with the user's own credentials, and keeps per-account data on the IMAP server itself (see [section 4](#4-stateless-persistence-imap-metadata)).

This document outlines the core architectural components, dependencies, and design decisions of the system.

---

## 1. System Overview

At a high level, ALPS is composed of two main parts:
1. **The Backend**: an HTTP server written in Go. It serves the JSON API and the embedded frontend, and talks to the mail server and the other upstream services for each signed-in user.
2. **The Frontend**: a Single Page Application (SPA) built with standard Web Components (via Lit) that communicates only with the Backend API.

```mermaid
graph TD
    Browser[Web Browser / Lit Frontend] -->|JSON API, static files, event stream| Backend[ALPS Go Backend]
    Backend -->|"IMAP (RFC 3501/9051 + extensions)"| IMAPServer[Upstream IMAP Server]
    Backend -->|"SMTP submission (RFC 5321)"| SMTPServer[Upstream SMTP Server]
    Backend -.->|files| Maildir[Local Maildir]
    Backend -.->|"CalDAV / CardDAV (WebDAV)"| DAVServer[CalDAV and CardDAV Servers]
    Backend -.->|ManageSieve| SieveServer[ManageSieve Server]
    Backend -.->|HTTP API or local command| PasswordBackend[Password Change Backend]
    Backend -.->|"memberlist gossip (default port 7946)"| Peers[Other ALPS Nodes]
    Backend -.->|"ACME, S3 or local files"| ACME["Let's Encrypt and Certificate Storage"]
```

Dotted edges are used only when the matching provider, plugin or feature is configured. The upstream services:

- **Mail store**: an IMAP server (IMAP4rev1/IMAP4rev2, RFC 3501/9051), or a local maildir instead ([MAILDIR.md](MAILDIR.md)).
- **SMTP**: a submission server, dialled for each send.
- **CalDAV and CardDAV**: WebDAV over HTTP(S), for the `caldav` and `carddav` plugins ([CDAV.md](CDAV.md)).
- **ManageSieve**: for the `managesieve` plugin's filters and auto-reply ([FILTERS.md](FILTERS.md)).
- **Password change**: an admin HTTP API or a local command, for the `password` plugin ([PASSWORD_CHANGE.md](PASSWORD_CHANGE.md)).
- **Other ALPS nodes**: over memberlist gossip when `[cluster]` is enabled ([CLUSTER.md](CLUSTER.md)).
- **Let's Encrypt (ACME)**, when TLS uses `letsencrypt`, with S3 for certificate storage (the default `storage_provider`; `file` keeps them on local disk instead) ([TLS.md](TLS.md)).
- **DNS SRV (RFC 6186)** lookups when the `multi` provider's `autodiscover` is on.

[OPERATIONS.md](OPERATIONS.md) lists every outbound connection the host must allow.

On IMAP, ALPS uses these extensions when the server advertises them: METADATA/METADATA-SERVER (RFC 5464), IDLE, NOTIFY, ENABLE with CONDSTORE, SORT, THREAD (REFS, REFERENCES, ORDEREDSUBJECT), QUOTA, NAMESPACE, ACL, UIDPLUS, MOVE, BINARY, LIST-EXTENDED/LIST-STATUS (with SPECIAL-USE) and MULTISEARCH. IDLE, NOTIFY and CONDSTORE are used only once they are turned on in `[server]` (see below). [MAIL_SERVER.md](MAIL_SERVER.md) says what each one is used for and what ALPS does without it.

---

## 2. Backend Architecture

The Go backend is responsible for session management, protocol parsing, and serving the API and static assets.

### Sessions & Mail Connections
ALPS keeps no shared connection pool.
- When a user signs in, the `SessionManager` creates an in-memory `Session` and opens the session's own connection to the mail server. A lost connection is reopened. A connection that work on it panicked on is closed, and the next request opens another: the panic may have left an answer on it half read. The work that panicked fails, and is not run again.
- Later HTTP requests find this `Session` through the `alps_session` cookie.
- By default (`[server] background_connection = true`), a session also opens one background connection for work the user is not waiting for: new-mail checks, sender verdicts, draft saves, push. A search of all folders runs there too, so that what the user opens meanwhile does not wait for it. It is opened when first needed and closed after 1 minute unused. If the server refuses it, that work runs on the session's own connection.
- SMTP is not pooled either. Each send dials the server, authenticates, runs and quits. Transient failures (a failed connection, a temporary 4xx reply) are retried, up to 3 attempts in all.
- Each session has its own in-memory cache (`[cache] enabled`, on by default; `ttl_minutes`, default 10; `max_part_kib`, default 1024).

See [CONFIGURATION.md](CONFIGURATION.md) for these keys and [MAIL_SERVER.md](MAIL_SERVER.md) for what ALPS needs from the IMAP and SMTP servers.

### New-Mail Push
With `[server] push_new_mail = true`, a session waits in IMAP IDLE on its background connection while one of its pages holds `GET /events` open. Push needs `background_connection`; without it ALPS logs that new mail is not pushed. The page opens this Server-Sent Events stream only when `GET /settings` reports `PushNewMail`. The stream sends:
- `watching`: the session now waits for news, of the Inbox alone (data `INBOX`) or of the subscribed folders too (data `SUBSCRIBED`).
- `inbox`: a message arrived in the Inbox or left it.
- `folder`, with the folder's name: the same for another folder, while the subscribed folders are watched.
- `unavailable`: the mail server cannot report changes (no IDLE). The stream ends.

A heartbeat goes out every 20 seconds. With `push_subscribed_folders = true` and a server with NOTIFY, the subscribed folders are covered as well. With `condstore = true`, each connection to a server that offers CONDSTORE turns it on (with ENABLE, where the server has it), so a listing whose messages are all still there is patched with only the flags that changed. All three keys default to false. With push off, `/events` answers 404.

The page polls in every case; push only makes the check immediate. A browser without `navigator.locks` opens no stream and only polls. Browsers offer it only in a secure context, so a deployment served over plain HTTP (other than on localhost) gets no push.

### Session Restore (`login_key`)
When `[server] login_key` (a Fernet key) is set, sign-in also issues the encrypted `alps_login_token` cookie. When a request carries an `alps_session` the node does not know, ALPS can sign in again from the token. Restoration keeps the original sign-in's absolute deadline and is limited to 30 days with "Stay signed in after closing the browser" or `session_minutes` with it off. Without `login_key`, no token is issued, and in those cases the user is signed out.

A restored session for an account with a security key passes the same second-factor check as a new sign-in, unless the token records verification of the currently enrolled factors. If the mail server is unreachable, the answer is 503 `mail_server_unavailable` and the token is kept. If the server refuses the password, the session and login-token cookies are cleared. See [SESSIONS.md](SESSIONS.md#session-restoration).

### Running Several Nodes
Sessions and their caches live only in the memory of the node that created them. Their uploaded attachments stay on that node too, in memory or in temporary files ([ATTACHMENTS.md](ATTACHMENTS.md)). `[cluster]` gossip (the memberlist library) carries only rate-limit events and notices that an account has enrolled a security key, and it elects the leader that may request Let's Encrypt certificates. WebAuthn update coordination goes through IMAP METADATA, not gossip.

A browser that reaches a node without its session gets a new session restored from `alps_login_token`, or a 401 without one. So every node needs the same `login_key` and `[webauthn]` settings, among others ([CLUSTER.md](CLUSTER.md#6-settings-every-node-must-share)), and the load balancer should keep each browser on one node. See [CLUSTER.md](CLUSTER.md), [RATELIMIT.md](RATELIMIT.md) and [WEBAUTHN_COORDINATION.md](WEBAUTHN_COORDINATION.md).

### Request Handling
Every response, static files included, carries the security headers (`Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `X-DNS-Prefetch-Control: off`) and `X-Alps-Build`. The embedded frontend (`index.html` and its assets) is served directly, without a session.

With `[server] enforce_domain` set, `Router.ServeHTTP` first redirects a page opened under any other domain ([TLS.md](TLS.md#6-one-domain)). It does so ahead of the routes, because the frontend's files do not pass through the middleware below.

API routes pass through a middleware chain:
1. State-changing requests (POST, PUT, DELETE, PATCH) require a matching `Origin` or, if absent, `Referer`. The check honours `[server] trusted_proxies` and `trusted_origins`. They also need `Content-Type: application/json`, `X-Requested-With: XMLHttpRequest` or the composer’s `X-Alps-Account` header.
2. The session middleware looks up the cookie, restores a session from `alps_login_token` where it can, and applies the second-factor check.
3. The plugin's handler runs.

Without a session, only `POST /session` and `DELETE /session` (sign-in and sign-out), `/webauthn/verify*` and `/plugins/<name>/assets/` are reachable. Every other API path answers 401. Sign-in and password checks go through the rate limiter ([RATELIMIT.md](RATELIMIT.md)).

### HTTP API
Each plugin's routes are served at the paths it registers, from the root of the ALPS address, with no common prefix. The frontend is their client. The groups:

| Group | Routes | For |
| --- | --- | --- |
| Session | `POST`, `GET` and `DELETE /session` | Sign in, the signed-in account with its `EnabledPlugins` and `ActivePlugins`, sign out ([SESSIONS.md](SESSIONS.md)) |
| Second factor | `POST /webauthn/verify/begin`, `/finish`, `/totp` and `/recovery`; `GET /settings/2fa` and `POST /settings/2fa/...` | The security key, an authenticator app's code or a recovery code at sign-in or account switch; enrolling and removing keys and the authenticator app, Trust Linked Accounts, new recovery codes ([WEBAUTHN.md](WEBAUTHN.md)) |
| Folders | `GET` and `POST /mailboxes`; `POST /mailboxes/{mbox}/delete-if-empty`, `DELETE /mailboxes/{mbox}` and its `/status`, `/rename`, `/subscribe`, `/unsubscribe` and `/sharing` routes; `GET /quota` | The folder list and a folder's counts; creating, deleting, renaming, subscribing and sharing folders; the storage quota |
| Messages | `GET /mailboxes/{mbox}` (a page of the folder, searched with `query`); `GET /mailboxes/{mbox}/previews` (message previews the listing did not carry); `/mailboxes/{mbox}/messages/{uid}`, `.../raw` and `.../thread`; `/mailboxes/{mbox}/messages/move`, `/copy`, `/flag`; `DELETE /mailboxes/{mbox}/messages`; `POST /mailboxes/{mbox}/empty`; `/mailboxes/{mbox}/verdicts`; `GET /bimi/avatar`; `GET /proxy` | Listing, reading (a part decoded, or raw) and the conversation; moving, copying, flagging, deleting, emptying a folder; authentication verdicts and brand logos; a message's remote images, fonts and stylesheets fetched through ALPS |
| Compose | `POST /messages` | Sending a message, or saving it as a draft (`save_as_draft`). With `pgp_mime`, the text is a message the browser encrypted, sent as PGP/MIME ([GPG.md](GPG.md#the-encrypted-message)). Sending and saving both require `X-Alps-Account` with the composer’s login (`Username` from `GET /session`, encoded with `encodeURIComponent`). A missing, malformed or different login returns 409 `account_changed` before any mail operation. A form that does not arrive whole is refused: 413 `message_too_large` over 32 MiB, 408 `upload_timed_out` when it takes longer than `read_timeout_sec`, and 400 otherwise. See [Account Switching](SESSIONS.md#account-switching). |
| Attachments | `POST /attachments`, `DELETE /attachments/{uuid}` | Uploading an attachment for the composer, and removing one ([ATTACHMENTS.md](ATTACHMENTS.md)) |
| Settings | `GET` and `PUT /settings`; `GET` and `POST /settings/trusted-senders`, `DELETE /settings/trusted-senders/{address}`; `GET`, `PUT` and `DELETE /settings/dav/{caldav,carddav}` | The `base.settings` record ([section 4](#4-stateless-persistence-imap-metadata)), with what the page needs beside it, such as `PushNewMail`; the senders whose remote content loads without asking (`base.trusted_senders`, in the same section); the account's own CalDAV and CardDAV connections ([CDAV.md](CDAV.md#connections-in-settings)) |
| Accounts | `GET` and `POST /accounts`, `DELETE /accounts/{id}`, `POST /accounts/switch` | Linked accounts and switching ([SESSIONS.md](SESSIONS.md#linked-accounts)) |
| Events | `GET /events` | The new-mail event stream ([New-Mail Push](#new-mail-push)) |
| `caldav` | `/calendar/calendars`, `/calendar/events`, `/calendar/tasks`, `/calendar/invitation` | Calendars, events, tasks, and invitations found in messages ([CDAV.md](CDAV.md)) |
| `carddav` | `/contacts` | Contacts ([CDAV.md](CDAV.md)) |
| `gpg` | `/gpg/keys` | The OpenPGP keyring ([GPG.md](GPG.md)) |
| `managesieve` | `/managesieve/script`, `/managesieve/validate` | Filters and auto-reply ([FILTERS.md](FILTERS.md)) |
| `password` | `GET /password/policy`, `POST /password/change` | The account's configured minimum for new passwords and password change ([PASSWORD_CHANGE.md](PASSWORD_CHANGE.md)) |
| Every plugin | `GET /plugins/<name>/assets/...` | Static files from `plugins/<name>/public/assets`, relative to ALPS's working directory |

The rows above `caldav` belong to `base`, and `registerRoutes` at the top of `plugins/base/routes.go` lists them. `caldav`, `carddav` and `gpg` register theirs in their `routes.go` (`caldav` also in `tasks.go` and `invitations.go`), and `managesieve` and `password` in their `plugin.go`. The handlers there give each route's methods, parameters and answers.

### Provider Abstraction
ALPS defines a `provider.MailProvider` interface. Handlers reach mail only through it and do not send IMAP commands themselves. Three providers are compiled in:
- `imap`, for a network IMAP server.
- `maildir`, for direct access to a local maildir ([MAILDIR.md](MAILDIR.md)).
- `multi`, which routes each login by its domain to a backend of its own (type `imap` by default, or `maildir`), through `domains`, `routes`, `template`/`template_domains`, RFC 6186 SRV `autodiscover` and a `default`. Each route can also name its own `smtp`, `carddav`, `caldav`, `managesieve` and `password` settings.

A provider registers itself from `init()` with `provider.Register(name, factory)` and is chosen by `[provider] type` (default `imap`).

Besides `provider.MailProvider`, a provider may implement optional interfaces (in `provider/`) that switch features on, or let ALPS do the same work with fewer round trips:
- The provider: `ChangeTracker` (CONDSTORE), `Idler` (push), `FolderWatcher` (NOTIFY), `EmptyMailboxDeleter` (delete a folder only after checking for messages and subfolders), `QuotaReader`, `FolderSharer` (ACL), `ReferenceFinder` (a conversation's replies in Sent), `AuthVerdictProvider` (senders' authentication verdicts, for brand logos), `MailboxStatusBatcher` (several folders' status in one round trip), `PreviewProvider` (message previews, PREVIEW), `ConnectionReporter` (whether the provider's connection has ended, so the session opens another), `Disconnecter` (closing a connection at once, without LOGOUT, after a panic on it) and `VerdictSharer`, which keeps the verdicts it reads in a cache the session gives every connection it opens, so a verdict read on one connection answers on a reconnect and on the background connection.
- Its store: `FreshStore` (reads an entry past the copy the connection holds), `SharedStore` (lists a subtree of entries as one consistent snapshot, which the versioned `webauthn-state/` entries need) and `UncachedStore`, whose writes keep no cached copy. The security-key record's writes use it, so the connection does not keep one cache entry for every short-lived version name.
- Its options: `ServiceRouter` (per-login service endpoints), `ServiceRoutingReporter` (whether any backend names an endpoint for a service, which decides whether `caldav`, `carddav` and `managesieve` load without a global `server`; a `ServiceRouter` without it counts as routing every service), `AddressResolver` (the address of a login without an `@`) and `MasterLoginAware` (the `[server]` master user settings, so that a provider routes a master user's login by its mailbox).

The interface does not hide IMAP completely. The JSON the API returns reuses go-imap types: mailboxes embed `imap.ListData` and `imap.StatusData`, and messages embed `imapclient.FetchMessageBuffer` with its Envelope and BodyStructure. The `base` and `caldav` plugins read body structures through the `imap` provider's `IMAPBodyStructure` wrapper, which the `maildir` provider produces too. A new backend, such as JMAP, therefore has to return data that maps onto these types (see `plugins/base/provider_adapter.go`).

### Message Decoding
ALPS decodes charsets with the `go-message` charset package, which looks a name up in the IANA and WHATWG (HTML) indexes of `golang.org/x/text`. Those indexes hold `windows-1252`, `iso-8859-1`, `iso-8859-2` and `iso-8859-15`, among others. A text part in a charset it does not know is not converted and is not refused: the reader shows it as stored, its transfer encoding undone, and a draft or forward carries it on as stored, without a charset parameter. A part whose Content-Transfer-Encoding ALPS cannot undo is refused when it is decoded for reading or carried into a draft or forward, except as one of several parts of a body, where it is shown as stored. Downloading the part raw still serves its bytes.

### The Message Body
A message's body may be several parts, and the reader is answered one text put together from them (`plugins/base/body_parts.go` chooses the parts, `body_text.go` joins them). Every part of a message is shown in the body, or listed as an attachment, or is another version of what is shown:

- The texts of a `multipart/mixed`, and of any multipart ALPS does not know, are shown one after another, such as the text below a photo and a mailing list's footer. Of a `multipart/alternative`, each view (HTML or plain text) shows the last version of its kind. Of a `multipart/related`, the root is shown, and any text without a Content-ID.
- A text with a file name, or with a disposition other than `inline`, is an attachment. A name does not make one of a version in a `multipart/alternative`, of the root of a `multipart/related`, of a first text named only in its Content-Type, or of the only text there is.
- An inline part with a Content-ID is left out of the attachments when there is an HTML body. Once that body is read, the parts it does not refer to are listed after all. A folder's list shows its paperclip from the structure alone, so it does not count them.
- With any HTML in it, the HTML view is one HTML document, the plain texts converted. With any plain text in it, the text view is plain text, the HTML converted. The same text sent as both beside each other in a `multipart/mixed` is shown once.
- A view with nothing to see in it is answered with the other one. A multipart whose boundary is not in it is shown as the text it is, up to 1 MiB.

A body is put together from at most 64 parts. The reader keeps up to 16 MiB of parts from one FETCH, including any inline images fetched with them, and combines up to 16 MiB of decoded text. It lists texts outside either limit as attachments. A single text within the limits is answered as written.

### Plugin System
Plugins are Go packages compiled into the binary through blank imports in `cmd/alps/plugins.go`: `base`, `caldav`, `carddav`, `gpg`, `managesieve` and `password`. Each registers a loader from `init()` with `alps.RegisterPluginLoader`, usually through `alps.GoPlugin`, which also offers `AddRoute`/`GET`/`POST`/... and `AddJob` for jobs the scheduler runs every hour. Loaders run once, at startup; ALPS has no reload, so a configuration change needs a restart.

Which plugins load:
- `base` always loads. A plugin whose `[plugin.<name>]` section says `enabled = false` does not load.
- If any section sets `enabled = true`, only `base` and the plugins so enabled load.
- Otherwise no list is applied, and a plugin whose section leaves `enabled` out loads, as does a plugin without a section. `caldav` and `carddav` load only with a section that does not say `enabled = false`, with or without a `server`, or when a `multi` backend names their endpoint; `managesieve` only with a `server` or when a backend names its endpoint.
- `password` loads only when `[plugin.password] enabled = true` and an endpoint or command is configured, globally or in a `multi` backend's `password` block. `enabled = true` also applies the list above, so every other plugin wanted needs `enabled = true` beside it.

A plugin's optional frontend is `plugins/<name>/frontend/index.ts`. It registers nav tabs, settings tabs, routes and hooks with `frontend/src/plugin-registry.ts`, which shows the tabs and routes, and runs the hooks, only of the plugins that `GET /session` lists in `EnabledPlugins`. Nav tabs, routes and hooks also need the plugin in `ActivePlugins`, which leaves out `caldav` and `carddav` for an account with no server for them ([CDAV.md](CDAV.md#which-tabs-appear)). `base` has no plugin frontend: its UI is `frontend/src`. See [PLUGINS.md](PLUGINS.md), and for the individual plugins [CDAV.md](CDAV.md), [FILTERS.md](FILTERS.md), [GPG.md](GPG.md) and [PASSWORD_CHANGE.md](PASSWORD_CHANGE.md).

---

## 3. Frontend Architecture

The ALPS frontend is an SPA built from Web Components, with plugin frontends compiled in beside the core.

### Web Components & Lit
ALPS uses browser-native **Web Components** built with **Lit** (`lit.dev`) rather than a virtual-DOM framework such as React or Vue.
- UI elements are custom elements (e.g., `<alps-message-list>`, `<alps-floating-composer>`), and nearly all of them render into their own Shadow DOM.
- This keeps styling scoped to each component and prevents CSS bleed between complex views (like the calendar and the mail reader).

### Build System
The frontend is built with **TypeScript** and **Vite**: `npm run build` runs `tsc && vite build` in `frontend/`.
- The core and every plugin frontend under `plugins/*/frontend` are one TypeScript and Vite build. `frontend/src/main.ts` imports each `plugins/*/frontend/index.ts` eagerly with `import.meta.glob(..., { eager: true })`, so every plugin's entry ships whatever the config enables. Enablement is applied at runtime from `GET /session`.
- Pages and settings panes registered with `load: () => import(...)` become lazy chunks, and so do the non-English translations, core and plugin alike ([LOCALIZATION.md](LOCALIZATION.md)). Vite's `manualChunks` splits third-party code into `openpgp`, `editor`, `emoji`, `lit` and `vendor` chunks.
- A lazy chunk is named by a hash of its content, and the server serves only its own build's files. Each build puts in its `index.html`, for each lazy plugin page, the page's entry module and the URLs of every file it needs beyond the first download. The shell warms the browser's HTTP cache at idle for the routes that `GET /session` enables, including Calendar, Tasks and Contacts. Once all of a page's files are cached, it imports the entry module, so the page's element is defined before the first visit. Cached files can still open after an upgrade while the browser retains them. The shell skips prefetch once it knows a newer build is served and reschedules it at idle after reconnecting.
- A failed background request logs a warning, and the module is then not imported in the background. The first visit imports the page through its `load` and can fetch it again after the server recovers. The background import bypasses `load`, so a failure there does not reach Vite's preload error handler and does not reload the tab. The server sets `Cache-Control: no-store` on missing hashed assets so a temporary 404 does not outlive the outage in the HTTP cache. Usual reload recovery applies if the visit's import fails.
- While a page's module is still loading, the shell keeps the page that is leaving on screen, for up to 300 ms, and then draws the new page as it arrives. Each page draws its own header, so an undefined page element left the whole window blank. The page kept on screen sees the arriving page's address, so every page ignores an address that is not its own.
- A page that reads what it draws, as Calendar, Tasks and Contacts do, also waits for its data. It has a `pageReady` property, false until its first read has landed or failed, and then sends `alps-page-ready` (`frontend/src/utils/page-ready.ts`). On a move from another page, the shell draws such a page hidden and inert behind the page that is leaving, where it connects and starts its reads, and shows it when it sends the event or after 1 s, whichever comes first. The page and its data then appear together, where the page used to be drawn empty and filled a round trip later. A page that has drawn its data before is shown at once and reads again in place, and so is a fresh element of the page on screen, which a new DAV connection makes. A page out of sight cannot take focus, so what a page focuses as it opens, such as the calendar a `?cal=` link names, waits for `pageShown`, after the page has said it is ready. The route view has two places for pages, and a page stays in the one it was drawn in: moving an element disconnects it, which ends a page's reads, and reconnects it, which starts them again. The page the app loads on has nothing before it to keep; Mail, Contacts, Calendar and Tasks each cover themselves with the boot splash until their first read lands.
- The built frontend in `frontend/dist` is tracked in git and embedded at Go compile time with `//go:embed all:frontend/dist`. `go build` takes whatever was last built there, so after a frontend change run `make build-frontend` (`npm install && npm run build` in `frontend/`) before building the binary.
- `make build-linux` and `make build-freebsd` produce static amd64 binaries (`CGO_ENABLED=0`). `make build` is a plain `go build`, which follows the host's cgo setting and links dynamically wherever cgo is available.
- When it loads the frontend at startup, ALPS lays the configured `[branding]` over the embedded files and computes an ETag for each file. Every answer carries `X-Alps-Build`, a hash of the served `index.html`, so an open tab can tell that a newer frontend is being served.

### State Management
`<app-root>` creates `ComposeStore`, `SettingsStore` and `I18nStore`, and provides them, along with the module-level `LinkedAccountsStore` singleton, through `@lit/context` (`@provide`). The stores are `EventTarget` classes that dispatch a `change` event. A component gets a store with `@consume`, listens for `change`, and then calls `requestUpdate()` or updates its own reactive properties. Nothing re-renders automatically.

When the shell disconnects, it cancels pending notification transitions. Composer module loads can finish afterward, and the connected shell applies the result when it needs the module.

The sidebar gets its folder list from message listings and from a dedicated refresh after folder
changes. If a newer request has already applied its folder list, an older response can still
display its messages while the sidebar keeps the newer list. A folder unsubscribed while open
stays visible under expanded **More** even when navigation finishes after the sidebar refresh.

After a message is marked read or unread, the sidebar checks the affected folders' counts in
one background request. Each folder keeps the counts from the most recent successful request,
ordered by when the page sent it. This includes folder lists and checks triggered by push.
If a newer check covers only the Inbox, an earlier response can still update the other folders.

**Mark as unread** keeps the message or conversation open and updates its read state in the list and reader together. The message stays unread while it remains open; automatic marking as read applies again when it is reopened. For another message's conversation card, collapsing and expanding that card also resumes automatic marking. In a fully read conversation, the toolbar marks the open message unread; a card's menu marks that card's message unread, including a reply in Sent.

---

## 4. Stateless Persistence (IMAP METADATA)

ALPS has no traditional database (no PostgreSQL, MySQL, or SQLite). What it holds on the node itself (sessions, their caches and uploaded attachments) is lost on restart. [OPERATIONS.md](OPERATIONS.md) lists what ALPS writes to disk.

To persist per-account data, ALPS uses **IMAP METADATA (RFC 5464)**. It keeps the data as private server annotations (GETMETADATA/SETMETADATA on mailbox `""`), not on any mailbox. Every entry is `/private/vendor/alps/<key>` with a JSON value. The store is used when the server advertises METADATA or METADATA-SERVER.

ALPS uses the `store` abstraction to read and write these entries:
- `base.settings`: one JSON record with the user's preferences: the UI preferences (theme, colour family, layout, density, threading, themed message content, sender avatars, message previews, [character shortcuts](KEYBOARD_SHORTCUTS.md), folder order, folders unsubscribed in ALPS, hidden calendars, the calendar order a CalDAV server cannot store), messages per page, signature, from, preferred view, check-mail interval, auto-logout, desktop and sound notifications, sort order and criteria, reply-to, bcc-myself, whether a reply starts from the unsaved address a message was sent to (`reply_from_received`), identities, mark-read and undo timeouts, what the reader shows once the open message is deleted or moved (`after_remove`), remote content, compose format, whether a new message window opens maximized (`compose_maximized`), and the language, hour and date formats, week start, and calendar display time zone. Sender identities (name and address) are the `identities` array in this record; there is no separate identities entry. Because the record must fit in one METADATA entry, identities are capped at `max_identities` (default 30, at most 100), unsubscribed folders at 200 names / 16 KiB, the folder order at 500 names / 20 KiB with a separate limit for JSON escaping and delimiters, and hidden calendars and the calendar order each at 200 paths / 8 KiB. A reorder in the sidebar writes the folder order without the folders the server no longer lists, so it grows no larger than the folder tree. When the IMAP server refuses to list a namespace of other people's folders, the folder list lacks that namespace's folders and names its prefix in `MailboxesUnlisted`. A reorder then keeps the places of the folders under that prefix the list does not hold, as far as the caps, the JSON limit included, leave room after the folders listed. The user's own folders are always listed, so one of theirs the list does not hold is dropped as from a whole list, however long the server goes on refusing.
- `base.signature`: the formatted signature, when it is too large for `base.settings` ([Message signatures](#message-signatures)).
- `base.trusted_senders`: the senders whose remote content loads without asking when *Show remote content* is *Load from trusted senders*: a list of addresses, each with an optional name. `GET /settings/trusted-senders` reads it, `POST` adds one sender and `DELETE /settings/trusted-senders/{address}` removes one, so a change never replaces what another session added. It holds at most 200 senders and 48 KiB; an address is one bare address of at most 254 characters, compared without regard to case, and a name of more than 256 characters is cut to 256.
- `linked_accounts`: the linked accounts, each with its username, its password Fernet-encrypted with `[server] login_key`, an optional display name, and the time it was added. Linking needs `login_key`: without it, `POST /accounts` answers 400 (see [SESSIONS.md](SESSIONS.md#linked-accounts)). With a different key, the stored passwords cannot be decrypted, and the accounts have to be linked again.
- `webauthn`: the account's 2FA record: the user ID, whether 2FA is enabled, the security keys, the authenticator app's secret, the trust-linked-accounts setting, and the unused recovery codes, which are kept only as hashes. On IMAP METADATA the record is kept as versioned entries under `webauthn-state/<number>-<id>`, which coordinate updates across ALPS instances: the newest committed one is the record, and the `webauthn` entry is read only until the first committed version exists. The maildir store keeps the record in `webauthn`. See [WEBAUTHN.md](WEBAUTHN.md) and [WEBAUTHN_COORDINATION.md](WEBAUTHN_COORDINATION.md).
- `gpg_keys`: the `gpg` plugin's keyring (`public_key`, and `encrypted_private_key`, protected by the user's passphrase). See [GPG.md](GPG.md).
- `dav.connection.caldav` and `dav.connection.carddav`: the account's own CalDAV and CardDAV connection, when the user has saved one in Settings: a server URL, or none for the administrator's, and either the mail credentials or a separate username and password, the password encrypted with `[server] login_key`. See [CDAV.md](CDAV.md#connections-in-settings).

There are no other plugin entries. ManageSieve keeps nothing in METADATA: its server comes from `[plugin.managesieve] server` or from the `multi` provider's routes.

### Message signatures

In **Settings → Identity**, the Plain Text and Formatted buttons show two views of one signature. Until the user picks one, a signature with formatting opens in Formatted and any other in Plain Text.

- **Plain Text** edits the text alone. Viewing it preserves the formatting. Editing it replaces the formatted signature.
- **Formatted** edits the signature as rich text, as long as a rich text editor can hold it. It accepts typed and pasted formatting: bold, italics, underline, links, line breaks and logos. Paste a logo or choose **Insert Image**. Hover over a logo or select it, then drag the handle at its bottom-right corner to resize it. The same handle works in the message composer. Tab to it and use the arrow keys for precise adjustments. The width is saved in pixels and carried into drafts and outgoing HTML. Changing it preserves the aspect ratio and leaves the stored image data intact.

A table, an inline style or an image with an `http` or `https` address is more than the rich text editor can hold. Formatted shows a signature with any of them as recipients see it. Its text is changed in the source.

One toolbar serves every formatted signature, with the tools that do not apply turned off: the formatting outside the rich text editor, and **Insert Image** while a signature is shown without its source. **Edit Source** opens the source of any formatted signature, with a preview below it, and closes it again. **Insert HTML File** adds the source from a file, read in the encoding the file names. It goes where the caret is, or at the end of a signature shown without its source. **Remove Signature** clears it, to start over with rich text or another file. **Undo** puts it back until something else is written or Settings is closed.

A table, an image with a web address or HTML source can be pasted into the rich text editor. It goes where the caret is. When the result is more than that editor can hold, Formatted shows it as recipients see it.

An image inserted from a file or embedded in the source is stored inside the signature as a PNG or JPEG of up to 640 × 320 pixels. It is scaled down further when it would take more than 48 KiB, or more than the room left in the signature. An inserted image is first shown within 320 × 160 pixels, half of what is stored, so it stays sharp on a dense screen; resizing can enlarge it to 640 × 320. An image already in the source keeps the size the source gives it. An image with a web address keeps it: recipients load it from there, and ALPS shows it through its own proxy. An image that is neither, such as one beside the file on the user's disk, is left out, and the editor says so.

Changes apply to new messages, replies and forwards. Existing drafts keep their original content.

`alps-signature-editor` owns the choice of view and editor, validation and save feedback. It loads `alps-rich-signature`, or `alps-html-signature` for a signature with a layout and for any source, on demand. Settings passes in the current value and save status, stores valid edits on `signature-input`, and flushes pending writes on `signature-blur`.

The settings API carries `signature` (up to 2,048 Unicode code points) and optional `signature_html`. Text and HTML together take at most 60 KiB as stored, where JSON writes each `<`, `>` and `&` in six bytes; the browser measures it the same way (`signatureSize`). A formatted edit sends both fields together, the text of an HTML signature being read off its source. A plain edit sends only `signature`, which clears any previous HTML. An empty signature is omitted on read. Whether a signature has a layout, more than the rich text editor can hold, is read off its markup (`signatureHasLayout`), not recorded.

HTML of up to 16 KiB is kept in the `base.settings` record. Longer HTML goes into an entry of its own, `base.signature`, together with a copy of the text, and `signature_stored` in the record points to it. The settings API joins the two again, and leaves the HTML out when the copy of the text differs from the record's. The entry is written before the record, and removed once the signature is plain or fits the record again. A version of ALPS that does not know the entry sees a plain signature, and saving any setting with it drops the pointer.

The server does not read the markup. The browser cleans it, before it is stored and again before it enters a message:

- The composer escapes a plain signature, and rebuilds a rich one from allowed inline elements and links.
- An HTML signature is cleaned as a quoted original is. Scripts, event handlers, stylesheets and CSS that loads something are removed. The composer holds the result as one block, marked `data-alps-signature`, and shows it in a sandboxed frame. The block can be deleted but not edited in the message. The mark stays in the saved draft, so a reopened draft keeps the block whole.

Each embedded logo becomes an inline MIME part with a new Content-ID when a message is composed. The first save or send carries the image in `signature_images`. After a draft save the composer uses its stored part. Plain-text messages and signatures with the logo removed carry no image.

The browser records valid edits in per-account local storage as they are typed. It sends them after a half-second pause, on blur or when the page is hidden on navigation. On reload it compares the server value with both the last confirmed value and any preceding write still awaiting a response when the user edited again. A different value saved by another client takes precedence.

### Without METADATA
Persistence needs an IMAP server that advertises METADATA or METADATA-SERVER. Without it, ALPS logs once "IMAP server doesn't support the METADATA extension, using transient store instead" and keeps entries only in the memory of that one mail connection. Nothing saved then survives a reconnect or a new sign-in, and the session's background connection does not see it. Use the transient store only for trying ALPS out.

The `maildir` provider keeps the same entries, except the versioned `webauthn-state/` ones, in a JSON file, `alps_store.json`, at the root of the user's maildir ([MAILDIR.md](MAILDIR.md)).

### Why IMAP Metadata?
1. **No Database to Run**: Administrators do not need to set up, secure, or back up a separate database to run ALPS.
2. **Portability**: The data belongs to the account, not to the ALPS server. It follows a mailbox to another IMAP server only if the migration copies the private server METADATA under `/private/vendor/alps/` (including `webauthn-state/`); a migration that copies only messages leaves it behind. After the move, linked accounts and saved CalDAV and CardDAV passwords also need the same `[server] login_key`, and security keys the same `[webauthn] rpid`, on the ALPS that serves the account.
3. **Data Stays with the Account**: An account's settings and keys are kept on the same server as its mail, rather than on the ALPS host.
