# OpenPGP Encryption (GPG)

The gpg plugin adds OpenPGP encryption to ALPS. It signs and encrypts an outgoing message, its text, images and attached files, and it decrypts encrypted messages in the reader.

All of the cryptography runs in the browser, with OpenPGP.js 6.3.2. The page loads the library the first time it needs it. The server only stores the user's keyring and hands it back. It never receives the passphrase or an unlocked private key.

Recipients' public keys come from their contacts on the CardDAV server, so the plugin depends on the carddav plugin (see [CDAV.md](CDAV.md)).

This document explains how the plugin is enabled, where the keyring is kept, how keys are created and unlocked, and what happens when a message is sent or read.

---

## 1. Enabling the Plugin

The gpg plugin is compiled into ALPS. It has no `server` and no options, only `enabled`:

```toml
[plugin.base]
enabled = true

[plugin.gpg]
enabled = true

# Recipient keys are looked up through carddav.
[plugin.carddav]
enabled = true
server = "https://dav.example.com/"
```

A `[plugin.gpg]` section that says `enabled = false` keeps the plugin out. If any `[plugin.*]` section sets `enabled = true`, ALPS loads only `base` and the plugins whose own sections set it; otherwise gpg loads with or without a section. So with such sections, set it in `[plugin.gpg]` too, as the example above and `config.example.toml` do. When the plugin is not loaded, the frontend drops its Settings tab and its hooks. The full key reference is in [CONFIGURATION.md](CONFIGURATION.md).

### The carddav Dependency

