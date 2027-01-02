# Session Management in ALPS

ALPS keeps no database. Each signed-in browser has a session in the memory of the ALPS process, and each session holds its own connection to the mail server. This document explains how ALPS opens, keeps and ends sessions, how a session is restored from the encrypted login token, how linked accounts and account switching work, and where the per-account state is kept.

---

## The Session Architecture

When a user signs in, ALPS creates a **Session** object in memory.

1. **Mail connections**: Each session holds its own connection to the mail provider (the IMAP server, or the maildir), opened at sign-in and kept while the session lasts. When the mail server drops it, the session opens another. No pool is shared between sessions. ALPS therefore does not sign in again or select the mailbox again on every HTTP request. Work the user is not waiting for (checks for new mail, sender verdicts, the search of Sent for a conversation's replies, draft saves, messages a conversation reads ahead) runs on a second connection, opened when first needed and closed after a minute unused, so that it does not hold up what the user opens. A session opens no more than this one beside its own. When the server will not open the second, that work runs on the first, and the session does not ask for the second again for five minutes. A connection given up on mid-command stays open until that command returns. Until then, the session's own work does not wait for a busy background connection, but opens its own beside it. The second connection is on unless `background_connection` is turned off; see [CONFIGURATION.md](CONFIGURATION.md). With `push_new_mail` on, the second connection also waits in IDLE on the Inbox while a mail page holds its event stream open, ends the wait for any background work and begins it again after, and tells the page of each message that arrives in the Inbox or leaves it. With `push_subscribed_folders` as well, and a mail server with NOTIFY, it also asks the server for the news of the subscribed folders, and tells the page of them too.
2. **SMTP**: No SMTP connection is kept open. Every send dials the submission server named by `[smtp] server` (`smtps://` for TLS, `smtp://` for STARTTLS, `smtp+insecure://` for plain), or the one the provider names for the account's domain. It says EHLO, authenticates with AUTH PLAIN using the session's credentials, runs the operation and sends QUIT, after a refused command or a failed operation as well. An attempt that fails on a lost connection or a temporary (4xx) reply is tried again on a fresh connection, up to 3 attempts in all, with pauses of 1 s and 2 s. Refused credentials, permanent (5xx) replies, and a connection lost while or after the message is written are not retried; the last could deliver the message twice. See [MAIL_SERVER.md](MAIL_SERVER.md).
3. **The Session Cookie**: ALPS issues an `alps_session` HTTP-only cookie to the user's browser. This cookie contains a unique, random token that maps the browser to the in-memory Session object on the server.
4. **Caching**: Each Session has its own cache for message lists, flags and message structure. It is not shared with other sessions.
5. **The user's address**: Each Session works out the user's address once, at sign-in. Messages are sent from it, and meetings are organized from it. A login that is an email address is that address. With `[server] master_user_separator` set, a master user's login, such as `user@example.com@admin`, stands for the mailbox in it, `user@example.com`; the servers still decide, from the whole login, who may sign in ([Master users](CONFIGURATION.md#16-master-users)). A bare user name is completed with the `default_domain` of the imap or multi provider when one is set.

When SMTP has accepted a message, ALPS can finish filing it in IMAP after the browser request ends. If the server refuses another connection at its per-account limit, ALPS gives an in-use background connection up to the same ten-second cancellation grace period to become available.

### Cookies

| Cookie | Holds | Read by the page | Lifetime |
| --- | --- | --- | --- |
| `alps_session` | The token that names the in-memory session | No (HttpOnly) | 30 days when the user ticked "Stay signed in after closing the browser", otherwise until the browser closes |
| `alps_logged_in` | `1`, telling the page a session was issued | Yes | Same as `alps_session` |
| `alps_login_token` | The encrypted login token (only with `login_key`) | No (HttpOnly) | Until the [token deadline](#token-lifetime) when the user ticked "Stay signed in after closing the browser", otherwise until the browser closes |
| `alps_has_login_token` | `1`, telling the page a login token was issued. It is set only once the token itself is written: without `login_key`, or when the token cannot be encrypted, a sign-in clears both cookies instead | Yes | Same as `alps_login_token` |
| `alps_2fa_pending` | The token of a session waiting for its second factor | No (HttpOnly) | 5 minutes |

Every one of them has `Path=/` and `SameSite=Strict`. They carry `Secure` when the browser's connection is HTTPS: ALPS terminates TLS itself, or the immediate peer is listed in `[server] trusted_proxies` and sends `X-Forwarded-Proto: https`. Behind a TLS-terminating proxy that is not listed in `trusted_proxies`, all of these cookies are sent without `Secure`; see [Reverse Proxies in TLS.md](TLS.md#5-reverse-proxies).

---

## Session Lifetime

An in-memory session ends at the first of these:

1. **The idle window.** The session ends once no authenticated request has reached it for this long. Every authenticated request resets the window, including the ones an open page makes by itself, such as its checks for new mail and the requests of its idle timer (below). The window is the auto-logout time stored in the account's settings (`auto_logout` in `base.settings`; Settings offers Never, 15, 30, 60, 120 or 360 minutes), or `[server] session_minutes` (default 30) for an account whose settings hold none. It is read when the session opens. When Settings saves a new auto-logout time, the session it was saved through takes the new time at once; the account's other sessions keep the time they opened with. A stored time above `max_session_minutes` is capped to it. `max_session_minutes` defaults to 0, meaning no cap. "Never" gives `max_session_minutes`, or one year when no cap is set.
2. **The absolute ceiling**, `absolute_session_hours` (default 168, which is 7 days; any negative value, such as -1, disables it; never shorter than `session_minutes`). It ends a session however much it is used, including with "Never".
3. **The session caps**, `max_sessions` (default 10000) and `max_sessions_per_user` (default 10). Logins for the same mailbox share a cap regardless of case. ALPS checks the per-user cap first. At either cap it ends sessions waiting for a second factor first, then temporary sessions, then signed-in browsers. Within each group it ends the least recently used session. A pending sign-in waits at most five minutes for its second factor. If only signed-in browsers remain at capacity, a new sign-in requiring a second factor gets 503 `connection_limit` until a slot opens. 0 keeps these defaults, and any negative value, such as -1, turns that cap off.

For an account whose settings hold no auto-logout time, `GET /settings` reports `session_minutes` as `auto_logout`, so Settings shows that time and the page's idle timer uses it. A time other than the ones Settings offers, such as 45, is listed in Settings as its number of minutes. Saving other settings does not store it: the account follows `session_minutes`, on the server and in the page, until the user picks an auto-logout time.

The page has an idle timer of its own. It counts the user's input (keys, pointer, touch and scrolling, inside message frames too), not requests, and the browser's tabs share one idle clock. While an auto-logout time is set, it requests `GET /session` at most every five minutes while the user is active, which keeps the session's idle window open, and once the user has been idle for the time shown in Settings, it saves the open drafts and signs out itself (`DELETE /session`). With "Never" the page does neither.

A session that ends at one of the three limits is restored from the login token on the browser's next request, if the browser holds a valid one (see [Session Restoration](#session-restoration)).

The log line `session ended` names the reason: `idle` and `max-age` for limits 1 and 2, `evicted` for limit 3, and otherwise `sign-out`, `switched`, `auth-error` or `mail-server-unavailable`. It is logged only for sessions that were issued to a browser, and not at shutdown.

All of these keys are in the `[server]` section; see [CONFIGURATION.md](CONFIGURATION.md).

---

## Signing Out

Besides the limits above, a session ends in these ways:

1. **Sign Out**, and the page's auto-logout timer, send `DELETE /session`. It closes the session and clears `alps_session`, `alps_logged_in`, `alps_login_token` and `alps_has_login_token`, even when no live session could be found.
2. **A password the mail server refuses** during any request closes the session and clears the same four cookies, and the request gets 401.
3. **A mail connection that cannot be opened again**, because the mail server cannot be reached or will not open another connection for the account, ends the in-memory session, but the browser keeps its cookies and the request gets 503 `{"error":"mail_server_unavailable"}`. If the browser holds a login token, a request made once the server is back restores the session from it.
4. **An account switch** closes the session it switches from (see [Account Switching](#account-switching)).

---

## Session Persistence (`login_key`)

Because ALPS stores Session objects in memory, **all sessions are lost if the ALPS server restarts**. To prevent users from being abruptly logged out during server updates or restarts, ALPS implements an encrypted session restoration mechanism. Without `login_key`, no session is restored, account linking and switching are unavailable, and CalDAV and CardDAV connections in Settings can use only the mail credentials.

### The `alps_login_token`

If you configure a `login_key` in the `[server]` section of `config.toml`, ALPS writes a second cookie, `alps_login_token`, at every successful sign-in, whether or not the user ticks the box. For an account that signs in with a security key, the token is written only once the key or a recovery code has been given, not at the password step.

The key is 32 random bytes, encoded as standard or URL-safe base64, or as 64 hexadecimal characters. One way to generate it:

```sh
openssl rand -base64 32
```

A value that does not decode to 32 bytes stops ALPS at startup with `Error generating options: invalid login key`.

The JSON payload is encrypted and authenticated with `login_key` (Fernet). Version 2 holds the username and password, the original password sign-in time, the persistence choice, whether the second factor was given and a fingerprint of the enrolled security keys and authenticator app. Older tokens require signing in again after upgrade. Upgrade all nodes together.

### Token Lifetime

The login token can restore a session until the earliest applicable limit, measured from the original password sign-in.

- Every token respects `absolute_session_hours` (7 days by default). A restored session and an account switch keep that same absolute deadline.
- With **Stay signed in after closing the browser** off, the token lasts at most `session_minutes` (30 minutes by default). This limit applies to restoration even if the browser keeps a session cookie across restarts. An active in-memory session still follows the user's idle setting.
- With the box ticked, the token lasts up to 30 days, subject to the absolute deadline above.

Reissuing a token after a restore, factor enrolment, password change or account switch keeps its original sign-in time. Restoring from a token also checks the current factors. Adding, removing or replacing a security key or authenticator app means an older token cannot vouch for the new set. Using a key or entering a fresh code leaves the fingerprint unchanged.

### Session Restoration

ALPS tries an automatic restore on a protected request when the browser sends an `alps_session` cookie that names no in-memory session. It reads `alps_login_token`, decrypts it with `login_key` and checks the account's current factors before applying the [session caps](#session-lifetime). A token with matching verification can replace the least recently used signed-in browser when all slots are taken. A restore still awaiting verification must leave those browsers in place and may receive a 503 until a slot opens.

1. **Success**: a new in-memory session is opened with the token's credentials, a new `alps_session` and `alps_logged_in` are issued with the token's persistence choice, any `alps_2fa_pending` cookie is cleared, and the request proceeds. The login token itself is not rewritten.
2. **Second factor needed**: the restored session goes through the same second-factor check as any other. If the account requires a second factor and the token has no matching verification, ALPS closes the attempted session and answers 401. The user signs in again with the password and a current factor.
3. **Password refused**: the mail server refuses the token's password. `alps_session`, `alps_logged_in`, `alps_login_token` and `alps_has_login_token` are cleared, and the request gets 401.
4. **Mail server unavailable**: the mail server cannot be reached, or a session cannot be opened for another reason (for example, the account's security-key record cannot be read). Every cookie is kept, the request gets 503 `{"error":"mail_server_unavailable"}`, and the next request tries again.
5. **No usable token**: there is no token, or it cannot be decrypted, or its deadline has passed. The session cookies are cleared along with an unusable token cookie, and the request gets 401.

Public requests to sign in, sign out, verify a second factor or load plugin assets skip automatic restoration. A sign-in opens at most one session and signing out with an expired session cookie opens none.

Separately, `POST /session` with an empty username and password signs in from the token. It keeps the token's persistence choice, goes through the login rate limits like a normal sign-in (see [RATELIMIT.md](RATELIMIT.md)), asks for the second factor unless the token records verification for the current factors, and answers 400 `Missing credentials` when there is no usable token.

### Changing the Key

`login_key` encrypts three things: the login tokens, the passwords stored in each account's `linked_accounts` entry, and the separate CalDAV and CardDAV passwords users save in Settings ([CDAV.md](CDAV.md#connections-in-settings)). Login tokens have a [limited lifetime](#token-lifetime). Linked-account credentials and DAV passwords do not expire.

> [!WARNING]
> Rotating or changing `login_key` makes every login token unreadable, so users sign in again. It also makes every stored linked-account credential unreadable, so switching to a linked account fails with 409 `relink_required`. To repair a link, the user removes the linked account and adds it again (adding an account that is still listed is refused with `This account is already linked`). Removing it after a rotation cannot clear the copy stored in the other account and returns the warning `reverse_link_not_cleared`, but adding it again rewrites both sides. A saved separate CalDAV or CardDAV password becomes unreadable too: the connection's requests fail, without falling back to the mail password, until the user enters the password again in Settings.

### "Stay signed in after closing the browser"

Ticking the box lets the cookies outlive the browser and gives the token the longer [restoration window](#token-lifetime). The session cookie and its hint carry a 30-day expiry. The token and its hint expire at the token deadline. With the box off (the default), all four are browser-session cookies.

It does not override auto-logout: with an auto-logout time set in Settings, an idle tab still signs itself out (`DELETE /session`, which clears all four cookies), whatever the box says.

The choice is kept in the login token, and every answer that issues these cookies again issues them the same way: a session restored from the token, and a switch to a linked account (see [Account Switching](#account-switching) for a switch made after the token has expired). A sign-in or a switch that waits for a security key carries the choice with its pending session, so the session issued once the key is given follows the box of that sign-in and no other.

---

## Running Several Nodes

Sessions live only in the memory of the node that created them. Nodes do not share them: cluster messages carry rate-limit events and news that an account enrolled a security key, never sessions.

Behind a load balancer, route each browser to the same node (session affinity), and give every node the same `login_key`. When a browser does reach another node, after a failover or a restart, that node can then restore a session from the login token. Without affinity, each move to another node opens a new session and a new mail-server connection, and issues a new `alps_session` cookie. A sign-in or account switch waiting for its security key exists only on the node that took the password, so its `/webauthn/verify/*` requests must reach that node. See [CLUSTER.md](CLUSTER.md) for the settings every node must share.

---

## Linked Accounts

In **Settings > Linked Accounts**, choose **Link Account**. Enter the other account’s login and password, confirm the signed-in account's own password, then press **Enter** or choose **Link Account**. The display name is optional. **Cancel** clears the form.

Account linking requires `[server] login_key`. Without it, `POST /accounts` answers 400 `Account linking requires login key to be configured`.

The signed-in session must have completed two-step verification. If you have only signed in with a password, **Link Account** takes you to the setup instructions. Add a security key or authenticator app in **Settings > 2FA / WebAuthn**, then return to **Linked Accounts**. Completing setup verifies this session. If the account already has a second factor, sign in with it.

`GET /accounts` reports `link_requires_2fa` for the current session. Until verification, `POST /accounts` returns 403 `two_factor_required` before either password is checked. Once verified, the form confirms the current password (`current_password`) and signs in to the other account with the login and password given. Both checks use the [login rate limits](RATELIMIT.md).

The form cannot verify the other account's second factor. If that account has a security key or authenticator app, the request returns 403 `linked_account_requires_2fa` and neither account gains a link. If only one account uses a second factor, start from that account after completing sign-in. When both accounts already have a second factor, use separate sign-ins. Creating or recreating a link between them is currently unavailable. Enrolling a second factor after linking still allows switching subject to the [account's verification settings](WEBAUTHN.md#account-switching-with-2fa).

Each side of a link stores the login for the other account in `linked_accounts` and a credential encrypted with `login_key`. Each credential binds its password to the owner, target login and account-linking purpose. Password changes refresh each reverse credential separately.

**On upgrade**, a link saved before these account bindings requires relinking. Switching with it returns 409 `relink_required`, even when the target trusts linked accounts. Remove the old link in each account's settings and add it again where supported. Removing an older link clears that account's own entry only. Upgrade all nodes together.

Removing a link also removes this account's entry from the other account. If that cannot be done, the link is still removed here, and the answer carries the warning `reverse_link_not_cleared`.

A password change through the password plugin re-encrypts this account's new password into every account it is linked to. If any could not be updated, the answer carries the warning `linked_accounts_not_refreshed` with a count.

---

## Account Switching

To switch accounts, open the account menu in the header and choose a username under **Switch account**. If the link has a display name, the username appears below it so that accounts with the same name can be told apart. Each account's avatar colour follows its username.

While a message is sending in this tab, wait for it to finish or choose **Undo**, then select the other account again. ALPS checks this before asking the server to switch. If the tab has an unsaved contact or task, it asks before leaving the edit. A switch that fails or times out releases the loading screen.

All tabs in the same browser profile share the session cookie. Each composer keeps the login that owns its drafts. If a different account is signed in when a send or draft save reaches the server, ALPS refuses it and keeps the message open. Return to the original account to continue. A locally saved message reopens as an unsent draft and needs an explicit **Send**.

Because a session holds the mail connection of one account, a switch opens a new session:

1. The frontend requests an account switch via `POST /accounts/switch` with the target username.
2. The server reads the current account's `linked_accounts` entry from the mail server and decrypts the target's stored password with `login_key`.
3. It signs in to the target account, opening a new session. If that fails, the request fails and the current session stays open. The answer is 404 `account_not_found` when the account is not linked, 409 `relink_required` when its stored password cannot be decrypted or its mail server refuses it, and 503 `service_unavailable` when its mail server cannot be reached. For `relink_required` the account menu asks the user to remove the link in Settings and add it again with the account's current password.
4. It decides whether the target account's security key is needed (see below).
5. It closes the current session in either case. Then it either issues the new account's cookies at once, or answers `requires_2fa` and issues them after the key is given.

The target account's security key is skipped only when both hold: the target account has "Trust Linked Accounts" turned on, as [WEBAUTHN.md](WEBAUTHN.md#account-switching-with-2fa) describes, and the session being switched from has itself given its second factor. Otherwise the switch waits for the target's key: the current session is closed at once and its `alps_session` and `alps_logged_in` cookies are cleared, an `alps_2fa_pending` cookie (5 minutes) is set for the target account's pending session, and the answer is `{"requires_2fa":true}`. The new account's session cookie and login token are issued only once its key or a recovery code is given within that window. Until then the browser keeps the login token of the account it switched from, if it held a valid one.

The switch takes the persistence choice from the browser's login token. If the browser holds a valid token, the new account's `alps_session`, `alps_logged_in` and login token follow the choice made at sign-in. An active session can outlive its token within the original absolute deadline. If the token is no longer valid by the time of the switch, the switch clears it and issues the new account's cookies as browser-session cookies. A switch that completes at once then writes no login token. A switch that waits for the target's security key issues a browser-session token with the original sign-in time once verification succeeds.

Afterwards ALPS holds mail connections for this browser only for the account it switched to: that session's main connection and, when used, its background one. Linking, unlinking and a password change sign in to the other accounts briefly and close those sessions when done. While open, those sessions count against `max_sessions` and `max_sessions_per_user` like any other.

---

## User Information Persistence

ALPS keeps no database. An account's settings (`base.settings`, identities included, `base.signature` for a large signature, and `base.trusted_senders` for the trusted senders), linked accounts (`linked_accounts`), security-key record (`webauthn`, and its versions under `webauthn-state/`), GPG keyring (`gpg_keys`) and own CalDAV and CardDAV connections (`dav.connection.caldav`, `dav.connection.carddav`) are kept as IMAP METADATA entries under `/private/vendor/alps/`, or in `alps_store.json` with the maildir provider. [ARCHITECTURE.md](ARCHITECTURE.md#4-stateless-persistence-imap-metadata) lists what each entry holds and what happens on a server without METADATA, where nothing ALPS saves persists. Contacts and calendars stay on the CardDAV and CalDAV servers ([CDAV.md](CDAV.md)).

A move to another IMAP server keeps this state only if the migration copies the `/private/vendor/alps/` server annotations and the new server supports METADATA. Linked accounts and saved DAV passwords then work only under the same `login_key`; otherwise users remove and add the linked accounts again, and enter the DAV passwords again (see [Changing the Key](#changing-the-key)). Security keys work only under the same `[webauthn] rpid`, because a key is bound to the RP ID it was enrolled under (see [WEBAUTHN.md](WEBAUTHN.md)).
