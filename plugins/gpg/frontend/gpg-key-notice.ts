import { LitElement, html, css, nothing, type PropertyValues } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { consume } from '@lit/context';
import type { Key } from 'openpgp';
import { i18nContext, I18nStore } from '../../../frontend/src/store/i18n-store';
import { isolatedEmail, isolatedSentence } from '../../../frontend/src/utils/bidi';
import { BACKGROUND_REQUEST, fetchWithTimeout } from '../../../frontend/src/utils/fetch-utils';
import '../../../frontend/src/components/alps-banner';
import '../../../frontend/src/components/alps-button';
import '../../../frontend/src/components/ui-confirm';
import { contactsService, type ContactPayload } from '../../carddav/frontend/contacts-service';
import { maxKeyFileSize, type KeyFile } from './gpg-attached-keys';
import { cardHasAddress, encryptionUser, keyInCards, shownFingerprint } from './gpg-crypto';

async function readFile(file: KeyFile): Promise<Uint8Array> {
    if ('content' in file) return file.content;
    // Nobody waits for this one: the message is on screen already.
    const response = await fetchWithTimeout(file.url, BACKGROUND_REQUEST);
    if (!response.ok) throw new Error(`Attached key not read: ${response.status}`);
    return new Uint8Array(await response.arrayBuffer());
}

/** The first public key in the files that mail to the address can be encrypted to. */
async function keyFor(address: string, files: KeyFile[]): Promise<Key | undefined> {
    const openpgp = await import('openpgp');
    for (const file of files) {
        let bytes: Uint8Array;
        try {
            bytes = await readFile(file);
        } catch (error) {
            console.error('Reading an attached key failed:', error);
            continue;
        }
        if (bytes.length > maxKeyFileSize) continue;
        let keys: Key[];
        try {
            const text = new TextDecoder().decode(bytes);
            keys = await (text.includes('-----BEGIN PGP ')
                ? openpgp.readKeys({ armoredKeys: text })
                : openpgp.readKeys({ binaryKeys: bytes }));
        } catch {
            // Another kind of file, such as an encrypted one.
            continue;
        }
        for (const key of keys) {
            try {
                if (!key.isPrivate() && await encryptionUser(key, address)) return key;
            } catch {
                // Expired, revoked, or not certified for the address.
            }
        }
    }
    return undefined;
}

/** What saving the key would write. */
interface Offer {
    key: Key;
    /** The cards that get the key; none when a contact is to be created. */
    cards: ContactPayload[];
    /** Those cards hold another key, or one that can no longer be used. */
    replaces: boolean;
}

/**
 * Offers to save the public key a message carries for the address it is from
 * to the sender's contact, where encrypting finds it.
 *
 * It shows nothing until the files are read, and nothing at all when none
 * holds a key for the address, or when encrypting finds that key already. A
 * From address can be forged, so nothing is saved without a click, and the
 * fingerprint is shown to be checked with the sender.
 */
@customElement('gpg-key-notice')
export class GpgKeyNotice extends LitElement {
    @consume({ context: i18nContext })
    i18nStore!: I18nStore;

    /** The address the message is from. */
    @property() address = '';
    /** The sender's name, for a contact that is to be created. */
    @property() name = '';
    @property({ attribute: false }) files: KeyFile[] = [];

    @state() private offer: Offer | null = null;
    @state() private outcome: 'saved' | 'failed' | null = null;
    @state() private busy = false;
    @state() private confirming = false;

    /** Counts the messages the notice has been handed. The reader keeps one
     * element for the messages it opens, and what a read or a save says
     * belongs to the message it was started for. */
    private visit = 0;

    static styles = css`
        :host {
            display: block;
        }
        alps-banner {
            margin: 12px 16px 0;
        }
        /* On a line of its own, to be read out and compared. */
        .fingerprint {
            display: block;
            margin-block-start: 4px;
            color: var(--text-primary, #111827);
        }
    `;

    protected willUpdate(changed: PropertyValues<this>) {
        if (!changed.has('files') && !changed.has('address')) return;
        this.visit++;
        this.offer = null;
        this.outcome = null;
        this.busy = false;
        this.confirming = false;
        void this.load();
    }