The plugin finds recipients' keys through carddav's `/contacts` route. Without carddav, or for a user with no CardDAV server (neither the administrator's nor one of the user's own, see [CDAV.md](CDAV.md#connections-in-settings)), that lookup fails, and every encrypted send to anyone other than yourself stops with an error and is not sent. Generating, importing and decrypting work without carddav. Verifying a signature from a contact needs their public key in the address book.

### The Mail Server

The keyring is one of the per-account records ALPS keeps in IMAP METADATA. Without METADATA on the IMAP server it is not kept (see [The Keyring](#2-the-keyring) and [MAIL_SERVER.md](MAIL_SERVER.md)).

---

## 2. The Keyring

Each account has at most one keypair. The keyring is a JSON object with two armored blocks:

| Field | Content |
| --- | --- |
| `public_key` | The public key block, which Settings copies for you to give to correspondents. |
| `encrypted_private_key` | The private key block, encrypted with the user's passphrase. |

### Where It Is Kept

The keyring is saved under the account store key `gpg_keys`:

- With the IMAP provider, it is the server METADATA entry `/private/vendor/alps/gpg_keys`. It therefore follows the account to every browser and every ALPS node.
- On an IMAP server without `METADATA` or `METADATA-SERVER`, ALPS uses a transient in-memory store. The keyring lasts only as long as that IMAP connection, and is lost after it.
- With the maildir provider, it is in `alps_store.json` at the root of the user's maildir (see [MAILDIR.md](MAILDIR.md)).

The other records kept the same way are listed in [ARCHITECTURE.md](ARCHITECTURE.md#4-stateless-persistence-imap-metadata).

### Routes

| Method | Path | What it does |
| --- | --- | --- |
| `GET` | `/gpg/keys` | Returns the keyring, read from the server rather than from a cached copy. Both fields are empty strings when nothing is stored. |
| `POST` | `/gpg/keys` | Saves the JSON body as the whole keyring. While a keypair is stored, only a request with `?replace=1` replaces it; any other answers `409` and keeps the stored keypair. Without `?replace=1`, a stored keyring that cannot be read gives `500`, and nothing is saved. |
| `DELETE` | `/gpg/keys` | Overwrites the keyring with an empty one. |

Each route answers `401` without a session. When the mail server cannot be reached while a route reads or writes the keyring, the answer is `503 {"error":"mail_server_unavailable"}`, and the login token is kept, so the browser's next request can restore the session; when the mail server refuses the session's credentials, the answer is `401` and the user is signed out.

---

## 3. Managing Your Key (Settings > GPG Keys)

The plugin adds a **GPG Keys** tab to Settings. With no keypair stored, the tab offers **Generate New Keypair** and **Import Existing GPG Keypair**. With one stored, it shows the public key's fingerprint, a button that copies the public key block, and **Purge Keypair**. To replace a keypair, purge it first.

If the keyring cannot be read (an error answer, or none in time), the tab says *Could not load the GPG keys.* and offers only **Try again**, never Generate or Import.

A tab that shows no keypair saves without `replace=1`. If a keypair was stored meanwhile, from another tab or browser, the server keeps it and answers `409`: the generate or import fails (*Failed to generate keys: 409 Conflict*, or *Import failed: 409 Conflict*), and the tab reads the keyring again and shows the stored keypair.

### Generating a Keypair

**Generate New Keypair** asks for a new passphrase, then asks for it again. If the two differ, ALPS says so and asks again. An empty passphrase is refused in the prompt, and Cancel stops without a keypair. OpenPGP.js then creates the keypair with `type: 'ecc'` and `curve: 'curve25519Legacy'`. That gives an OpenPGP v4 key with an Ed25519 primary key for signing and a Curve25519 subkey for encryption.

- The key does not expire.
- Its user ID is the account's display name (Settings > Identity) with the account's own address, or the address alone when no display name is set. A login that is not an email address, such as a bare user name, gives no address part, and stands as the name when no display name is set.
- The revocation certificate OpenPGP.js returns is neither kept nor shown.

The private key is encrypted with the passphrase before the keyring is saved.

### Importing a Keypair

**Import Existing GPG Keypair** takes a pasted public key block and a pasted private key block, for example from `gpg --armor --export-secret-keys`. Both are required, and each must parse as an OpenPGP key.

1. If the private key is protected by a passphrase, ALPS asks for that passphrase and unlocks the key in the browser. A wrong passphrase is asked for again; Cancel ends the import. The key keeps this passphrase. To use another in ALPS, change it in your OpenPGP software before you export the key.
2. If the private key has no passphrase, you set one, entered twice. ALPS does not store a private key without a passphrase, as whoever can read the account's data on the mail server could then use it.
3. ALPS encrypts the private key with the passphrase and saves it with the public key block as pasted.

ALPS does not check that the public block holds a public key, or that the two blocks belong to the same key. It saves the public block as pasted, and the tab copies it as saved for you to give to correspondents, so paste the public key of the private key you import.

### Purging the Keypair

**Purge Keypair** asks for confirmation, then deletes the keyring from the server. Mail encrypted to that key cannot be read in ALPS until the same key is imported again.

Saving a new keypair, by generating or importing, and purging also make that browser tab forget the unlocked key (see [Unlocking the Private Key](#4-unlocking-the-private-key)).

---

## 4. Unlocking the Private Key

The first operation that needs your private key fetches the keyring with `GET /gpg/keys` and asks for the passphrase. That is an encrypted send, once the recipients' keys are found, opening an encrypted message, or **Edit Draft** on an encrypted draft. Saving an encrypted draft does not ask, except to read back the files of an earlier one after the page was loaded again (see [Drafts](#drafts)). A wrong passphrase is asked for again. Cancel stops the operation.

The unlocked key is held only in the page's memory, never in `sessionStorage` or `localStorage`. Each browser tab unlocks it separately. It is forgotten when:

- the page is reloaded or closed (a completed switch to a linked account reloads it),
- you sign out, you are signed out for inactivity, or the session expires,
- a new keypair is saved, or the keypair is purged, in the same tab.

---

## 5. Sending Encrypted Mail

The plugin adds a lock button, **Toggle GPG Encryption**, to the composer toolbar. It is on when you reply, or reply to all, to a message the reader decrypted, and when you open an encrypted draft. It is off in every other new composer window: a new message, a forward, a draft that is not encrypted, and a reply to a message that was not encrypted or could not be decrypted. A composer window that the page restores after a reload keeps the setting it had. While the button is on, the draft is encrypted too (see [Drafts](#drafts)). While it is off, the plugin leaves the message alone.

A reply to a PGP/MIME message quotes its decrypted text (see [Replies](#replies)). Turning the lock off in such a reply asks first, because the quote would then be saved and sent readable. The same question comes in an encrypted draft that answers a message, when it is opened again: the draft does not say whether the message it answers was encrypted.

With the button on, the plugin does the following when the message is sent, after the Undo countdown that follows Send:

1. It looks up a public key for every To, Cc and Bcc recipient except your account's own address (see [Finding Recipient Keys](#finding-recipient-keys)).
2. If any recipient has no key, an alert names them (*Cannot encrypt: Missing public keys for: …*) and the contact field a key goes into, and nothing is sent.
3. It reads the attached files, and the images the message shows in its text (see [Files and Images](#files-and-images)).
4. It unlocks your private key.
5. It signs the text, with those files and images, with your private key and encrypts it all to every recipient's key and to your own.
6. The message is sent as PGP/MIME, with the encrypted text in place of the original body.

A cancelled passphrase prompt stops the send without a message. Any other error in these steps stops the send with an alert: *No private GPG key is stored. Import or generate one in Settings.* for an account with no private key, *Could not read your GPG keys. Please try again.* when the keyring cannot be read, *The message was not sent, because the file “…” could not be read. Try again, or remove the file and attach it again.*, or the same about an image in it, when that happens, and *Could not encrypt this message. Please try again.* for anything else. The underlying error is written to the browser console. Whenever the send stops, the composer window comes back with the message as written.

### Finding Recipient Keys

For each recipient, the plugin takes the bare address (`bob@example.com` from `Bob <bob@example.com>`) and searches the contacts with `GET /contacts?query=<address>`. That is a CardDAV text search on the cards' `FN` or `EMAIL` in every address book the server lists (see [CDAV.md](CDAV.md#address-books-and-calendars)). Its results include every card whose name or addresses contain the address.

The plugin considers cards that have a public key and list the recipient's address among their email addresses. The address must equal one of the card's addresses, compared bare and without regard to case, so a card for `superbob@example.com` does not qualify for `bob@example.com`.

The card's public key is its preferred `KEY` property. In ALPS it is the contact's **Public Key** field, which the contact's page shows as the key's fingerprint, with a button that copies the key. Its value must be an ASCII-armored public key block. The key must have a valid self-certified user ID for that address and a usable encryption key. OpenPGP.js checks certification, expiration and revocation. ALPS skips unusable cards and stops the send if no key qualifies or the qualifying cards disagree on the primary key fingerprint.

A self-certification says the key owner claims the address. ALPS relies on the configured CardDAV service for the key and does not pin fingerprints across lookups. Confirm the fingerprint with the recipient independently before relying on a contact’s key.

Your account's own address, the one you signed in as, is not looked up, because the message is always encrypted to your own key. Any other address of yours, such as an identity's, is looked up like any recipient's.

### Saving a Key From a Message

ALPS does not save keys on its own. When a message carries a public key for the address it is from, a notice above the message shows the key's fingerprint and **Save Key**, which writes the key to the **Public Key** field of the sender's contact. With no contact for the address, one is created with the sender's name.

- A From address can be forged, and a key in the message proves nothing about it. Check the fingerprint with the sender in another way, such as by phone, before you save the key.
- The key can be attached to the message or, in an encrypted one, be among its decrypted files. ALPS looks in files of the type `application/pgp-keys` and in files whose name ends in `.asc`, up to five files of 512 KiB each, in ASCII armor or in binary. It reads them after the message is shown.
- A key is offered only if encrypting can use it: it must have a valid self-certified user ID for the From address and a usable encryption key. For a file with several keys, that is the first such key, and only that one is saved. A private key is never offered.
- There is no notice when encrypting finds the key already, for a message from your account's own address, for one with several From addresses, or without a CardDAV server. A message from one of your identities is treated as any other, because encrypting looks that address up too.
- When the contact holds another key, or one that can no longer be used, the notice says so, and **Replace Key** asks before it removes that key. If several contacts with the address hold another key, all of them get the new one, because encrypting stops when they disagree.
- Only the key changes in a contact. If the contact was changed elsewhere in the meantime, nothing is written, and the notice says that the key could not be saved.

### The Encrypted Message

The message goes out as PGP/MIME ([RFC 3156](https://www.rfc-editor.org/rfc/rfc3156)), whether it was written in rich text or plain text:

```
multipart/encrypted; protocol="application/pgp-encrypted"
  application/pgp-encrypted    "Version: 1"
  application/octet-stream     the armored message, encrypted.asc
```

- What is encrypted is a MIME entity. For a message written in rich text it is a `multipart/alternative` with the plain text and the HTML, so the recipient keeps the formatting; for one in plain text it is a `text/plain` part. Images the HTML shows stand beside the `multipart/alternative` in a `multipart/related`, each under the Content-ID the HTML names. Attached files follow all of it in a `multipart/mixed`, with their names and types. The browser builds, signs and encrypts it.
- The result is one ASCII-armored `-----BEGIN PGP MESSAGE-----` block. The browser sends it to the server as the message's text, with `pgp_mime=1`, and the server writes the envelope around it. The server refuses, with status `400`, a message so marked that has an HTML body, an attachment, or any text outside the block. A draft is held to the same.
- Your own key is the public half of your unlocked private key. Encrypting to it lets you read the copy in Sent.
- The copy saved to Sent is the same message, with a Bcc header when it had Bcc recipients.
- A mail client without PGP/MIME support shows an empty message with two files, one of them `encrypted.asc`. That file can be decrypted with any OpenPGP tool, and gives the MIME entity.

ALPS used to send inline PGP, an armored block in a `text/plain` part. It still reads those messages (see [Inline PGP](#inline-pgp)).

### Files and Images

Everything the composer lists as an attachment is encrypted with the message: new uploads, a forwarded message's files and a reopened draft's. So are the images of a message written in rich text: a signature logo, an image inserted or pasted in the text, and an image shown in a forwarded message.

- An image belongs to the text when the message's HTML refers to it by Content-ID. The composer may list it as an attachment all the same: some mail programs file the images of a text as attachments, and a forward keeps them listed. Any other file is encrypted as an attachment.
- A reply can carry a part that the message it answers files inline and does not show, such as a PDF. The composer does not list it, so an encrypted reply leaves it out.
- The browser needs the files themselves. One that a saved draft holds, or the forwarded message, is read back from the mail server when the message is sent, as it is stored there. One inside an encrypted draft is in the page already (see [Drafts](#drafts)). In a draft, an image of the text is found by its Content-ID, and a file has to have the name the composer lists. One that no draft holds yet is taken from the page it was added in, which no longer has it when it is loaded again before a draft was saved. When a file cannot be read, the send stops, and an alert names it.
- The request names none of them. The draft that held them is deleted once the message is sent, as after any send, and so is an upload that no draft holds yet.
- Encryption makes a file about 1.9 times as large. All of them travel in one request, of which the server reads 32 MiB, so about 17 MiB of files and images fit in a message, and less where the mail server's own limit is lower. A larger message is refused with `413 message_too_large`, and one that takes longer to arrive than `read_timeout_sec` with `408 upload_timed_out`. Nothing is sent, and the composer comes back with the message as written.

### Drafts

While the lock is on, ALPS stores the draft encrypted as well: its text, its images and its files, in one PGP/MIME message like the one that is sent. It is encrypted to your own key alone and is not signed. That takes only the public half of the key, so saving asks for no passphrase.

- The subject, the recipients and the sender of the draft stay readable, as those of a sent message do.
- A draft that cannot be encrypted is not stored. The window stays open, and a notice says why: there is no key, the keyring cannot be read, or a file cannot be read. ALPS never stores a readable draft instead.
- Turning the lock on or off counts as a change to the message, so the next save stores the draft the other way and removes the copy before it. To turn it off, the page first uploads the files the encrypted draft holds. If an upload fails, the lock stays on.
- **Edit Draft** decrypts the draft and opens it with its text, its formatting, its images and its files, and with the lock on. If the draft cannot be decrypted, or you cancel the passphrase, no window opens and the draft stays as it is. It opens any PGP/MIME draft encrypted to your key, one from another mail program among them, and other programs with PGP/MIME support can open the drafts ALPS stores. A signature on a draft is not checked.
- The server cannot take a file out of an encrypted draft. So the page keeps the files while the window is open, and encrypts and sends them all again with each save.
- When the page is loaded again, it no longer has the files, and has to decrypt the stored draft to save them with the next one. While your key is locked, the autosave does not interrupt you: a notice says that the draft is not saved and offers **Unlock**. **Save & close** asks for the passphrase itself. A draft without files or images is saved without it.
- An encrypted draft counts against the same size limits as an encrypted message.

---

## 6. Reading Encrypted Mail

### PGP/MIME

For a top-level `multipart/encrypted` message with an `application/pgp-encrypted` control part, the reader fetches the second part and decrypts it in the browser. It accepts both ASCII armor and binary OpenPGP data. The reader decodes the enclosed MIME body, using your preferred view when both plain text and HTML are available. Plain text keeps literal markup. HTML passes through the reader's sanitizer with remote content blocked.

Images the HTML refers to by Content-ID are shown in their place, from the decrypted message. An image the HTML only links to, or in a format browsers do not draw, such as TIFF, is offered as a file instead.

Use the download buttons below the encryption notice to save individual decrypted files, and beside the plain text the images too. The message's original encrypted parts remain available in the attachment list. The reader keeps the decrypted body and files out of its session cache.

### Replies

A reply, or reply to all, to a PGP/MIME message quotes what the reader shows of it, the HTML or the plain text, as a reply to any message does. It opens with the lock on, so the quote is encrypted with it, in the draft and in the message that is sent.

- The images the quoted HTML shows go with the quote. They stay in the page, and are not uploaded while the lock is on. After a reload, before a draft is stored, they are read from the quoted message again, which takes the key.
- Attached files are not carried, as in any reply.
- A forward quotes nothing of the message, and opens with the lock off. It carries the encrypted parts as files.
- A message that could not be decrypted is not quoted.

### Inline PGP

Before the reader shows a message body, the plugin looks for `-----BEGIN PGP MESSAGE-----` in it. If it finds one, it takes the text from there to the first `-----END PGP MESSAGE-----` after it; without such a line, the body is shown as it is, with no banner. It reads that block as an OpenPGP message, and only a block that reads leads it to unlock your private key and decrypt the block. The decrypted text replaces the block, and the message is then shown as HTML. Text around the block is kept, and in a plain-text body it is shown as written.

In an HTML body, only a block that stands in the message's running text is decrypted. One anywhere else, such as in a tag, a comment, a link or a form control, is left as it is, with no banner, and your key is not asked for.

- Decrypted text that is an HTML body, opening with a block tag such as `<p dir="auto">` and ending with a tag, is shown as HTML. Earlier versions of ALPS encrypted rich text that way. Any other text is HTML-escaped, with its line breaks kept, so text that only mentions a tag is shown as written.
- Either way, the result then goes through the reader's HTML sanitizer, as any HTML message does.
- Remote content is blocked in the whole message, the text around the block included, as in PGP/MIME. The reader does not offer to load it, and no setting under **Show Remote Content** loads it, **Always load** and **Load from trusted senders** included.
- The decrypted text of a block stays in the reader. A reply, a forward, **Edit as New** and, on a draft with an inline block, **Edit Draft** start from an HTML body as it was received, with the block still encrypted. A reply to or a forward of a plain-text body with a block quotes none of it.

### Decryption status

- An info banner says *The content of this message was end-to-end encrypted with GPG.*
- If decryption fails, the encrypted text stays as it is, under an error banner that names the cause: *This encrypted message could not be read. It may be damaged.* for a block that does not read, *No private GPG key is stored. Import or generate one in Settings.*, *Could not read your GPG keys. Please try again.*, *Decryption was cancelled.* for a cancelled prompt, *This message was not encrypted to your stored GPG key.* when none of the keys the message names is yours, and *Could not decrypt this message with your GPG key.* for any other failure.

The same banner reports the signature separately. It identifies unsigned content, shows the primary key fingerprint when every signature verifies, and warns when a signature cannot be verified. When the contacts hold no usable key for the sender, there is nothing to check a signature with, and the banner says that instead, as information and not as a warning: like unsigned content, it is neither confirmed nor refuted. Verification covers only the decrypted content. The outer mail headers and any text around an inline block remain outside that signature.

For a single From address, ALPS checks against the public half of your own key for your account address. For other addresses it searches the configured CardDAV address books by that address while opening encrypted mail. This lookup can take up to five seconds. The same address, self-certification and fingerprint agreement checks apply as on send. OpenPGP.js verifies the signature with that key. If the key is unavailable or the signature does not verify, the decrypted content is still readable. An address book that cannot be read, or contacts that hold different keys for the address, leave the signature unverified.

Only the message reader decrypts. The print view uses the original message.

---

## 7. What Is and Is Not Encrypted

The plugin encrypts the message's text, the images it shows and the attached files, their names and types included, when a draft is saved and when the message is sent. It replaces the request's text with the armored message, empties its HTML, removes the fields that name the files and images and marks the request `pgp_mime`. Every other part of the request goes as the composer built it. So the subject, the From, To, Cc and Bcc addresses and the other headers are not encrypted.

Some of a message is readable elsewhere while you write it:

- An uploaded file is on the ALPS server unencrypted until a draft holds it. The composer saves the draft as soon as the upload ends, and the page then deletes the upload.
- A draft saved before the lock was turned on was stored readable. The next save replaces it.
- The browser keeps the text of an open composer window in its local storage, so that it survives a reload, until the window is closed. In a reply to an encrypted message, that includes the text it quotes. The contents of the files are not kept there.

The encrypted message also carries, unencrypted, the ID of each key it is encrypted to, Bcc recipients' keys included, so every recipient can see which keys those are.

---

## 8. Hooks Used

The plugin's backend is the `/gpg/keys` routes. Everything else is in its frontend, `plugins/gpg/frontend/`. It registers its hooks with the plugin id `gpg`, so they run only when `/session` lists the plugin as enabled. How hooks are invoked is described in [PLUGINS.md](PLUGINS.md#frontend-hooks).

| Registration | What the plugin does |
| --- | --- |
| Settings tab `gpg` | The **GPG Keys** tab, the `alps-gpg-settings` component, fetched the first time the tab is shown. |
| `composer:toolbar` | Returns the lock button, which turns `encryptGpg` on or off for the composer window. Turning it off asks first when `quotesEncrypted` is set, and then uploads the files of an encrypted draft. The button is disabled meanwhile. |
| `composer:presave` | Does nothing while `encryptGpg` is off; otherwise returns the `FormData` with the body encrypted to the user's own key, and sets `payload.enclosed` to the files in it. Returns `false`, once it has said why, when the draft cannot be encrypted. |
| `composer:presend` | Returns the `FormData` unchanged while `encryptGpg` is off; otherwise the `FormData` with the encrypted body, or `false` to cancel the send. It reports its own errors in an alert, a cancelled passphrase prompt aside, and returns `false`, rather than rejecting. |
| `reader:draft` | For a PGP/MIME draft, returns its decrypted text, HTML and files, with `encryptGpg: true`, and `quotesEncrypted: true` when the draft answers a message, or `false`, once it has said why, when it cannot be decrypted. |
| `reader:content` | Returns the decrypted MIME body or replaces the first inline block. Asks for no passphrase when `payload.quiet` is set. Sets `payload.isHtml = true` and `payload.blockRemoteContent = true`, hands over the images the HTML shows in `payload.inlineParts`, sets `payload.replyWith` so that a reply opens with the lock on and, for PGP/MIME, `payload.quote` to what it quotes, and adds the notice and any file downloads to `payload.banners`. On failure, keeps the original body and adds an error banner. A second handler adds the `gpg-key-notice` for a public key attached to the message; the first adds it for one among the decrypted files. |
