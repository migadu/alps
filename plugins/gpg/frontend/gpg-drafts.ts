/**
 * Drafts under the composer's lock.
 *
 * A draft of a message that is to be encrypted is stored encrypted as well,
 * to the user's own key: its text, its images and its files, as one PGP/MIME
 * message. That takes only the public half of the key, so saving asks for no
 * passphrase. Opening the draft again does.
 */
import type { ComposerInstance, ComposeStore, EnclosedFile } from '../../../frontend/src/store/compose-store';
import { localFile } from '../../../frontend/src/store/compose-store';
import '../../../frontend/src/components/ui-confirm';
import type { UIConfirm } from '../../../frontend/src/components/ui-confirm';
import { deleteAttachment, newAttachmentId, uploadFile } from '../../../frontend/src/utils/attachment-utils';
import { cidReferencesOf } from '../../../frontend/src/utils/html-sanitizer';
import {
    enclosedAttachment, enclosedIn, getPrivateKey, GPGFailure, isPgpMime, openHolder, openStored, ownPublicKey, readEnclosed, sealForm,
} from './gpg-crypto';
import type { Asking, Entity } from './gpg-crypto';
import { mimeEntity } from './gpg-mime';
import type { EnclosedPart } from './gpg-mime';

/** The reason each composer's draft was last said not to be saved for. The
 * autosave tries again every few seconds, and says it once. */
const said = new Map<string, string>();

function toast(detail: { message: string; duration: number; actionLabel?: string; actionFn?: () => void }): void {
    window.dispatchEvent(new CustomEvent('show-toast', { detail: { type: 'error', ...detail } }));
}

/** Says why a draft is not saved. The window keeps what the draft would hold. */
function sayNotSaved(id: string, error: unknown, { ask, i18nStore }: Asking): void {
    const reason = error instanceof GPGFailure ? error : new GPGFailure('gpg.encryptionFailed');
    if (reason.translationKey === 'gpg.passphraseCancelled') return;
    // The sign-out flush, which says itself that a draft was not saved.
    if (!i18nStore) return;
    if (!ask && said.get(id) === reason.translationKey) return;
    said.set(id, reason.translationKey);
    if (reason.translationKey === 'gpg.keyLocked') {
        toast({
            message: i18nStore.t('gpg.draftKeyLocked'),
            duration: 0,
            actionLabel: i18nStore.t('gpg.unlock'),
            // The next autosave stores the draft. It says this again if the key
            // is still locked, but not while the passphrase is being typed.
            actionFn: () => {
                void import('openpgp').then(openpgp => getPrivateKey(openpgp, i18nStore)).catch(error => {
                    said.delete(id);
                    if (!(error instanceof GPGFailure)) console.error('Unlocking the GPG key failed:', error);
                });
            },
        });
        return;
    }
    const file = ['gpg.fileUnreadable', 'gpg.imageUnreadable'].includes(reason.translationKey);
    toast({
        message: `${i18nStore.t('gpg.draftNotSaved')} ${i18nStore.t(file ? 'gpg.draftFileUnreadable' : reason.translationKey, reason.params)}`,
        duration: ask ? 8000 : 0,
    });
}

/**
 * composer:presave. The draft as it is stored while the lock is on, or a
 * refusal: it is never stored readable because it could not be encrypted.
 */
export async function handlePresave(payload: any): Promise<FormData | false | undefined> {
    const { formData, ask, i18nStore } = payload;
    const instance: ComposerInstance = payload.instance;
    if (!instance.encryptGpg) return;
    try {
        const openpgp = await import('openpgp');
        const key = await ownPublicKey(openpgp);
        const html = formData.get('html') as string || '';
        const enclosed = new Map<any, EnclosedFile>();
        const images: EnclosedPart[] = [];
        const files: EnclosedPart[] = [];
        for (const { attachment, part, inText } of await readEnclosed(instance, html, { ask, i18nStore })) {
            // A Content-ID for a file too, which a sent message does not give
            // it: the next page to open the draft finds it by that.
            const id = inText ? part.contentId : attachment.enclosed || `${newAttachmentId()}@alps`;
            (inText ? images : files).push({ ...part, contentId: id });
            // A signature's image is kept with its entry, until a draft holds it as a part.
            if (attachment.signatureImage) continue;
            enclosed.set(attachment, { id, file: attachment[localFile] ?? fileOf(part) });
        }
        const encrypted = await openpgp.encrypt({
            message: await openpgp.createMessage({ binary: mimeEntity(formData.get('text') as string || '', html, images, files) }),
            encryptionKeys: [key],
            format: 'armored',
        });
        payload.enclosed = enclosed;
        said.delete(instance.id);
        return sealForm(formData, encrypted as string);
    } catch (error) {
        if (!(error instanceof GPGFailure)) console.error('Encrypting a draft failed:', error);
        sayNotSaved(instance.id, error, { ask, i18nStore });
        return false;
    }
}

function fileOf({ content, filename, type }: EnclosedPart): File {
    return new File([new Uint8Array(content)], filename, { type });
}

/**
 * reader:draft. What an encrypted draft holds, for the composer to open with
 * the lock on, or a refusal when it cannot be decrypted.
 */
