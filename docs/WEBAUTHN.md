# WebAuthn and 2FA in ALPS

ALPS supports two-factor authentication (2FA) with security keys, through the WebAuthn standard, and with an authenticator app (TOTP). Once an account has either, signing in to the webmail asks for it after the password. Platform authenticators (like Touch ID, Face ID, Windows Hello) and cross-platform authenticators (like YubiKeys) both work as security keys. Any app that makes six-digit time-based codes works as the authenticator app; see [Authenticator App (TOTP)](#authenticator-app-totp).

---

## Configuration

When ALPS serves HTTPS with built-in Let's Encrypt, you can omit both `rpid` and `origins` from [`[webauthn]`](CONFIGURATION.md#5-webauthn-webauthn). ALPS uses each hostname in `[tls.letsencrypt] domains` as its own RP ID and allows the corresponding HTTPS origin on port 443. The internal listener port has no effect. Adding a TLS domain also enables WebAuthn there.

Set `origins` explicitly if only some TLS domains should support security keys, if users connect on another port, or if a proxy or file certificate provides TLS. This list replaces the TLS defaults. Include the scheme and any non-default port, and leave off the trailing slash.

```toml
[webauthn]
origins = ["https://mail.example.org", "https://webmail.example.net:8443"]
```

With `rpid` omitted, ALPS uses `mail.example.org` on the first site and `webmail.example.net` on the second. It matches the browser's `Origin` against the list for both registration and sign-in. If the header is absent, ALPS uses the request scheme and host, honoring forwarded values only from [trusted proxies](TLS.md#webauthn-behind-a-proxy). An unlisted origin or a change of origin during the challenge returns `403`.

**Each key works only under its original RP ID.** Two-factor authentication applies to the whole account. To use the same account on a second site with a different RP ID, sign in there with a recovery code, where available, and enroll a key there too. Keep the original site available to users who depend on it: [`[server] enforce_domain`](TLS.md#6-one-domain) redirects it away.

For trusted subdomains that should share keys, set a common RP ID explicitly. For example, keys enrolled under `example.org` work on both sites below.

```toml
[webauthn]
rpid = "example.org"
origins = ["https://mail.example.org", "https://webmail.example.org"]
```

When upgrading, keep any shared `rpid`. Removing a fixed `rpid` preserves existing keys on a host with that exact name, but changes the RP ID on its subdomains.

The default `display_name` is `Alps Webmail`. With no inherited or explicit origins, ALPS allows only `http://localhost:1323` and `http://localhost:5173`. An explicit `origins = []` keeps those local defaults. At startup ALPS logs the origins inherited from TLS and warns about origins without a hostname or outside a fixed RP ID.

2FA also needs a store that keeps the account's record: an IMAP server that advertises METADATA or METADATA-SERVER, or the maildir provider (see [Storage Mechanism](#storage-mechanism)).

---

## 2FA Login Flow

Signing in to an account that has a security key takes these steps:

1. **Initial Authentication**: The user submits their username and password via `POST /session`.
2. **Credential Validation**: ALPS validates the credentials against the upstream IMAP server (or the maildir provider's passwd file). While it opens the session, it reads the account's WebAuthn record (see [Storage Mechanism](#storage-mechanism)). The sign-in asks for a second factor when the record has `enabled: true` and at least one credential or an authenticator app. If the record cannot be read (for example, the mail server does not answer the request), the sign-in does not go ahead: it is answered `503` with `{"error": "Mail service temporarily unavailable", "code": "service_unavailable"}`.
3. **Pending State**: If the account asks for a second factor, ALPS does **not** issue the `alps_session` cookie. Instead, it:
   - Sets an `alps_2fa_pending` cookie carrying the pending session's token. It is HttpOnly, SameSite=Strict and Secure when the request is HTTPS (directly or through a trusted proxy), and it expires after 5 minutes (`Max-Age` 300).
   - Keeps the username and password in the pending session's memory (session data `2fa_login_credentials`), and the "Stay signed in after closing the browser" choice beside them (`2fa_kept_signed_in`). Nothing about the pending sign-in is written to IMAP METADATA.
   - Logs `sign-in awaits second factor` and returns `{"requires_2fa": true}`. When no key will be asked for and the authenticator app's code is the way in, the answer also carries `"second_factor": "totp"`, and the frontend shows the code's page instead of the key's. An account switch that awaits a second factor is answered the same way.
4. **Verification**: The frontend shows the key page, which first calls `POST /webauthn/verify/begin` with the pending cookie. It returns the assertion options, `recoveryCodesAvailable` and `totpAvailable`, and each call replaces the challenge kept for the pending session. An account with an authenticator app and no key is answered without assertion options, and so is one with both on a site where its keys cannot be asked for (an origin that is not allowed): the app's code is then the way in. The browser runs `navigator.credentials.get`, and the page posts the assertion to `POST /webauthn/verify/finish`. ALPS requests user presence only (user verification "discouraged"), so it does not require a PIN or biometric.
5. **Session Elevation**: Once the key verifies, ALPS marks the session as having given the second factor and issues it as `alps_session`. That cookie lasts 30 days when "Stay signed in after closing the browser" was ticked at the password step, and is a browser-session cookie otherwise. When `[server] login_key` is set, ALPS also sets `alps_login_token`, which records that the second factor was given, so a restored session is asked again only when the enrolled factors change (see [SESSIONS.md](SESSIONS.md)). Without `login_key` no login token is issued. ALPS clears `alps_2fa_pending` and the stored credentials, and saves the key's new signature count and flags to the record when they changed. It answers `{"success": true, "username": "..."}`.

The key or recovery-code step must finish within the 5 minutes the pending cookie lasts. After that, `/webauthn/verify/*` answers `401` and the page returns to the password form with a notice that the sign-in expired. The same happens when the pending session is gone, for example after a restart. The pending session lives in the memory of the node that accepted the password, as every session does, so in a cluster the key's requests must reach that node (see [CLUSTER.md](CLUSTER.md)).

`/webauthn/verify/begin` answers `401` when the pending sign-in is gone, `503` when the record cannot be read, and `400` when the account has no second factor. `/webauthn/verify/finish` answers `401` when the pending sign-in is gone, `400` when no challenge was issued, `503` when the record cannot be read, and `400 verification failed` for a refused key.

### Changing the Keys

Once an account has a second factor, a security key or an authenticator app, its keys can only be changed from a session that has passed it: adding one (`/settings/2fa/begin` and `/finish`) and removing one (`/settings/2fa/credential/{id}/delete`) are otherwise refused with `403 two_factor_required`. The first key needs none, since there is none yet; enrolling it counts as passing the second factor for the session that does it. Adding a further key needs no password. Reading the keys (`GET /settings/2fa`) and adding one answer `503 keys_unavailable` when the record cannot be read or saved, and the session stays signed in.

Removing a key also takes the account's password. `POST /settings/2fa/credential/{id}/delete` takes `{"current_password": "..."}`, and an empty body counts as no password. `{id}` is the key's ID as `GET /settings/2fa` lists it (padded base64url, URL-encoded in the path). The second factor is checked before the password. Then the password is checked: `400 password_required`, `403 wrong_password`, or `429 rate_limited` with `Retry-After`, and each attempt counts against the login rate limits (see [RATELIMIT.md](RATELIMIT.md)). An unknown key is `404`. A record that cannot be read or saved is `503 keys_unavailable`. On an IMAP METADATA store, an update that cannot be started, or that loses to a competing one, is answered `503` as well, with the bodies listed in [What a conflict answers](WEBAUTHN_COORDINATION.md#what-a-conflict-answers).

Adding the first key turns the second factor on, and removing the last turns it off, unless the account has an authenticator app, which keeps it on. Both are logged at info level, as sign-ins are: `security key added` and `security key removed`, with the `user`, `ip`, `session` and `agent`, the key's name (`key`) and `transports`, and the number of keys the account has afterwards (`keys`). The settings pane says, and the dialog that names a new key says again before it is saved, that signing in to the webmail asks for a key once one is added.

Whether a session needs the second factor is otherwise decided when it is opened. So that a session opened before the account enrolled a key does not keep full access, enrolling a key asks every other session of the account for it before it goes on (its next request is answered `401`, and signing in again asks for the key). Sessions live in each node's memory, so this reaches at once only the sessions on the node where the key was enrolled. For the others, a session that has not passed the second factor reads the account's WebAuthn record again from its store, at most once a minute while it is in use, and is asked for the key from the first read that finds one. A read that fails changes nothing and is tried again a minute later. A session that has passed the second factor, or already needs it, reads nothing.

In a cluster, the node where the key was enrolled also tells the other nodes over gossip, and the account's sessions there read the record on their next request instead of at the end of the minute. The message only prompts the read; the record decides. It starts with a tag byte (`0x02`) that no JSON text starts with, so a node that knows only rate-limit events, which are bare JSON, fails to decode it and drops it. If the message is lost or dropped, the minute still holds.

### Recovery Codes

A recovery code signs in once in the key's place, for when the key is not at hand: a passkey kept in another browser or on another computer, a hardware key left at home or lost. The session it opens has given the second factor, so it can add a new key and remove the old one, which is the way back without the operator.

- The first key comes with ten codes wherever recovery is available (see below), in the answer that adds it (`recovery_codes` beside `success`), and the settings pane shows them once, to copy or download. A later key comes with none. An authenticator app added to an account without a key comes with them in the key's place, and a key added beside the app then comes with none. Where recovery is not available, the first key comes with no codes: `GET /settings/2fa` then reports `recoveryCodesAvailable: false`, and the settings pane says recovery codes are unavailable on this installation.
- A code is two groups of five letters and digits, from Crockford's base32 (no `i`, `l`, `o` or `u`). It is read as it may be written down: in capitals, with spaces or no dash, an `O` for a `0`, an `I` or `L` for a `1`.
- On the key's page, "Use a recovery code" sends one to `POST /webauthn/verify/recovery` (`{"code": "..."}`), with the pending sign-in's cookie, as the key's own answer goes. A code that works is spent, before the session is let in: if the record cannot be saved, the sign-in is refused (`503 keys_unavailable`) rather than leave the code usable again. Otherwise the answer is `success`, the `username` and `recovery_codes_left`, and the session is issued as after a key. A code that is wrong or already used is `400 wrong_code`; an empty one `400 code_required`. Where recovery is not available, the request is refused with `503 recovery_unavailable`.
- Codes can be guessed, as a key's signature cannot, so each try counts against the login rate limits for the account and the address it comes from, as a password does (`429 rate_limited`, with `Retry-After`). Refused codes are also counted on their own, where a correct password does not clear them (see [RATELIMIT.md](RATELIMIT.md#3-username-based-rate-limits)).
- `POST /settings/2fa/recovery-codes` (`{"current_password": "..."}`) replaces them with ten new ones and answers with them, once. It takes what removing a key takes: a key or an authenticator app (`409 no_security_key`), a session that has passed the second factor (`403 two_factor_required`) and the password (`400 password_required`, `403 wrong_password`, `429 rate_limited`). It also answers `503 recovery_unavailable` where recovery is not available, and `503 keys_unavailable` when the record cannot be read or the new codes cannot be saved. `GET /settings/2fa` says how many are left (`recoveryCodesLeft`) and whether this installation supports recovery (`recoveryCodesAvailable`).
- Removing the last key removes the record, and the codes with it, when the account has no authenticator app. Removing the app does when it has no key. A first key or app added afterwards comes with new ones.
- A sign-in with a code is logged as `sign-in` with `"factor": "recovery code"` and `recovery_codes_left`, and a refused code as `sign-in failed` with `"reason": "recovery code refused"`. New codes are logged as `recovery codes created`. The codes themselves never reach the log.

Without `[cluster]`, recovery codes are always offered. With `[cluster]` enabled, ALPS offers them (issued with the first key, accepted at sign-in, renewable) only when the account's store is IMAP METADATA. Any IMAP server that advertises METADATA or METADATA-SERVER counts. ALPS cannot check that the backend gives fresh, complete, consistent subtree listings and atomic entry writes; the operator must ensure it (see [WebAuthn coordination](WEBAUTHN_COORDINATION.md)). In a cluster on maildir, or on an IMAP server without METADATA, recovery requests are refused with `503 recovery_unavailable` and no codes are issued.

On an IMAP METADATA store, standalone or clustered, ALPS keeps the record as versioned entries, so recovery works across ALPS instances without a separate database or backend extension. Each writer announces a uniquely named version before reading, writes its snapshot at that name, and confirms that version is still current before accepting a recovery code. A delayed write from a paused or failed node cannot overwrite a newer version. Abandoned proposals do not block a subsequent update; no lock expires or needs operator cleanup. Obsolete versions are pruned automatically, retaining the highest proposal and latest committed state.

All credential writers participate: recovery redemption and rotation, enrollment, deletion, the authenticator app and each code it signs in with, trust changes, signature counters, and malformed-record cleanup. Competing updates can return `503`; retry the operation. A lost reply can leave a code consumed without a completed sign-in, so try another code in that case. The full protocol, assumptions, upgrade procedure and adversarial checks are described in [WebAuthn coordination](WEBAUTHN_COORDINATION.md).

**Upgrade every ALPS instance together before serving traffic.** Existing `/private/vendor/alps/webauthn` records bootstrap the new format automatically; after the first committed version, `/private/vendor/alps/webauthn-state/` is authoritative. An older binary reads only the legacy entry and must not share accounts with upgraded instances. This applies to standalone instances too. Do not roll back without restoring the newest committed state to the legacy entry during maintenance.

### Authenticator App (TOTP)

An account can have one authenticator app beside its security keys, or without any. The app and the account share a secret, and the app's six-digit code of the moment answers the sign-in in the key's place. The codes are those of RFC 6238 with the parameters every app knows: HMAC-SHA-1, six digits, a new code every 30 seconds.

**Adding it** takes two requests, so that nothing is saved until the app is shown to hold the secret:

1. `POST /settings/2fa/totp/begin` answers with the `secret` (base32), the `uri` a QR code carries it in (`otpauth://totp/...`, issued under `[webauthn] display_name`), and `digits` and `period`. The secret is kept in the session's memory, for 15 minutes; the record is not written.
2. `POST /settings/2fa/totp/finish` (`{"code": "..."}`) takes the app's code and saves the app to the record. A first second factor turns it on for the account, comes with the recovery codes (`recovery_codes` beside `success`) and asks the account's other sessions for it, as a first key does.

Both are refused as adding a key is on an account that has a second factor the session has not passed (`403 two_factor_required`). They also answer `409 totp_exists` when the account has an app already, readable or not, `503 totp_unavailable` where the app is not available (see below) and `503 keys_unavailable` when the record cannot be read or saved. Finish answers `400 code_required`, `400 wrong_code`, and `400 no_setup` when no secret is waiting or it waited too long.

**In the interface.** Settings > 2FA / WebAuthn has an "Authenticator App" group. "Add Authenticator App" shows the secret as a QR code and as a setup key to type, and saves once the app's code is entered. The app is then listed there, with a button that removes it after asking for the password.

When adding the app turns on two-factor authentication, the recovery codes appear immediately and stay visible while settings refresh. If the server can no longer read the app's secret, settings recommends adding it again only when enrollment is available. When enrollment is unavailable, settings asks the user to contact the administrator before removing the app.

At sign-in the code has a page of its own, `#/login/totp`, shown after the password. An account whose only second factor is the app goes there directly. An account that also has a security key is asked for the key first, and "Use an authenticator app" leads to the code. The code is asked for in six boxes, three and three, here and in the dialog that adds the app, drawn over a single field, so a pasted code, or one filled in by the browser or a password manager, lands whole. The page sends the code automatically once all six digits are in. Pressing Enter or clicking "Sign in" requires the same six digits. The field keeps the digits of what is typed or pasted, up to six: the space an app shows in its code, and any text a paste brings around it, are dropped.

The page offers a recovery code or a security key when available. If the account has an app, a browser without WebAuthn goes to the app's page unless the user has already chosen to use an available recovery code. In that case the recovery field keeps what the user typed and offers a switch to the app. If no second factor can be used, the page directs the user to the administrator and offers a way back to sign-in.

**Signing in**: `POST /webauthn/verify/totp` (`{"code": "..."}`), with the pending sign-in's cookie, as the key's own answer goes. An accepted code answers `success` and the `username`, and the session is issued as after a key.

- A code is read with or without the space some apps show in its middle. The code before the current one and the code after it are accepted too, for a clock that is a little off.
- A code is accepted once. The record keeps the step of the last code accepted (`last_step`), and no code of that step or an earlier one is accepted again, the one that added the app included. Someone who signs out and in again within the same half minute waits for the app's next code.
- The step is saved before the session is let in: if the record cannot be saved, the sign-in is refused (`503 keys_unavailable`).
- Codes can be guessed, as a key's signature cannot, so each try counts against the login rate limits for the account and the address it comes from, as a password does (`429 rate_limited`, with `Retry-After`). Refused codes are also counted on their own, where a correct password does not clear them (see [RATELIMIT.md](RATELIMIT.md#3-username-based-rate-limits)).
- A refused code, or one already used, is `400 wrong_code`; an empty one `400 code_required`; an account without an app `400 no_totp`; an app whose secret cannot be read `409 totp_unreadable` (see below). A `401` says the pending sign-in is gone.

**Removing it**: `POST /settings/2fa/totp/delete` (`{"current_password": "..."}`) takes what removing a key takes: a session that has passed the second factor (`403 two_factor_required`), then the password (`400 password_required`, `403 wrong_password`, `429 rate_limited`). An account without an app is `404 no_totp`. Removing the app from an account without a key turns the second factor off and removes the record, recovery codes and trust included.

`GET /settings/2fa` reports `totpEnabled`, `totpAddedAt`, `totpAvailable` and `totpUnreadable`.

The app added and removed are logged at info level as `authenticator app added` and `authenticator app removed`, with the `user`, `ip`, `session` and `agent` and the number of security keys the account has beside it (`keys`). A sign-in with a code is logged as `sign-in` with `"factor": "authenticator app"`, and a refused code as `sign-in failed` with `"reason": "authenticator code refused"`. Neither the secret nor a code reaches the log.

**Availability.** The authenticator app is available when all of these hold. Otherwise `totpAvailable` is false and enrollment returns `503 totp_unavailable`. Verification also returns `503 totp_unavailable` unless an enrolled app has lost its encryption key, as described below. Security keys and removal of an existing app remain available.

- `[server] login_key` is set, since the secret is encrypted with it (see below).
- The account's store keeps what is saved in it: an IMAP server with METADATA, or the maildir provider. On an IMAP server without METADATA the app would be forgotten when the connection closes (see [Storage Mechanism](#storage-mechanism)).
- Recovery codes are available (see [Recovery Codes](#recovery-codes)): always without `[cluster]`, and with it only on an IMAP METADATA store. Accepting a code once takes the same coordinated write as spending a recovery code.

**The secret is stored encrypted.** A code can only be checked against the secret itself, so the record keeps the secret, where a security key leaves only a public key. It is encrypted with `[server] login_key`, as the passwords of linked accounts and of CalDAV and CardDAV connections are, so reading the account's METADATA is not enough to make its codes. The ciphertext also names the account it belongs to: one copied into another account's record is not accepted there. As with security keys, the second factor protects the webmail, not IMAP, and someone who can write the account's METADATA can still remove the record.

**After `login_key` changes**, or when it is removed from the configuration, the secrets encrypted with the old key cannot be read. Such an account is still asked for its second factor; it is not let in on the password alone. `/webauthn/verify/begin` reports `totpAvailable` false, a code is answered `409 totp_unreadable` without counting as a wrong one, and `GET /settings/2fa` reports `totpUnreadable`. The user signs in with a security key or a recovery code and removes the app. They can add it again once the server has a `login_key`. An account with neither is reset by the operator, as in [When the Key Is Lost and the Codes Are Gone](#when-the-key-is-lost-and-the-codes-are-gone).

**Upgrading.** An ALPS binary from before the authenticator app reads an account that has only an app as having no second factor, and signs it in with the password alone. Every ALPS instance must be upgraded together before serving traffic, as for recovery codes.

### When Codes Are Refused

Whoever reaches the second step has given the account's password. When the codes entered there are then refused, ALPS tells the account's owner: it places a message in the account's INBOX, unread, with the time, the IP address and the browser of the attempt. The message says there is nothing to do if it was the owner, and to change the password if it was not. The second factor protects the webmail only, so a password someone else knows still opens the mail over IMAP.

- The message is written after 3 refused codes for the mailbox within an hour, authenticator codes and recovery codes alike, whether they came in one sign-in or in several. A code that is accepted starts the count over. It is also written when a code is turned away (`429 rate_limited`) because the mailbox's refused codes reached their limit. A code turned away by a limit that other sign-ins reached (those from the same address, refused passwords, or the whole server's) is not read and does not count. A security key that fails to verify does not count: its answer cannot be guessed.
- An account gets at most one such message in 24 hours. The time of the last one is kept in the account's store (`/private/vendor/alps/second_factor_notice`), so the nodes of a cluster share it. The count of refused codes is each node's own.
- The message is stored over the IMAP connection the pending sign-in holds, not sent: it needs no SMTP server, and every mail program the account is read with shows it. It is from the account's own address under `[webauthn] display_name`, and carries `Auto-Submitted: auto-generated`.
- It is written in the language the account chose in settings, and in English for an account that chose none. The texts are in `plugins/base/mailtext.go`.
- The answer to the code does not depend on it. A message that cannot be stored is logged as an error and tried again at the next refused code. One stored is logged at info level as `refused codes notice stored`, with `user`, `ip` and `session`.

### When the Key Is Lost and the Codes Are Gone

An account whose keys and authenticator app are not at hand and whose codes are used up or lost cannot pass the second factor. IMAP and SMTP clients are not affected: this second factor protects the webmail.

For a versioned IMAP record, the operator resets the account by writing a **new committed deletion tombstone**, not by removing the legacy entry or clearing the version namespace:

1. Drain credential updates for the account on all ALPS instances. Read `/private/vendor/alps/webauthn-state` using `GETMETADATA (DEPTH infinity)`.
2. Choose a version number greater than every returned entry, formatted as 20 decimal digits, and a fresh 32-character lowercase hex ID. The new entry name is `/private/vendor/alps/webauthn-state/<number>-<id>`.
3. `SETMETADATA` that entry to `{"version":1,"committed":true,"data":null}`. Read the subtree again and confirm the new entry is greatest before reopening traffic; retry with a higher version if another writer raced it. Keep the tombstone and the existing version fence so a delayed old write cannot restore the keys.

Write the entry exactly in this form: while an entry under `webauthn-state/` is malformed, the account's record cannot be read, and its webmail sign-ins are refused with `503` until the entry is corrected or removed.

For the maildir provider, reset the account by removing the `webauthn` key from `alps_store.json` in the account's maildir directory. That directory is the expanded `[provider.maildir] path`, or `<home>/Maildir` from the passwd file when no path is set (see [MAILDIR.md](MAILDIR.md)). Keep the file valid JSON: ALPS cannot read the record, or the account's settings, from a file that does not parse. The versioned `webauthn-state` entries are not used with maildir.

The next sign-in reads the tombstone, or the missing key, as no security keys, asks for the password alone, and can enroll a new key, with new codes where recovery is available. Sessions already open retain the second factor they gave.

---

## Account Switching with 2FA

ALPS has an account switcher that moves between linked accounts without asking for their passwords (see [SESSIONS.md](SESSIONS.md)). An account with a security key or an authenticator app still asks for its own second factor when it is switched to.

`POST /accounts/switch` into an account that has a second factor, when trust does not waive it (see below), ends the current session at once and clears its cookie. It answers `{"requires_2fa": true}` and sets `alps_2fa_pending` for the target account for 5 minutes. The target account's key, its authenticator app's code, or one of its recovery codes, completes the switch. Leaving the key page does not return to the account switched from: its session has already ended, and the browser goes back to the sign-in page.

The **"Trust Linked Accounts"** setting can waive the prompt when switching over an existing link. [Creating a link](SESSIONS.md#linked-accounts) always requires a session that has completed two-step verification and confirmation of the signed-in account’s password. The other account must be able to sign in with its password alone. If both accounts already use a second factor, sign in to each directly.

### How Trust Linked Accounts Works

Trust is turned on in Settings > 2FA / WebAuthn. Once the account has a security key or an authenticator app, a "Trust Linked Accounts" group appears there. Tick "Allow switching to this account without 2FA" and confirm with the account's password. This tells ALPS that a switch into this account may skip its 2FA prompt under the conditions below.

The prompt is skipped only if **both** of the following conditions are met:
1. The **target** account has `trust_linked_accounts = true`, turned on under the rules below (`trust_linked_accounts_version` is set).
2. The **source** session (the account the user is switching *from*) is actively authenticated with 2FA (`IsAuthenticated2FA() == true`).

If these conditions are met, the server skips the WebAuthn challenge, immediately logs the user into the target account, and marks the new session as 2FA-authenticated as well.

Because trust waives the target account's own second factor, turning it on (`POST /settings/2fa/trust-linked-accounts` with `{"trust": true, "current_password": "..."}`) requires all of:
- at least one enrolled security key, or an authenticator app, on the account (otherwise `409 no_security_key`);
- a session that has passed the second factor (otherwise `403 two_factor_required`);
- the account's current password, checked against the session's in constant time (`400 password_required`, `403 wrong_password`). Attempts count against the login rate limits (`429 rate_limited`, with `Retry-After`).

Turning it off (`{"trust": false}`) needs only a session. Either way, a record that cannot be read or saved is `503 keys_unavailable`.

Turning trust on stores `trust_linked_accounts_version` beside it, naming the rules it was turned on under. Trust stored without it was turned on before these rules, when any session of the account could turn it on, and is read as off: the settings show it unticked, switching accounts does not honour it, and the record's next save drops it. The owner turns it on again, as above, if they want it. There is no migration to run; each account's record is read this way from the first time an upgraded node reads it.

Every ALPS instance must be upgraded together before serving traffic (see [Recovery Codes](#recovery-codes)); mixing binaries is not supported.

> [!TIP]
> With trust on in the linked accounts, the key is asked for once, at the sign-in to the first account. Switching from that session to a linked account that trusts it does not ask again.

---

## Logging

When a key's signature count does not go up, ALPS logs `security key may have been copied` at warn level with `user`, `ip`, `session` and `key`. Keys that always report 0 are exempt. The sign-in still goes ahead, the key stays marked in the record, and the operator should follow it up.

The other 2FA lines are in the log table of [CONFIGURATION.md](CONFIGURATION.md#4-logging-logging):

- `sign-in awaits second factor`, when the password was accepted and the key is asked for.
- `sign-in` after the key, with `2fa: true`, `remember` and `factor: "security key"`, after an authenticator app's code with `factor: "authenticator app"`, or after a recovery code with `factor: "recovery code"` and `recovery_codes_left`.
- `sign-in failed` with `reason: "second factor refused"`, `session` and `error`, or with `reason: "authenticator code refused"` or `reason: "recovery code refused"` and `session`.
- `account switch awaits second factor`, and `account switch` with `2fa_trusted`.

The message that tells an owner of refused codes is logged as `refused codes notice stored` (see [When Codes Are Refused](#when-codes-are-refused)).

Key changes and new recovery codes are logged as `security key added`, `security key removed` and `recovery codes created` (see [Changing the Keys](#changing-the-keys) and [Recovery Codes](#recovery-codes)), and the authenticator app as `authenticator app added` and `authenticator app removed` (see [Authenticator App (TOTP)](#authenticator-app-totp)).

---

## Storage Mechanism

ALPS is stateless and does not use a database. The WebAuthn record is kept in the account's own store:

- **IMAP with METADATA** (RFC 5464): private entries under `/private/vendor/alps/`, namely the legacy `webauthn` entry and the versioned entries under `webauthn-state/` (see [WebAuthn coordination](WEBAUTHN_COORDINATION.md)). The IMAP server must advertise METADATA or METADATA-SERVER.
- **Maildir**: the `webauthn` key of `alps_store.json` in the account's maildir directory (see [MAILDIR.md](MAILDIR.md)). The versioned entries are not used.
- **IMAP without METADATA**: ALPS logs, once per process, that it uses a transient store instead. That store lasts only as long as the session's IMAP connection. A security key added there is forgotten when that connection closes, so 2FA needs a server with METADATA (see [MAIL_SERVER.md](MAIL_SERVER.md)).

With IMAP METADATA, the greatest committed versioned entry is the account's record, and the legacy `/private/vendor/alps/webauthn` entry is read only until the first committed version exists.

The record is a JSON object containing:
- `enabled`: Boolean indicating if 2FA is active.
- `credentials`: An array of enrolled authenticators (storing the public key, credential ID, transport types, an assigned nickname and when the key was added).
- `totp`: The authenticator app, when the account has one: its secret encrypted with `login_key` (`secret_enc`), `added_at`, and `last_step`, the 30-second step of the last code accepted. See [Authenticator App (TOTP)](#authenticator-app-totp).
- `trust_linked_accounts`: Boolean indicating if linked accounts can skip the 2FA prompt. It is only kept beside at least one credential or an authenticator app: removing the last second factor removes the record, trust included, and a record without one is read as trusting no one.
- `trust_linked_accounts_version`: Present while trust is on, naming the rules it was turned on under (currently `1`: a second factor on the account, a session that passed it, and the password); omitted when trust is off. Trust without it is read as off.
- `recovery_codes`: The recovery codes not yet used, each as the hex SHA-256 of the code written without its dash, in lower case; omitted when there are none. The codes themselves are kept nowhere. A code is 50 random bits and is tried only against the login rate limits, so a plain hash is enough to keep it from being read back.

An instance that does not know `recovery_codes` or `totp` must not serve the same accounts: every ALPS instance must be upgraded together before serving traffic (see [Recovery Codes](#recovery-codes)).