    private async load() {
        const visit = this.visit;
        try {
            const key = await keyFor(this.address, this.files);
            const offer = key && await this.offerOf(key);
            if (visit === this.visit) this.offer = offer ?? null;
        } catch (error) {
            // Without the contacts, whether there is anything to save is not known.
            console.error('Looking up the contact for an attached key failed:', error);
        }
    }

    /** What is left to save of the key; nothing once encrypting finds it. */
    private async offerOf(key: Key): Promise<Offer | null> {
        const { address } = this;
        const openpgp = await import('openpgp');
        const holds = async (cards: ContactPayload[]) =>
            (await keyInCards(openpgp, cards, address, 'encrypt'))?.key.getFingerprint() === key.getFingerprint();
        const { contacts } = await contactsService.fetchContacts(address);
        const cards = ((contacts ?? []) as ContactPayload[]).filter(card => !card.group && cardHasAddress(card, address));
        if (await holds(cards)) return null;
        // Encrypting stops when two cards disagree, so each one that holds
        // another key is to get this one.
        const others: ContactPayload[] = [];
        for (const card of cards) {
            if (card.public_key && !await holds([card])) others.push(card);
        }
        return { key, cards: others.length ? others : cards.slice(0, 1), replaces: others.length > 0 };
    }

    private async save() {
        const { offer, visit, address, name } = this;
        if (!offer || this.busy) return;
        this.confirming = false;
        this.busy = true;
        this.outcome = null;
        let left: Offer | null = offer;
        try {
            const public_key = offer.key.armor();
            if (!offer.cards.length) await contactsService.createContact({ name: name || address, email: address, public_key });
            for (const { avatar: _avatar, categories: _categories, ...card } of offer.cards) {
                // Only the key: the rest goes back as it was read, and the
                // server refuses the save if the card has changed since.
                await contactsService.updateContact(card.path!, {
                    ...card, public_key, changed_fields: ['public_key'], changed_from: { public_key: card.public_key ?? '' },
                });
            }
        } catch (error) {
            console.error('Saving an attached key failed:', error);
        }
        try {
            // Saved is what encrypting finds.
            left = await this.offerOf(offer.key);
        } catch (error) {
            console.error('Looking up a saved key failed:', error);
        }
        if (visit !== this.visit) return;
        this.busy = false;
        this.offer = left ?? offer;
        this.outcome = left ? 'failed' : 'saved';
    }

    private t(key: string): string {
        return this.i18nStore?.t(key) ?? key;
    }

    private sentence(key: string) {
        return isolatedSentence(this.i18nStore, key, { address: isolatedEmail(this.address) });
    }

    render() {
        const { offer } = this;
        if (!offer) return nothing;
        if (this.outcome === 'saved') {
            return html`<alps-banner boxed variant="success" icon="key" role="status"><span>${this.sentence('gpg.keySaved')}</span></alps-banner>`;
        }
        return html`
            <alps-banner boxed variant=${offer.replaces ? 'warning' : 'info'} icon="key">
                <span>${this.sentence(offer.replaces ? 'gpg.attachedKeyDiffers' : 'gpg.attachedKey')}
                    <span class="fingerprint">${shownFingerprint(offer.key.getFingerprint())}</span></span>
                <alps-button slot="action" ?busy=${this.busy}
                    @click=${() => { if (offer.replaces) this.confirming = true; else void this.save(); }}>
                    ${this.t(offer.replaces ? 'gpg.replaceKey' : 'gpg.saveKey')}</alps-button>
            </alps-banner>
            ${this.outcome === 'failed' ? html`
                <alps-banner boxed variant="error" icon="key" role="alert"><span>${this.t('gpg.keySaveFailed')}</span></alps-banner>` : nothing}
            ${this.confirming ? html`
                <ui-confirm dismissible isDanger .heading=${this.t('gpg.replaceKeyTitle')} .confirmText=${this.t('gpg.replaceKey')}
                    @cancel=${() => { this.confirming = false; }} @confirm=${() => this.save()}>
                    ${this.sentence('gpg.replaceKeyConfirm')}
                </ui-confirm>` : nothing}
        `;
    }
}