export async function handleDraft({ message, mailbox, i18nStore }: any): Promise<Record<string, unknown> | false | undefined> {
    if (!isPgpMime(message?.BodyStructure)) return;
    try {
        const entity = await openStored(mailbox, String(message.UID), { i18nStore });
        const { text = '', html = '' } = entity;
        const shown = cidReferencesOf(html);
        return {
            text,
            ...(html && { html }),
            encryptGpg: true,
            // The draft does not say what its quote was made from.
            ...(message.Envelope?.InReplyTo?.length && { quotesEncrypted: true }),
            attachments: entity.attachments.map(part => enclosedAttachment(part, shown, i18nStore)),
        };
    } catch (error) {
        if (!(error instanceof GPGFailure)) console.error('Opening an encrypted draft failed:', error);
        const key = error instanceof GPGFailure ? error.translationKey : 'gpg.decryptionFailed';
        if (key !== 'gpg.passphraseCancelled') toast({ message: i18nStore?.t(key), duration: 8000 });
        return false;
    }
}

/** The composers whose lock is being turned off, while their files go back to the server. */
const unlocking = new Set<string>();

export const isUnlocking = (id: string): boolean => unlocking.has(id);

/** Asks whether the lock is to go off in a message that may quote an encrypted one. */
function confirmUnlock(i18nStore: any): Promise<boolean> {
    return new Promise(resolve => {
        const dialog = document.createElement('ui-confirm') as UIConfirm;
        dialog.heading = i18nStore?.t('gpg.replyUnlockTitle');
        dialog.message = i18nStore?.t('gpg.replyUnlockConfirm');
        dialog.confirmText = i18nStore?.t('gpg.replyUnlock');
        dialog.cancelText = i18nStore?.t('general.cancel');
        dialog.isDanger = true;
        dialog.dismissible = true;
        const answer = (agreed: boolean) => () => {
            window.removeEventListener('session-cleared', onCleared);
            dialog.remove();
            resolve(agreed);
        };
        const onCleared = answer(false);
        window.addEventListener('session-cleared', onCleared, { once: true });
        dialog.addEventListener('confirm', answer(true), { once: true });
        dialog.addEventListener('cancel', answer(false), { once: true });
        document.body.appendChild(dialog);
    });
}

/**
 * Turns a composer's lock on or off. Off is asked about first where the
 * message may quote an encrypted one, which others could then read.
 *
 * Off takes longer once the draft is stored: its files are inside it, and in
 * this page, where the server cannot take them from. They are uploaded, and
 * the lock goes off once they all are, in one step with them. Until then, or
 * if one fails, the message and its draft stay encrypted.
 */
export async function toggleLock(composer: { composeStore: ComposeStore; i18nStore: any; requestUpdate: () => void }, id: string): Promise<void> {
    const { composeStore: store, i18nStore } = composer;
    if (unlocking.has(id)) return;
    const saving = (c: ComposerInstance) => !!c.isSaving && (c.attachments ?? []).some(a => a.uuid || a.partPath || a.enclosed);
    const enclosed = (c: ComposerInstance) => (c.attachments ?? []).filter(a => a.enclosed);

    let start = store.getComposer(id);
    if (start?.encryptGpg && start.quotesEncrypted) {
        unlocking.add(id);
        composer.requestUpdate();
        const agreed = await confirmUnlock(i18nStore);
        unlocking.delete(id);
        composer.requestUpdate();
        // Closed or sent meanwhile, it stays as it is.
        start = store.getComposer(id);
        if (!agreed || !start?.encryptGpg || start.isSending) return;
    }
    if (!start) return;
    if (!start.encryptGpg || (!saving(start) && !enclosed(start).length)) {
        store.updateComposer(id, { encryptGpg: !start.encryptGpg });
        return;
    }

    /** The files uploaded so far, by the Content-ID they have in the draft. */
    const uploads = new Map<string, { uuid: string; file: File }>();
    unlocking.add(id);
    composer.requestUpdate();
    try {
        for (;;) {
            const current = store.getComposer(id);
            // Closed meanwhile, or sent, which goes as the lock still shows it.
            if (!current || current.isSending) return;
            if (saving(current)) {
                // A save on the wire decides where the files are.
                await new Promise(resolve => store.addEventListener('change', resolve, { once: true }));
                continue;
            }
            const left = enclosed(current).filter(a => !uploads.has(a.enclosed));
            if (!left.length) {
                store.updateComposer(id, {
                    encryptGpg: false,
                    attachments: (current.attachments ?? []).map(attachment => {
                        const upload = uploads.get(attachment.enclosed);
                        if (!upload) return attachment;
                        uploads.delete(attachment.enclosed);
                        const { enclosed: _enclosed, ...rest } = attachment;
                        return { ...rest, uuid: upload.uuid, [localFile]: upload.file };
                    }),
                });
                return;
            }
            let inside: Entity | undefined;
            for (const attachment of left) {
                const file: File = attachment[localFile] ?? fileOf(enclosedIn(
                    inside ??= await openHolder(current, { i18nStore }), attachment));
                uploads.set(attachment.enclosed, { uuid: await uploadFile(file, id), file });
            }
        }
    } catch (error) {
        if (error instanceof GPGFailure) {
            if (error.translationKey !== 'gpg.passphraseCancelled') {
                toast({ message: i18nStore?.t(error.translationKey, error.params), duration: 8000 });
            }
        } else {
            console.error('Uploading the files of an encrypted draft failed:', error);
            toast({ message: i18nStore?.t('floatingComposer.uploadFailed', { error: (error as Error)?.message }), duration: 6000 });
        }
    } finally {
        unlocking.delete(id);
        for (const { uuid } of uploads.values()) void deleteAttachment(uuid);
        composer.requestUpdate();
    }
}
