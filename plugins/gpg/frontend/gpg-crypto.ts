import { html, type TemplateResult } from 'lit';
import type { Key, PrivateKey, UserID } from 'openpgp';
import { registry } from '../../../frontend/src/plugin-registry';
import { contactsService, type ContactPayload } from '../../carddav/frontend/contacts-service';
import { parseMimeEntity } from '../../../frontend/src/utils/email-parser';
import { attachmentPartUrl } from '../../../frontend/src/utils/attachment-url';
import { cidImagesOf, cidReferencesOf, escapeHtml } from '../../../frontend/src/utils/html-sanitizer';
import { shownFingerprint } from '../../../frontend/src/utils/bidi';
import { fetchWithTimeout } from '../../../frontend/src/utils/fetch-utils';
import { encodeMailboxPath } from '../../../frontend/src/utils/folders';
import { inlinePartsOf, newAttachmentId } from '../../../frontend/src/utils/attachment-utils';
import { attachmentSource, localFile, postedAttachments } from '../../../frontend/src/store/compose-store';
import type { ComposerInstance } from '../../../frontend/src/store/compose-store';
import { ownAddress, readUserSettings } from '../../../frontend/src/store/settings-store';
import { parseWrittenAddress } from '../../../frontend/src/utils/address-display';
import { sameAddress } from '../../../frontend/src/utils/identities';
import '../../../frontend/src/components/ui-prompt';
import { base64Lines, mimeEntity } from './gpg-mime';
import type { EnclosedPart } from './gpg-mime';
import { enclosedKeyFiles, storedKeyFiles, type KeyFile } from './gpg-attached-keys';

function promptForPassphrase(errorMsg?: string, i18nStore?: any): Promise<string | null> {
    return new Promise((resolve) => {
        const prompt = document.createElement('ui-prompt') as any;
        prompt.heading = i18nStore?.t('gpg.passphraseRequired') as string;
        prompt.confirmText = i18nStore?.t('gpg.unlock') as string;
        prompt.cancelText = i18nStore?.t('general.cancel') as string;
        
        let label = i18nStore?.t('gpg.passphrasePrompt') as string;
        if (errorMsg) label += ` ${errorMsg}`;
            
        prompt.fields = [{
            id: 'passphrase',
            label: label,
            type: 'password',
            placeholder: i18nStore?.t('gpg.passphrase') as string,
            autofocus: true
        }];

        const cleanup = () => {
            if (prompt.parentNode) prompt.parentNode.removeChild(prompt);
        };

        prompt.addEventListener('submit', (e: any) => {
            resolve(e.detail.passphrase);
            cleanup();
        });

        prompt.addEventListener('cancel', () => {
            resolve(null);
            cleanup();
        });

        document.body.appendChild(prompt);
    });
}

// The decrypted private key is held only in memory for the lifetime of the
// page (this is an SPA, so it survives navigation but not a full reload). It is
// deliberately NOT persisted to sessionStorage: any XSS in this origin — or a
// malicious extension — could otherwise read the unlocked key straight out of
// storage, nullifying the passphrase protection on the at-rest key.
let cachedPrivateKey: any = null;

// The public half of the stored key, which takes no passphrase to read.
let cachedPublicKey: any = null;

// Moves when the key is forgotten or the session ends. A read or unlock
// already underway must not restore the key that was just discarded.
let keyEpoch = 0;
let sessionEpoch = 0;

// clearCachedPrivateKey forgets the in-memory decrypted key (used by "purge"
// and lock actions). Also drops any legacy value persisted by older versions.
export function clearCachedPrivateKey(): void {
    keyEpoch++;
    cachedPrivateKey = null;
    cachedPublicKey = null;
    try {
        sessionStorage.removeItem('gpg_private_key');
    } catch (e) { /* ignore */ }
}

// Signing out does not reload the page, and the unlocked key outlived it: the
// next user to sign in on the same tab had their encrypted mail signed with
// the previous user's key and encrypted to it as well, and their reader
// decrypted with it. Their own key is asked for, and unlocked, afresh.
window.addEventListener('session-cleared', () => {
    sessionEpoch++;
    clearCachedPrivateKey();
});

function remember(key: any, epoch: number): any {
    if (epoch === keyEpoch) cachedPrivateKey = key;
    return key;
}

export class GPGFailure extends Error {
    readonly translationKey: string;
    /** What the translation is filled in with. */
    readonly params?: Record<string, string>;
    constructor(translationKey: string, options?: ErrorOptions & { params?: Record<string, string> }) {
        super(translationKey, options);
        this.translationKey = translationKey;
        this.params = options?.params;
    }
}

