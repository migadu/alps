/**
 * A public key, a contact's or the user's own, is shown as its fingerprint,
 * with the key itself to be copied.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, mount, shadowAll, text, waitFor } from './helpers/dom';

const FINGERPRINT = 'bf6c31033cecc29de1a41a78556dbf524740e388';
const readKey = vi.fn();
vi.mock('openpgp', () => ({ readKey }));

await import('../../plugins/carddav/frontend/contact-view');
await import('../../plugins/gpg/frontend/gpg-settings');

type El = HTMLElement & Record<string, any>;

const i18nStore = Object.assign(new EventTarget(), { t: (key: string) => key });
const block = (name: string) => `-----BEGIN PGP PUBLIC KEY BLOCK-----\n\n${name}\n-----END PGP PUBLIC KEY BLOCK-----\n`;
const writeText = vi.fn();

beforeEach(() => {
  readKey.mockImplementation(async ({ armoredKey }: { armoredKey: string }) => {
    if (!armoredKey.startsWith('-----BEGIN PGP')) throw new Error('Misformed armored text');
    return { getFingerprint: () => armoredKey.includes('OTHER') ? '0'.repeat(40) : FINGERPRINT };
  });
  writeText.mockResolvedValue(undefined);
  vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { clipboard: { writeText } }));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

const keyOf = async (value: string) => mount<El>('alps-public-key', { i18nStore, value });

/** The message and type of the toast the action ends in. */
const toastAfter = (act: () => void) => new Promise<{ message: string; type?: string }>(resolve => {
  window.addEventListener('show-toast', e => resolve((e as CustomEvent).detail), { once: true });
  act();
});

describe('a public key', () => {
  it("is its fingerprint on a contact's card, not the block", async () => {
    const view = await mount<El>('alps-contact-view', { i18nStore, contact: { name: 'Ada', public_key: block('KEY') } });
    const [key] = shadowAll<El>(view, 'alps-public-key');
    await waitFor(() => text(key).includes(FINGERPRINT), 'the fingerprint');
    expect(text(view) + text(key)).not.toContain('BEGIN PGP');
  });

  it('is its fingerprint in the GPG settings, not the block', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ public_key: block('KEY'), encrypted_private_key: 'PRIVATE' }))));
    const tab = await mount<El>('alps-gpg-settings', { i18nStore });
    await waitFor(() => shadowAll(tab, 'alps-public-key').length === 1, 'the keypair');
    const [key] = shadowAll<El>(tab, 'alps-public-key');
    await waitFor(() => text(key).includes(FINGERPRINT), 'the fingerprint');
    expect(text(tab) + text(key)).not.toContain('BEGIN PGP');
    // The private key is never handed to what copies the public one.
    expect(key.value).toBe(block('KEY'));
  });

  it('has no row on a card without one', async () => {
    const view = await mount<El>('alps-contact-view', { i18nStore, contact: { name: 'Ada' } });
    expect(shadowAll(view, 'alps-public-key')).toHaveLength(0);
  });

  it('is copied whole', async () => {
    const el = await keyOf(block('KEY'));
    const copy = () => el.shadowRoot!.querySelector<HTMLElement>('alps-icon-btn')!.click();
    expect((await toastAfter(copy)).message).toBe('originalMessage.copied');
    expect(writeText).toHaveBeenCalledWith(block('KEY'));

    writeText.mockRejectedValue(new Error('refused'));
    expect(await toastAfter(copy)).toMatchObject({ message: 'originalMessage.copyFailed', type: 'error' });
  });

  it('is shown as written when no key can be read from it', async () => {
    const el = await keyOf('https://example.com/ada.asc');
    await waitFor(() => text(el).includes('https://example.com/ada.asc'), 'the value');
  });

  it('is the one it was given last, whichever is read first', async () => {
    let release!: (key: unknown) => void;
    readKey.mockImplementationOnce(() => new Promise(resolve => { release = resolve; }));
    const el = await keyOf(block('KEY'));
    await waitFor(() => !!release, 'the first key to be read');
    el.value = block('OTHER');
    await waitFor(() => text(el).includes('0'.repeat(40)), 'the second fingerprint');
    release({ getFingerprint: () => FINGERPRINT });
    await new Promise(resolve => setTimeout(resolve, 10));
    await el.updateComplete;
    expect(text(el)).not.toContain(FINGERPRINT);
  });
});