/** The user's private key as it is stored, locked with its passphrase. */
async function storedPrivateKey(openpgp: any): Promise<any> {
    const epoch = keyEpoch;
    let keyring: any;
    try {
        const res = await fetchWithTimeout('/gpg/keys');
        if (!res.ok) throw new Error(`Keyring read failed: ${res.status}`);
        keyring = await res.json();
        if (epoch !== keyEpoch) throw new Error('The keyring changed.');
        if (!keyring.encrypted_private_key) throw new GPGFailure('gpg.noPrivateKey');
        return await openpgp.readPrivateKey({ armoredKey: keyring.encrypted_private_key });
    } catch (error) {
        if (error instanceof GPGFailure) throw error;
        console.error('GPG keyring read failed:', error);
        throw new GPGFailure('gpg.keyringUnreadable');
    }
}

/**
 * The key to encrypt to for the user alone. It is the public half of the
 * private key, and not the public key stored beside it: what is encrypted to
 * it can be decrypted with the key that is there.
 */
export async function ownPublicKey(openpgp: any): Promise<any> {
    if (cachedPrivateKey) return cachedPrivateKey.toPublic();
    if (cachedPublicKey) return cachedPublicKey;
    const epoch = keyEpoch;
    const key = (await storedPrivateKey(openpgp)).toPublic();
    if (epoch === keyEpoch) cachedPublicKey = key;
    return key;
}

/** The user's private key, unlocked. With `ask` false the passphrase is not
 * asked for, and a key that is locked is a failure. */
export async function getPrivateKey(openpgp: any, i18nStore?: any, ask = true): Promise<any> {
    if (cachedPrivateKey) return cachedPrivateKey;
    if (!ask) throw new GPGFailure('gpg.keyLocked');
    const epoch = keyEpoch;
    const privateKey = await storedPrivateKey(openpgp);

    if (!privateKey.isDecrypted()) {
        let errorMsg: string | undefined;
        let pass = await promptForPassphrase(errorMsg, i18nStore);
        while (pass !== null) {
            try {
                const decryptedKey = await openpgp.decryptKey({
                    privateKey,
                    passphrase: pass
                });
                return remember(decryptedKey, epoch);
            } catch (e: any) {
                console.error('GPG key unlock failed:', e);
                errorMsg = i18nStore?.t('gpg.importIncorrectPassphrase');
                pass = await promptForPassphrase(errorMsg, i18nStore);
            }
        }
        throw new GPGFailure('gpg.passphraseCancelled');
    } else {
        // Key was already decrypted (unlikely if securely stored)
        return remember(privateKey, epoch);
    }
}

/** Whether `address` is one of a card's addresses, the first or another, compared bare and in any case. */
export function cardHasAddress(card: { email?: string; emails?: { value?: string }[] }, address: string): boolean {
    const bare = (value: string) => (parseWrittenAddress(value).email || value).trim().toLowerCase();
    const wanted = bare(address);
    return [card.email, ...(card.emails ?? []).map((e) => e.value)]
        .some((value) => !!value && bare(value) === wanted);
}

// OpenPGP.js compares a selected user ID case-sensitively. Keep the
// spelling on the key, then check the self-certification for that address.
// Check it explicitly even for keys with a direct-key self-signature.
async function certifiedUser(key: Key, address: string): Promise<UserID | undefined> {
    const email = key.users.find(user => user.userID?.email?.toLowerCase() === address.toLowerCase())?.userID?.email;
    if (!email) return;
    const user = { email };
    await key.getPrimaryUser(undefined, user);
    return user;
}

/** The user ID mail to the address is encrypted for with this key. Throws for
 * a key with no current, usable encryption key; checks the primary key too. */
export async function encryptionUser(key: Key, address: string): Promise<UserID | undefined> {
    const user = await certifiedUser(key, address);
    if (user) await key.getEncryptionKey(undefined, undefined, user);
    return user;
}

type KeyReader = Pick<typeof import('openpgp'), 'readKey'>;

async function contactKey(openpgp: KeyReader, address: string, use: 'encrypt' | 'verify') {
    // Decryption can still succeed without a key from the address book.
    const result = await contactsService.fetchContacts(address, use === 'verify' ? 5_000 : undefined);
    return keyInCards(openpgp, result.contacts ?? [], address, use);
}

/** The key the cards hold for the address, if one qualifies and no other does:
 * undefined when none qualifies, and null when they disagree. */
export async function keyInCards(openpgp: KeyReader, cards: ContactPayload[], address: string, use: 'encrypt' | 'verify') {
    let match: { key: Key; user: UserID } | undefined;
    for (const card of cards) {
        if (!card.public_key || !cardHasAddress(card, address)) continue;
        try {
            const key = await openpgp.readKey({ armoredKey: card.public_key });
            if (key.isPrivate()) continue;
            const user = await (use === 'encrypt' ? encryptionUser : certifiedUser)(key, address);
            if (!user) continue;
            if (use === 'verify') await key.verifyPrimaryKey(undefined, user);
            // Duplicate cards are fine if they agree on the key.
            if (match && match.key.getFingerprint() !== key.getFingerprint()) return null;
            match = { key, user };
        } catch {
            // A malformed or unusable key does not qualify this card.
        }
    }
    return match;
}

type Mailbox = { Name?: string; Mailbox: string; Host: string };

/** The one address a message is from, if it names one and only one. */
function senderAddress(from?: Mailbox[]): string | undefined {
    if (from?.length !== 1 || !from[0]?.Mailbox || !from[0]?.Host) return;
    const address = from[0].Mailbox + '@' + from[0].Host;
    return /^[^<>@\s]+@[^<>@\s]+$/.test(address) ? address : undefined;
}

/** Puts the notice that offers to save the sender's key over the message. It
 * stays empty unless one of the files holds a key that is not saved yet. */
function offerKey(payload: any, files: KeyFile[]): void {
    const from: Mailbox[] | undefined = payload.message?.Envelope?.From;
    const address = senderAddress(from);
    if (!files.length || !address || !registry.activePlugins?.has('carddav')) return;
    // The account's own address is never looked up. An identity's is, as any
    // other: its key may be another program's, and has to be in a contact.
    if (sameAddress(address, ownAddress(readUserSettings()))) return;
    payload.banners ??= [];
    payload.banners.push(html`<gpg-key-notice .address=${address} .name=${from![0].Name ?? ''} .files=${files}></gpg-key-notice>`);
}

/** Offers a key attached to a message that is not encrypted. */
export function handleAttachedKeys(payload: any): void {
    const message = payload?.message;
    if (message) offerKey(payload, storedKeyFiles(payload.mailbox || message.Mailbox, message.UID, message.BodyStructure));
}

/** The key a signature is checked with. `missing` when the contacts were read
 * and hold none for the sender, which the user can do something about. */
async function senderKey(openpgp: KeyReader, privateKey: PrivateKey, from?: Mailbox[]): Promise<{ key?: Key; missing?: boolean }> {
    const address = senderAddress(from);
    if (!address) return {};
    try {
        if (address.toLowerCase() === ownAddress(readUserSettings()).trim().toLowerCase()) {
            const key = privateKey.toPublic();
            const user = await certifiedUser(key, address);
            if (!user) return {};
            await key.verifyPrimaryKey(undefined, user);
            return { key };
        }
        if (registry.activePlugins?.has('carddav')) {
            const match = await contactKey(openpgp, address, 'verify');
            return { key: match?.key, missing: match === undefined };
        }
    } catch {
        // A missing address book or unusable key leaves the signature unverified.
    }
    return {};
}

export const bareId = (id: unknown): string => String(id ?? '').replace(/^<|>$/g, '');

const nameOf = (attachment: any): string => attachment.filename || attachment.name || '';

/**
 * Whether the message's text holds an attachment, under the Content-ID its
 * HTML names: an image it shows, listed as a file or not, or a part filed as
 * the body's that it links to. Any other is a file beside the text.
 */
function inText(attachment: any, named: Set<string>): boolean {
    return !!attachment.inline
        || (named.has(bareId(attachment.contentId)) && /^image\//i.test(attachment.type ?? ''));
}

/** How a key that is locked is asked for, if it may be. */
export interface Asking {
    ask?: boolean;
    i18nStore?: any;
}

/**
 * The message's files and the images of its text, read to be encrypted with
 * it. Most often they are parts of the saved draft by now, which the server
 * decodes; one not saved yet is still in this page, and so is one that is
 * inside an encrypted message, until the page is loaded again.
 */
async function readAttachments(composer: ComposerInstance, attachments: any[], html: string, asking: Asking): Promise<EnclosedPart[]> {
    // What the draft holds, once for all of them.
    let draft: Promise<any> | undefined;
    const readDraft = () => draft ??= fetchWithTimeout(
        `/mailboxes/${encodeMailboxPath(composer.draftMailbox!)}/messages/${composer.draftUid}?view=html`,
    ).then(response => {
        if (!response.ok) throw new Error(`The server answered ${response.status} for the draft.`);
        return response.json();
    });
    let inside: Promise<Entity> | undefined;
    return Promise.all(attachments.map(async attachment => {
        try {
            if (attachment.enclosed && !attachment[localFile]) {
                const entity = await (inside ??= openHolder(composer, asking));
                return enclosedIn(entity, attachment);
            }
            if (attachment.inline && !bareId(attachment.contentId)) throw new Error('Nothing says where the text shows this part.');
            const partPath = composer.draftUid && attachment.partPath
                ? partInDraft(await readDraft(), attachment, html)
                : attachment.partPath;
            return await readAttachment(composer, { ...attachment, partPath });
        } catch (error) {
            // The key's own failure, which is not about this file.
            if (error instanceof GPGFailure) throw error;
            console.error('Reading an attachment to encrypt failed:', error);
            if (attachment.inline && (attachment.inserted || /^image\//i.test(attachment.type ?? ''))) {
                throw new GPGFailure('gpg.imageUnreadable', { cause: error, params: { name: nameOf(attachment) || 'image' } });
            }
            throw new GPGFailure('gpg.fileUnreadable', { cause: error, params: { name: nameOf(attachment) || 'attachment' } });
        }
    }));
}

/**
 * Where a draft, as the server reads it, holds an attachment. Each save
 * numbers the parts afresh, so the number the composer has for one is checked
 * against the draft before what is there is sent: a part the HTML names is
 * found by its Content-ID, and a file has to have the name the composer lists.
 */
function partInDraft(draft: any, attachment: any, html: string): string {
    const id = bareId(attachment.contentId);
    let path = id && inlinePartsOf(draft.Message?.BodyStructure, html).find(part => part.contentId === id)?.partPath;
    if (!path && !attachment.inline) {
        const named: string[] = (draft.Attachments ?? [])
            .filter((file: any) => (file.Filename || 'attachment') === (nameOf(attachment) || 'attachment'))
            .map((file: any) => (file.Path ?? []).join('.'));
        path = named.find(at => at === attachment.partPath) ?? (named.length === 1 ? named[0] : undefined);
    }
    if (!path) throw new Error('The draft does not hold an attachment the message lists.');
    return path;
}

/** Opens the message that the composer's enclosed files are inside of: its
 * stored draft, or until there is one, the message it quotes. */
export async function openHolder(composer: ComposerInstance, asking: Asking): Promise<Entity> {
    const holder = composer.draftUid ? { mailbox: composer.draftMailbox!, uid: composer.draftUid } : composer.quoteSource;
    if (!holder) throw new Error('No message holds the enclosed files.');
    return openStored(holder.mailbox, holder.uid, asking);
}

/** What an encrypted draft holds of an attachment: by the Content-ID the draft
 * was saved with, or, in a draft from another program, by its name alone. */
export function enclosedIn(entity: Entity, attachment: any): EnclosedPart {
    const only = (parts: Entity['attachments']) => parts.length === 1 ? parts[0] : undefined;
    const part = only(entity.attachments.filter(part => bareId(part.contentId) === attachment.enclosed))
        ?? only(entity.attachments.filter(part => part.filename === nameOf(attachment)));
    if (!part) throw new GPGFailure('gpg.draftFileUnreadable', { params: { name: nameOf(attachment) || 'attachment' } });
    return {
        contentId: bareId(attachment.contentId),
        type: part.mimeType,
        filename: nameOf(attachment) || (attachment.inline ? 'image' : 'attachment'),
        content: contentOf(part),
    };
}

export type Entity = Awaited<ReturnType<typeof parseMimeEntity>>;

export function contentOf(part: { content: ArrayBuffer | Uint8Array | string }): Uint8Array<ArrayBuffer> {
    return typeof part.content === 'string' ? new TextEncoder().encode(part.content) : new Uint8Array(part.content);
}

/** A part of a decrypted message as the composer lists it, with what is in it
 * kept in the page. It is an image of the text when `shown` names it. */
export function enclosedAttachment(part: Entity['attachments'][number], shown: Set<string>, i18nStore?: any) {
    const contentId = bareId(part.contentId);
    const inline = shown.has(contentId) && /^image\//i.test(part.mimeType);
    const filename = part.filename || i18nStore?.t('messageReader.unknownAttachment') || 'attachment';
    const file = new File([contentOf(part)], filename, { type: part.mimeType });
    return {
        filename, size: file.size, type: part.mimeType,
        ...(inline && { inline, contentId }),
        enclosed: contentId || `${newAttachmentId()}@alps`,
        [localFile]: file,
    };
}

async function readAttachment(composer: ComposerInstance, attachment: any): Promise<EnclosedPart> {
    const source = attachmentSource(composer, attachment);
    if (!source) throw new Error('Neither this page nor a draft holds an attachment.');
    const about = { contentId: bareId(attachment.contentId), filename: nameOf(attachment) || (attachment.inline ? 'image' : 'attachment') };
    if (typeof source !== 'string') {
        return { ...about, type: source.type || attachment.type || '', content: new Uint8Array(await source.arrayBuffer()) };
    }
    const [, type, data] = /^data:([^;,]+);base64,(.*)$/.exec(source) ?? [];
    if (data) return { ...about, type, content: Uint8Array.from(atob(data), c => c.charCodeAt(0)) };
    const response = await fetchWithTimeout(source);
    if (!response.ok) throw new Error(`The server answered ${response.status} for an attachment.`);
    return {
        ...about,
        type: response.headers.get('Content-Type') || attachment.type || '',
        content: new Uint8Array(await response.arrayBuffer()),
    };
}

/** An attachment of the composer's, what is in it, and whether the message's
 * text holds it or it is a file beside the text. */
interface ReadAttachment {
    attachment: any;
    part: EnclosedPart;
    inText: boolean;
}

/**
 * The files and the images of a message that is to be encrypted. They travel
 * as separate form fields, and would be sent and stored readable: they are
 * read here to be encrypted with the text, and sealForm removes the fields.
 *
 * A reply also carries what the message it answers files as part of its
 * body and never shows, a PDF among them. The composer does not list it,
 * so it is left out: nobody has seen that it would be sent.
 */
export async function readEnclosed(instance: ComposerInstance, html: string, asking: Asking): Promise<ReadAttachment[]> {
    const named = cidReferencesOf(html);
    const attachments = postedAttachments(instance).filter(a => !a.inline || !bareId(a.contentId) || named.has(bareId(a.contentId)));
    const parts = await readAttachments(instance, attachments, html, asking);
    return attachments.map((attachment, i) => ({ attachment, part: parts[i], inText: inText(attachment, named) }));
}

/** Puts the encrypted message in the place of all that could be read. The
 * server writes the PGP/MIME envelope around it, and refuses to send or store
 * it with anything readable beside it. */
export function sealForm(formData: FormData, encrypted: string): FormData {
    formData.set('text', encrypted);
    formData.set('html', '');
    for (const name of new Set<string>(formData.keys())) {
        if (attachmentFields.test(name)) formData.delete(name);
    }
    formData.set('pgp_mime', '1');
    return formData;
}

export async function handlePresend(payload: any) {
    const { instance, formData, composer } = payload;
    if (!instance.encryptGpg) return formData; // Do nothing if not encrypting

    try {
        const openpgp = await import('openpgp');
        const to = instance.to || [];
        const cc = instance.cc || [];
        const bcc = instance.bcc || [];
        const recipients = [...to, ...cc, ...bcc];

        // Fetch all contacts to find public keys
        const publicKeys: Key[] = [];
        const encryptionUserIDs: UserID[] = [];
        const missingKeys: string[] = [];

        // Get user's own emails from settings to skip CardDAV lookup for them.
        //
        // Through `readUserSettings`, because `loginUsername` and `identities`
        // live in the per-user record and never in `alps_settings` — so this
        // list was ALWAYS empty and the guard below never fired. That is not
        // just a wasted lookup: a user who CCs or BCCs themselves and has no
        // CardDAV contact carrying their own public key landed in `missingKeys`
        // and the send was aborted outright, with an alert naming their own
        // address as unencryptable. Their key is pushed unconditionally a few
        // lines below ("encrypt to ourselves so we can read it in Sent"), so
        // skipping the lookup is exactly right.
        //
        // Reachable more often now that the `bccMyself` setting works: appending
        // the user's own address is precisely what it does.
        //
        // The `parsed.identities` half of this read is gone rather than
        // corrected: nothing in this repository defines, writes or serves an
        // `identities` field — not `SettingsState`, not the backend, not the
        // settings UI. It was a read for a feature that does not exist, and
        // pointing it at the right key would not have made it produce anything.
        // Linked accounts are NOT that feature: they are separate logins to
        // switch between, not alternate sending identities for one session.
        // A bare login is not the full address resolved by the server. Match
        // its address with the same case normalization as other self checks.
        const ownEmail = ownAddress(readUserSettings(composer?.composeStore?.account)).trim().toLowerCase();

        for (const email of recipients) {
            // The address of a pill like `Name <email@host.com>` is in its LAST
            // pair of angle brackets: a quoted name may hold brackets of its
            // own, and `"Ada <Countess>" <ada@example.com>` was looked up as
            // "Countess", which has no key, so the send was refused.
            const cleanEmail = parseWrittenAddress(email).email || email.trim();
            
            if (ownEmail && ownEmail === cleanEmail.toLowerCase()) {
                // We encrypt to ourselves anyway below, so we can skip CardDAV lookup
                continue;
            }

            const match = await contactKey(openpgp, cleanEmail, 'encrypt');
            if (match) {
                publicKeys.push(match.key);
                encryptionUserIDs.push(match.user);
            } else {
                missingKeys.push(email);
            }
        }

        if (missingKeys.length > 0) {
            const msgTemplate = composer.i18nStore?.t('gpg.missingPublicKeys') as string;
            // `join('\\n')` joined with a literal backslash-n, so several missing
            // recipients rendered as one run-on line.
            const keyList = missingKeys.join('\n');
            alert(msgTemplate ? msgTemplate.replace('{keys}', keyList) : `Cannot encrypt: Missing public keys for:\n${keyList}`);
            return false; // Abort send
        }

        const bodyHtml = formData.get('html') as string || '';
        const enclosed = await readEnclosed(instance, bodyHtml, { i18nStore: composer.i18nStore });
        const images = enclosed.filter(({ inText }) => inText).map(({ part }) => part);
        const files = enclosed.filter(({ inText }) => !inText).map(({ part }) => part);

        // We also want to encrypt to ourselves so we can read it in Sent folder
        const privateKey = await getPrivateKey(openpgp, composer.i18nStore);
        const myPubKey = privateKey.toPublic();
        publicKeys.push(myPubKey);
        encryptionUserIDs.push({});

        // The text, the HTML of a message written in rich text with the images
        // it shows, and the attached files, as one MIME entity: the
        // recipient's client reads from it which is which.
        const entity = mimeEntity(formData.get('text') as string || '', bodyHtml, images, files);
        const message = await openpgp.createMessage({ binary: entity });

        // Use our private key to sign the message
        const encrypted = await openpgp.encrypt({
            message,
            encryptionKeys: publicKeys,
            encryptionUserIDs,
            signingKeys: privateKey,
            format: 'armored'
        });

        return sealForm(formData, encrypted as string);

    } catch (e: any) {
        if (e instanceof GPGFailure && e.translationKey === 'gpg.passphraseCancelled') return false;
        console.error('GPG encryption failed:', e);
        alert(composer?.i18nStore?.t(e instanceof GPGFailure ? e.translationKey : 'gpg.encryptionFailed', e instanceof GPGFailure ? e.params : undefined));
        return false; // Prevent sending
    }
}

// The fields that name a message's files and images to the server (see
// appendAttachmentFields). An encrypted message has them inside it.
const attachmentFields = /^(?:signature_images|attachment-uuids|prev_attachments|inline_attachments|inline_upload_.*)$/;

const armorStart = '-----BEGIN PGP MESSAGE-----';
const armorEnd = '-----END PGP MESSAGE-----';

// ALPS used to encrypt the HTML source of a rich-text message, and those
// messages are still in Sent and in recipients' mail. Such a text is an HTML
// body from end to end: it opens with a block tag or a line break, attributes
// and all, and closes with a tag. A text that only mentions a tag is text.
const htmlBodyStart = /^\s*<(?:!doctype\s+html|(?:html|head|body|div|p|h[1-6]|ul|ol|blockquote|pre|table|hr|br)(?=[\s/>]))[^>]*>/i;

function isHtmlBody(text: string): boolean {
    return htmlBodyStart.test(text) && text.trimEnd().endsWith('>');
}

function inlineBlock(content: string, isHtml: boolean) {
    const start = content.indexOf(armorStart);
    if (start < 0) return;
    const armorEndsAt = content.indexOf(armorEnd, start);
    if (armorEndsAt < 0) return;
    const end = armorEndsAt + armorEnd.length;
    if (isHtml && !standsAsText(content, start, end)) return;
    return { start, end };
}

// What these elements hold is not a part of the message's running text: a
// link's, a control's, a drawing's, or what is not shown as text at all.
const notRunningText = 'a, button, select, option, datalist, textarea, title, style, script, template, noscript, iframe, object, noembed, noframes, xmp, svg, math';

/**
 * Whether what is between `start` and `end` in the HTML is text of the
 * message, and not a part of a tag, such as an attribute's value, or of a
 * comment. The HTML parser decides, with a mark of its own in that place.
 */
function standsAsText(html: string, start: number, end: number): boolean {
    let mark = 'alps-block';
    while (html.includes(mark)) mark = `alps-${Math.random().toString(36).slice(2)}`;
    const doc = new DOMParser().parseFromString(html.slice(0, start) + mark + html.slice(end), 'text/html');
    const texts = doc.createTreeWalker(doc, NodeFilter.SHOW_TEXT);
    while (texts.nextNode()) {
        if (texts.currentNode.nodeValue!.includes(mark)) return !texts.currentNode.parentElement?.closest(notRunningText);
    }
    return false;
}

/** Plain text as HTML that shows it as written, its line breaks kept. */
function textAsHtml(text: string): string {
    return escapeHtml(text).replace(/\r?\n/g, '<br/>');
}

function paramOf(params: Record<string, unknown> | undefined, name: string): string | undefined {
    if (!params || typeof params !== 'object') return undefined;
    const target = name.toLowerCase();
    for (const [key, value] of Object.entries(params)) {
        if (key.toLowerCase() === target && typeof value === 'string') return value;
    }
    return undefined;
}

// RFC 3156 puts the version in part 1 and the encrypted MIME entity in
// part 2. A filename alone does not identify a PGP/MIME message.
export function isPgpMime(structure: any): boolean {
    const parts = structure?.Children;
    const protocol = paramOf(structure?.Extended?.Params, 'protocol');
    return structure?.Subtype?.toLowerCase() === 'encrypted'
        && (!protocol || protocol.toLowerCase() === 'application/pgp-encrypted')
        && Array.isArray(parts) && parts.length === 2
        && parts[0]?.Type?.toLowerCase() === 'application' && parts[0]?.Subtype?.toLowerCase() === 'pgp-encrypted'
        && parts[1]?.Type?.toLowerCase() === 'application' && parts[1]?.Subtype?.toLowerCase() === 'octet-stream';
}

async function readCiphertext(mailbox: string, uid: string): Promise<Ciphertext> {
    const url = attachmentPartUrl(mailbox, uid, { Path: [2] });
    if (!url) throw new GPGFailure('gpg.messageUnreadable');
    const response = await fetchWithTimeout(url);
    if (!response.ok) throw new GPGFailure('gpg.messageUnreadable');
    const bytes = new Uint8Array(await response.arrayBuffer());
    const decoder = new TextDecoder();
    if (decoder.decode(bytes.subarray(0, 128)).trimStart().startsWith(armorStart)) {
        return { armoredMessage: decoder.decode(bytes).trim() };
    }
    return { binaryMessage: bytes };
}

type Ciphertext = { armoredMessage: string } | { binaryMessage: Uint8Array };

async function readEncrypted(openpgp: any, input: Ciphertext | Promise<Ciphertext>): Promise<any> {
    try {
        return await openpgp.readMessage(await input);
    } catch {
        throw new GPGFailure('gpg.messageUnreadable');
    }
}

/** Refuses a message that names the keys it is encrypted to, none of them the user's. */
function requireOwnKey(message: any, privateKey: any): void {
    const recipients: string[] = message.getEncryptionKeyIDs?.().map((id: any) => id.toHex()) ?? [];
    const ownKeys: string[] = privateKey.getKeyIDs?.().map((id: any) => id.toHex()) ?? [];
    if (recipients.length && ownKeys.length && !recipients.some(id => /^0+$/.test(id) || ownKeys.includes(id))) {
        throw new GPGFailure('gpg.noMatchingKey');
    }
}

/**
 * What is inside a PGP/MIME message on the server, for the composer. Whoever
 * wrote it, it is opened as the user's own draft, so no signature is checked.
 * The key comes first: a locked one that may not be asked for costs nothing.
 */
export async function openStored(mailbox: string, uid: string, { ask = true, i18nStore }: Asking): Promise<Entity> {
    const session = sessionEpoch;
    const openpgp = await import('openpgp');
    const privateKey = await getPrivateKey(openpgp, i18nStore, ask);
    const message = await readEncrypted(openpgp, readCiphertext(mailbox, uid));
    requireOwnKey(message, privateKey);
    let data: Uint8Array;
    try {
        ({ data } = await openpgp.decrypt({ message, decryptionKeys: privateKey, format: 'binary' }) as { data: Uint8Array });
    } catch (error) {
        throw new GPGFailure('gpg.decryptionFailed', { cause: error });
    }
    const entity = await parseMimeEntity(data);
    // Signed out meanwhile: nothing of it is the next user's to see.
    if (session !== sessionEpoch) throw new GPGFailure('gpg.passphraseCancelled');
    return entity;
}

function downloadPart(name: string, content: ArrayBuffer | Uint8Array | string) {
    const data = content instanceof Uint8Array ? new Uint8Array(content) : content;
    const url = URL.createObjectURL(new Blob([data], { type: 'application/octet-stream' }));
    const link = document.createElement('a');
    link.download = name;
    link.href = url;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// The formats browsers draw. An image in any other is left to be downloaded.
const drawnImage = /^image\/(?:png|jpe?g|gif|webp|avif|bmp|svg\+xml)$/i;

async function mimeBody(bytes: Uint8Array, payload: any) {
    const entity = await parseMimeEntity(bytes);
    const showsHtml = !!entity.html && (payload.preferredView !== 'text' || !entity.text);
    // The images the HTML shows, for the reader to put in their place. The
    // rest is offered as files, and all of it beside the plain text.
    const shown = showsHtml ? cidImagesOf(entity.html!) : new Set<string>();
    const inlineParts = new Map<string, string>();
    const files = entity.attachments.filter(part => {
        const id = bareId(part.contentId);
        if (!shown.has(id) || !drawnImage.test(part.mimeType)) return true;
        inlineParts.set(id, `data:${part.mimeType.toLowerCase()};base64,${base64Lines(contentOf(part)).join('')}`);
        return false;
    });
    const downloads = files.map(part => {
        const name = part.filename || payload.i18nStore?.t('messageReader.unknownAttachment');
        return html`<alps-button icon="downloadSimple" title=${payload.i18nStore?.t('attachment.download')}
            @click=${() => downloadPart(name, part.content)}><bdi>${name}</bdi></alps-button>`;
    });
    const text = entity.text ?? '';
    const body = showsHtml ? entity.html! : textAsHtml(text);
    // A reply quotes what the reader shows, with the images in it.
    const named = showsHtml ? cidReferencesOf(entity.html!) : new Set<string>();
    const quote = showsHtml ? {
        html: entity.html!,
        attachments: entity.attachments.filter(part => named.has(bareId(part.contentId)))
            .map(part => enclosedAttachment(part, named, payload.i18nStore)).filter(({ inline }) => inline),
    } : { text: text.replace(/\r\n/g, '\n').trimEnd() };
    return { body, downloads, inlineParts, quote, keyFiles: enclosedKeyFiles(entity.attachments) };
}

export async function handleReaderContent(payload: any) {
    const content = payload.content;
    if (typeof content !== 'string') return content;
    const inline = inlineBlock(content, !!payload.isHtml);
    if (!inline && !isPgpMime(payload.message?.BodyStructure)) return content;

    const epoch = keyEpoch;
    const session = sessionEpoch;
    payload.banners ??= [];
    try {
        // A read of the reader's own, such as that of a draft just saved from
        // its composer, asks for nothing.
        if (payload.quiet && !cachedPrivateKey) throw new GPGFailure('gpg.keyLocked');
        const openpgp = await import('openpgp');
        if (epoch !== keyEpoch) return content;
        const message = await readEncrypted(openpgp, inline
            ? { armoredMessage: content.slice(inline.start, inline.end) }
            : readCiphertext(payload.mailbox, payload.message.UID));
        if (epoch !== keyEpoch) return content;
        const privateKey = await getPrivateKey(openpgp, payload.i18nStore, !payload.quiet);
        if (session !== sessionEpoch) return content;
        requireOwnKey(message, privateKey);

        const { key, missing } = await senderKey(openpgp, privateKey, payload.message?.Envelope?.From);
        if (session !== sessionEpoch) return content;
        const { data, signatures = [] } = await openpgp.decrypt({
            message, decryptionKeys: privateKey, verificationKeys: key ? [key] : [],
            format: inline ? 'utf8' : 'binary',
        });
        // A signature packet alone says nothing about whether it checked
        // out. Consume every verification result, including rejections.
        const results = await Promise.allSettled(signatures.map(signature => signature.verified));
        if (session !== sessionEpoch) return content;
        const verified = key && results.length > 0 && results.every(r => r.status === 'fulfilled' && r.value === true);
        const status = !results.length ? 'gpg.unsigned'
            : verified ? 'gpg.signatureVerified'
            : missing ? 'gpg.signatureNoKey' : 'gpg.signatureUnverified';
        let body: string;
        let downloads: TemplateResult[] = [];
        let keyFiles: KeyFile[] = [];
        if (inline) {
            const text = String(data);
            const before = content.slice(0, inline.start);
            const after = content.slice(inline.end);
            body = (payload.isHtml ? before : textAsHtml(before))
                + (isHtmlBody(text) ? text : textAsHtml(text))
                + (payload.isHtml ? after : textAsHtml(after.trimEnd()));
        } else {
            const read = await mimeBody(data, payload);
            if (session !== sessionEpoch) return content;
            ({ body, downloads, keyFiles } = read);
            payload.inlineParts = read.inlineParts;
            // Only of a message that is encrypted as a whole.
            payload.quote = read.quote;
        }
        payload.banners.push(html`
          <alps-banner boxed variant=${status === 'gpg.signatureUnverified' ? 'warning' : 'info'} icon="lock">
            <span>${payload.i18nStore?.t('gpg.decryptedSuccess')}
              ${payload.i18nStore?.t(status)}
              ${verified ? shownFingerprint(key.getFingerprint()) : ''}
            </span>
          </alps-banner>
          ${downloads.length ? html`<div class="gpg-downloads">${downloads}</div>` : ''}
        `);
        offerKey(payload, keyFiles);
        payload.isHtml = true;
        payload.blockRemoteContent = true;
        // The answer to an encrypted message is encrypted too, unless the
        // user turns the lock off.
        payload.replyWith = { encryptGpg: true, ...(payload.quote && { quotesEncrypted: true }) };
        return body;
    } catch (e) {
        if (!(e instanceof GPGFailure && e.translationKey === 'gpg.keyLocked')) console.error('Decryption failed:', e);
        payload.banners.push(html`
          <alps-banner variant="error" icon="lock">
            <span>${payload.i18nStore?.t(e instanceof GPGFailure ? e.translationKey : 'gpg.decryptionFailed')}</span>
          </alps-banner>
        `);
        return content;
    }
}
