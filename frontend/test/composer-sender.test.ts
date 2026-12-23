/**
 * Which address a message is sent from.
 *
 * The composer offers the account and the other addresses the user sends
 * from (Settings › Identity), plus a one-off address where enabled.
 * A new message starts from the account; a reply or a forward from the
 * identity the original was sent from or addressed to, else the account; an
 * edited draft from the identity it was saved from. A send names its sender
 * by address, the server writes the From, and a From the server refuses is
 * said as such, with the window open again on it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { appendSenderFields, ComposeStore, draftContentKey, type ComposerInstance } from '../src/store/compose-store';
import { messageOperations, SenderNotAllowedError } from '../src/services/message-operations';
import { draftSender, replySender, senderForMessage, senderLabel, type Identity } from '../src/utils/identities';
import { MessageCache } from '../src/utils/message-cache';
import '../src/components/alps-floating-composer';
import '../src/components/message-reader';
import {
  cleanup, click, installMatchMedia, installResizeObserver, installScrollIntoView, mount, record, shadow, waitFor,
} from './helpers/dom';

type El = HTMLElement & Record<string, any>;

// The emoji picker builds its whole grid as it connects; nothing here opens it.
vi.mock('unicode-emoji-picker', () => ({ defineUnicodeEmojiPicker: () => {} }));

const OWN = 'ada@example.com';
const IDENTITIES: Identity[] = [
  { name: 'Analytical Engines', address: 'engines@work.example' },
  { name: '', address: 'ada@xn--bcher-kva.example' },
];

const at = (address: string, Name = '') => {
  const [Mailbox, Host] = address.split('@');
  return { Name, Mailbox, Host };
};

const i18nStore = Object.assign(new EventTarget(), { t: (key: string) => key });

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  MessageCache.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('the identity an answer starts from', () => {
  it('is the one the original was addressed to, in To and then in Cc', () => {
    expect(senderForMessage({ From: [at('charles@remote.test')], To: [at('engines@work.example')] }, OWN, IDENTITIES)).toBe('engines@work.example');
    expect(senderForMessage({ From: [at('charles@remote.test')], To: [at('bob@remote.test')], Cc: [at('Engines@WORK.example')] }, OWN, IDENTITIES)).toBe('engines@work.example');
  });

  it('is the one a message the user sent was sent from', () => {
    expect(senderForMessage({ From: [at('engines@work.example')], To: [at('charles@remote.test')] }, OWN, IDENTITIES)).toBe('engines@work.example');
  });

  it('is the account where the account comes first, or no identity is named', () => {
    expect(senderForMessage({ From: [at('charles@remote.test')], To: [at(OWN)], Cc: [at('engines@work.example')] }, OWN, IDENTITIES)).toBeUndefined();
    expect(senderForMessage({ From: [at(OWN)], To: [at('engines@work.example')] }, OWN, IDENTITIES)).toBeUndefined();
    expect(senderForMessage({ From: [at('charles@remote.test')], To: [at('bob@remote.test')] }, OWN, IDENTITIES)).toBeUndefined();
    expect(senderForMessage({ From: [at('charles@remote.test')], To: [at('engines@work.example')] }, OWN, [])).toBeUndefined();
  });

  it('knows an identity whose domain the message writes in Unicode', () => {
    expect(senderForMessage({ From: [at('charles@remote.test')], To: [at('ada@bücher.example')] }, OWN, IDENTITIES)).toBe('ada@xn--bcher-kva.example');
  });
});

describe('what a reply starts from', () => {
  const ALIAS = 'ada.Company1@example.com';
  const theirs = [at('charles@remote.test')];
  const on = { fromReceived: true, allowCustomFrom: true };
  const reply = (envelope: Record<string, unknown>, options: Parameters<typeof replySender>[3] = on, own = OWN) =>
    replySender({ From: theirs, ...envelope }, own, IDENTITIES, options);

  it('is the unlisted address the message was sent to, where the user asked for it', () => {
    expect(reply({ To: [at(ALIAS)] })).toEqual({ customFrom: ALIAS });
    expect(reply({ To: [at('bob@remote.test')], Cc: [at(ALIAS)] })).toEqual({ customFrom: ALIAS });
    // Named twice, it is still one address.
    expect(reply({ To: [at(ALIAS)], Cc: [at(ALIAS.toLowerCase())] })).toEqual({ customFrom: ALIAS.toLowerCase() });
  });

  it('is the account where the setting is off, or the server offers no one-off sender', () => {
    expect(reply({ To: [at(ALIAS)] }, { allowCustomFrom: true })).toEqual({});
    expect(reply({ To: [at(ALIAS)] }, { fromReceived: true })).toEqual({});
  });

  it('is the identity or the account the message names, before an unlisted address', () => {
    expect(reply({ To: [at(ALIAS), at('engines@work.example')] })).toEqual({ from: 'engines@work.example' });
    expect(reply({ To: [at(ALIAS)], Cc: [at(OWN)] })).toEqual({});
    // A copy of the user's own message, as Bcc myself leaves in the inbox.
    expect(reply({ From: [at(OWN)], To: [at('bob@example.com')] })).toEqual({});
  });

  it('knows the domains of the identities, in either spelling', () => {
    expect(reply({ To: [at('shop@work.example')] })).toEqual({ customFrom: 'shop@work.example' });
    expect(reply({ To: [at('shop@bücher.example')] })).toEqual({ customFrom: 'shop@xn--bcher-kva.example' });
    // A bare login has no domain.
    expect(reply({ To: [at('shop@work.example')] }, on, 'ada')).toEqual({ customFrom: 'shop@work.example' });
    expect(reply({ To: [at(ALIAS)] }, on, 'ada')).toEqual({});
  });

  it('is never another domain\'s address, nor one of several on the user\'s', () => {
    expect(reply({ To: [at('bob@remote.test')] })).toEqual({});
    expect(reply({ To: [at('bob@mail.example.com')] })).toEqual({});
    expect(reply({ To: [at(ALIAS)], Cc: [at('bob@example.com')] })).toEqual({});
    expect(reply({ To: [at(ALIAS), at('two words@example.com')] })).toEqual({});
    expect(reply({ To: [at('two words@example.com')] })).toEqual({});
    expect(reply({})).toEqual({});
  });

  it('is not an address the reply goes to', () => {
    expect(reply({ To: [at('list@example.com')], ReplyTo: [at('list@example.com')] })).toEqual({});
    expect(reply({ From: [at('bob@example.com')], To: [at(ALIAS)], Cc: [at('bob@example.com')] })).toEqual({ customFrom: ALIAS });
  });

  it('is the address a sent message left from, whatever the setting', () => {
    const sent = (from: string, options: Parameters<typeof replySender>[3]) =>
      reply({ From: [at(from)], To: [at('bob@example.com')] }, { sent: true, ...options });
    expect(sent(ALIAS, { allowCustomFrom: true })).toEqual({ customFrom: ALIAS });
    expect(sent('engines@work.example', {})).toEqual({ from: 'engines@work.example' });
    expect(sent(OWN, on)).toEqual({});
    // Its recipients are other people's, on the user's domain too.
    expect(sent('two words@example.com', on)).toEqual({});
    expect(sent(ALIAS, { fromReceived: true })).toEqual({});
  });
});

describe('a one-off sender', () => {
  const address = 'ada.Company1@example.com';

  it('restores a single valid From on a draft only where enabled', () => {
    expect(draftSender([at(address)], OWN, IDENTITIES, true)).toEqual({ customFrom: address });
    expect(draftSender([at(address)], OWN, IDENTITIES, false)).toEqual({});
    expect(draftSender([at(address), at(OWN)], OWN, IDENTITIES, true)).toEqual({});
    expect(draftSender([at('two words@example.com')], OWN, IDENTITIES, true)).toEqual({});
    expect(draftSender([at(OWN)], OWN, IDENTITIES, true)).toEqual({});
    expect(draftSender([at('ENGINES@work.example')], OWN, IDENTITIES, true)).toEqual({ from: 'engines@work.example' });
  });

  it('never picks an unlisted recipient for a reply', () => {
    expect(senderForMessage({ To: [at(address)] }, OWN, IDENTITIES)).toBeUndefined();
  });

  it('makes a change of one-off sender a draft edit', () => {
    localStorage.setItem('alps_active_user', OWN);
    const store = new ComposeStore();
    store.openComposer({ customFrom: address });
    const [before] = store.getState().activeComposers;
    const key = draftContentKey(before);
    store.updateComposer(before.id, { customFrom: 'ada.Company2@example.com' });
    const after = store.getComposer(before.id)!;
    expect(after.dirty).toBe(true);
    expect(draftContentKey(after)).not.toBe(key);
  });
});

describe('what a send or a save posts of its sender', () => {
  const posted = (composer: Partial<ComposerInstance>, settings: Record<string, unknown>) => {
    const form = new FormData();
    appendSenderFields(form, { id: 'c', ...composer }, settings);
    return Object.fromEntries(form.entries());
  };

  it('normalizes a typed domain and keeps the account Reply-To only for the account', () => {
    const settings = { loginAddress: OWN, replyTo: 'replies@example.com' };
    expect(posted({ customFrom: 'ada@bücher.example' }, settings)).toEqual({ from: 'ada@xn--bcher-kva.example' });
    expect(posted({ customFrom: OWN }, settings)).toEqual({ reply_to: settings.replyTo });
  });

  it('posts a one-off address without the account Reply-To, even if the option has since been disabled', () => {
    const address = 'ada.Company1@example.com';
    expect(posted({ customFrom: address }, { allowCustomFrom: false, replyTo: OWN })).toEqual({ from: address });
  });

  it('names an identity by its address, without the account\'s Reply-To', () => {
    expect(posted({ from: 'ENGINES@work.example' }, { identities: IDENTITIES, replyTo: 'replies@example.com' })).toEqual({ from: 'engines@work.example' });
  });

  it('names nothing for the account, which goes with its Reply-To', () => {
    expect(posted({}, { identities: IDENTITIES, replyTo: 'replies@example.com' })).toEqual({ reply_to: 'replies@example.com' });
  });

  it('names nothing for an identity removed since it was chosen', () => {
    expect(posted({ from: 'gone@work.example' }, { identities: IDENTITIES })).toEqual({});
  });
});

describe('a sender\'s label', () => {
  it('isolates the name and the address, and drops the name\'s own direction controls', () => {
    expect(senderLabel('Ada‮', 'ada@example.com')).toBe('⁨Ada⁩ <⁦ada@example.com⁩>');
    expect(senderLabel('  ', 'ada@example.com')).toBe('⁦ada@example.com⁩');
  });
});

describe('the From row', () => {
  function settingsStore(identities: Identity[], allowCustomFrom = false) {
    const state = { loginUsername: OWN, name: 'Ada Lovelace', identities, allowCustomFrom, maxAttachmentMiB: 32 };
    return Object.assign(new EventTarget(), { getState: () => state, state });
  }

  function storeFor(instance: ComposerInstance) {
    return {
      getState: () => ({ activeComposers: [instance] }),
      getComposer: (id: string) => (id === instance.id ? instance : undefined),
      updateComposer: vi.fn((_id: string, updates: Partial<ComposerInstance>) => Object.assign(instance, updates)),
      bringComposerToFront: vi.fn(),
      closeComposer: vi.fn(),
    };
  }

  async function composer(instance: ComposerInstance, identities = IDENTITIES, allowCustomFrom = false) {
    const composeStore = storeFor(instance);
    const el = await mount<El>('alps-floating-composer', { instance, composeStore, i18nStore, settingsStore: settingsStore(identities, allowCustomFrom) });
    return { el, composeStore };
  }

  /** The select inside the From row's alps-select, once it is drawn. */
  async function fromSelect(el: El): Promise<HTMLSelectElement> {
    const field = shadow<El>(el, 'alps-select.sender-select');
    await field.updateComplete;
    return shadow<HTMLSelectElement>(field, 'select');
  }

  it.each(['', 'partial@'])('does not autosave an unfinished sender %j as the account', async customFrom => {
    const save = vi.spyOn(messageOperations, 'saveDraft').mockResolvedValue(null);
    const { el } = await composer({ id: 'draft', text: 'Body', customFrom, dirty: true });
    expect(await el._saveDraft()).toBe(false);
    expect(save).not.toHaveBeenCalled();
  });

  it('is not there while there are no other addresses', async () => {
    const { el } = await composer({ id: 'c1', to: [], text: '' }, []);
    expect(el.shadowRoot!.querySelector('alps-select.sender-select')).toBeNull();
  });

  it('offers the account and each identity, under the name each goes out under, on the account', async () => {
    const { el } = await composer({ id: 'c1', to: [], text: '' });
    const select = await fromSelect(el);
    expect(select.getAttribute('aria-label')).toBe('floatingComposer.from');
    expect([...select.options].map((o) => [o.value, o.textContent])).toEqual([
      [OWN, senderLabel('Ada Lovelace', OWN)],
      ['engines@work.example', senderLabel('Analytical Engines', 'engines@work.example')],
      ['ada@xn--bcher-kva.example', senderLabel('Ada Lovelace', 'ada@xn--bcher-kva.example')],
    ]);
    expect(select.value).toBe(OWN);
  });

  it('shows the identity the composer sends from, and the account for one that is gone', async () => {
    const { el } = await composer({ id: 'c1', to: [], text: '', from: 'engines@work.example' });
    expect((await fromSelect(el)).value).toBe('engines@work.example');
    const gone = await composer({ id: 'c2', to: [], text: '', from: 'gone@work.example' });
    expect((await fromSelect(gone.el)).value).toBe(OWN);
  });

  it('records a pick, the account as no identity at all', async () => {
    const { el, composeStore } = await composer({ id: 'c1', to: [], text: '' });
    const select = await fromSelect(el);
    select.value = 'engines@work.example';
    select.dispatchEvent(new Event('change'));
    expect(composeStore.updateComposer).toHaveBeenLastCalledWith('c1', { from: 'engines@work.example' });
    select.value = OWN;
    select.dispatchEvent(new Event('change'));
    expect(composeStore.updateComposer).toHaveBeenLastCalledWith('c1', { from: undefined });
  });

  it('comes and goes with the identities, as Settings changes them', async () => {
    const store = settingsStore([]);
    const instance: ComposerInstance = { id: 'c1', to: [], text: '' };
    const el = await mount<El>('alps-floating-composer', { instance, composeStore: storeFor(instance), i18nStore, settingsStore: store });
    expect(el.shadowRoot!.querySelector('alps-select.sender-select')).toBeNull();
    store.state.identities = IDENTITIES;
    store.dispatchEvent(new Event('change'));
    await el.updateComplete;
    expect(el.shadowRoot!.querySelector('alps-select.sender-select')).not.toBeNull();
  });

  async function send(el: El) {
    const toasts = record<CustomEvent>(window, 'show-toast');
    await click(shadow(el, '.send-actions alps-button[variant="primary"]'), el);
    await waitFor(() => toasts.length > 0, 'the undo toast');
    toasts[0].detail.dismissFn();
    return toasts;
  }

  it('sends from the identity it shows', async () => {
    localStorage.setItem('alps_active_user', OWN);
    localStorage.setItem(`alps_settings_${OWN}`, JSON.stringify({ loginUsername: OWN, identities: IDENTITIES, replyTo: 'replies@example.com' }));
    const sendDraft = vi.spyOn(messageOperations, 'sendDraft').mockResolvedValue(true);
    const { el, composeStore } = await composer({ id: 'c1', to: ['charles@remote.test'], text: 'Hello', format: 'text', from: 'engines@work.example' });
    await send(el);
    await waitFor(() => composeStore.closeComposer.mock.calls.length > 0, 'the window to close');
    const form = sendDraft.mock.calls[0][0] as FormData;
    expect(form.get('from')).toBe('engines@work.example');
    expect(form.has('reply_to')).toBe(false);
  });

  it('gives the custom From editor its own label, input hints, polite error region, and distinct picker name', async () => {
    const menu = await composer({ id: 'c-menu', to: [], text: '' }, IDENTITIES, true);
    const menuLabel = shadow<HTMLLabelElement>(menu.el, 'label.field-label');
    expect(menuLabel.getAttribute('for')).toBe('sender-select');
    expect((await fromSelect(menu.el)).getAttribute('aria-label')).toBe('floatingComposer.from');

    const { el } = await composer({ id: 'c-custom', to: [], text: '', customFrom: 'ada@example.com' }, IDENTITIES, true);
    const label = shadow<HTMLLabelElement>(el, 'label.field-label');
    const input = shadow<HTMLInputElement>(el, '#custom-from');
    const error = shadow<HTMLElement>(el, '#sender-error');
    expect(label.getAttribute('for')).toBe('custom-from');
    expect(input.hasAttribute('aria-label')).toBe(false);
    expect((await fromSelect(el)).getAttribute('aria-label')).toBe('floatingComposer.chooseFrom');
    expect(input.getAttribute('autocorrect')).toBe('off');
    expect(input.getAttribute('autocapitalize')).toBe('none');
    expect(input.getAttribute('spellcheck')).toBe('false');
    expect(input.getAttribute('enterkeyhint')).toBe('done');
    expect(input.getAttribute('aria-invalid')).toBe('false');
    expect(input.hasAttribute('aria-describedby')).toBe(false);
    expect(error.getAttribute('role')).toBe('status');
    expect(error.getAttribute('aria-live')).toBe('polite');
    expect(error.textContent).toBe('');

    input.value = 'partial@';
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('blur'));
    el.requestUpdate();
    await el.updateComplete;
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.getAttribute('aria-describedby')).toBe('sender-error');
    expect(error.textContent).toBe('settings.identity.identityInvalid');

    input.value = 'ada.shop@example.com';
    input.dispatchEvent(new Event('input'));
    el.requestUpdate();
    await el.updateComplete;
    expect(input.getAttribute('aria-invalid')).toBe('false');
    expect(input.hasAttribute('aria-describedby')).toBe(false);
    expect(error.textContent).toBe('');
  });

  it('says a refused From as such, and opens the window again on its row', async () => {
    vi.spyOn(messageOperations, 'sendDraft').mockRejectedValue(new SenderNotAllowedError('the mail server refused the sender'));
    const { el, composeStore } = await composer({ id: 'c1', to: ['charles@remote.test'], text: 'Hello', format: 'text', from: 'engines@work.example' });
    const toasts = await send(el);
    await waitFor(() => toasts.length > 1, 'the failure');
    expect(toasts[1].detail).toMatchObject({ message: 'composer.senderNotAllowed', type: 'error' });
    expect(composeStore.closeComposer).not.toHaveBeenCalled();
    expect(composeStore.updateComposer).toHaveBeenCalledWith('c1', { isSending: false, minimized: false, expanded: false });
    await waitFor(() => el.shadowRoot!.activeElement === el.shadowRoot!.querySelector('alps-select.sender-select'), 'the focus on From');
  });
});

/**
 * The server knows no address for a login that is a bare user name: it says so
 * by giving the login as the address. Every new message started from it, so
 * the user had to pick a From address each time, a saved one too. The first
 * saved address stands in for the account, and the first address sent from is
 * saved.
 */
describe('an account without an address', () => {
  const LOGIN = 'ada';
  const TYPED = 'ada@example.com';

  function signIn(state: Record<string, unknown> = {}) {
    const all = {
      loginUsername: LOGIN, loginAddress: LOGIN, name: 'Ada Lovelace', identities: [] as Identity[],
      allowCustomFrom: true, maxAttachmentMiB: 32, ...state,
    };
    localStorage.setItem('alps_active_user', LOGIN);
    localStorage.setItem(`alps_settings_${LOGIN}`, JSON.stringify(all));
    return Object.assign(new EventTarget(), {
      getState: () => all,
      recordRead: true,
      updateSettings: vi.fn(async (updates: Record<string, unknown>) => { Object.assign(all, updates); }),
    });
  }

  async function open(composer: Partial<ComposerInstance>, settingsStore: ReturnType<typeof signIn>) {
    const instance: ComposerInstance = { id: 'c1', to: ['charles@remote.test'], text: 'Hello', format: 'text', ...composer };
    const composeStore = {
      account: LOGIN,
      getState: () => ({ activeComposers: [instance] }),
      getComposer: (id: string) => (id === instance.id ? instance : undefined),
      updateComposer: vi.fn((_id: string, updates: Partial<ComposerInstance>) => Object.assign(instance, updates)),
      bringComposerToFront: vi.fn(),
      closeComposer: vi.fn(),
    };
    const el = await mount<El>('alps-floating-composer', { instance, composeStore, i18nStore, settingsStore });
    return { el, composeStore };
  }

  async function menu(el: El) {
    const field = shadow<El>(el, 'alps-select.sender-select');
    await field.updateComplete;
    const select = shadow<HTMLSelectElement>(field, 'select');
    return { value: select.value, options: [...select.options].map((o) => o.value) };
  }

  async function send(el: El, composeStore: { closeComposer: ReturnType<typeof vi.fn> }) {
    const toasts = record<CustomEvent>(window, 'show-toast');
    await click(shadow(el, '.send-actions alps-button[variant="primary"]'), el);
    await waitFor(() => toasts.length > 0, 'the undo toast');
    toasts[0].detail.dismissFn();
    await waitFor(() => composeStore.closeComposer.mock.calls.length > 0 || toasts.length > 1, 'the send to end');
  }

  const posted = (composer: Partial<ComposerInstance>, settings: Record<string, unknown>) => {
    const form = new FormData();
    appendSenderFields(form, { id: 'c', ...composer }, settings);
    return Object.fromEntries(form.entries());
  };

  it('starts a message from the first saved address, and does not offer the login', async () => {
    const { el } = await open({}, signIn({ identities: IDENTITIES }));
    expect(await menu(el)).toEqual({
      value: 'engines@work.example', options: ['engines@work.example', 'ada@xn--bcher-kva.example', ':custom:'],
    });
  });

  it('sends and saves from that address, with the account\'s Reply-To, as from the account', () => {
    const settings = { loginUsername: LOGIN, loginAddress: LOGIN, identities: IDENTITIES, replyTo: 'replies@example.com' };
    expect(posted({}, settings)).toEqual({ from: 'engines@work.example', reply_to: 'replies@example.com' });
    expect(posted({ from: 'gone@work.example' }, settings)).toEqual({ from: 'engines@work.example', reply_to: 'replies@example.com' });
    expect(posted({ customFrom: 'ENGINES@work.example' }, settings)).toEqual({ from: 'ENGINES@work.example', reply_to: 'replies@example.com' });
    expect(posted({ from: 'ada@xn--bcher-kva.example' }, settings)).toEqual({ from: 'ada@xn--bcher-kva.example' });
  });

  it('still shows the login while no address is saved', async () => {
    const { el } = await open({}, signIn());
    expect(await menu(el)).toEqual({ value: LOGIN, options: [LOGIN, ':custom:'] });
    expect(posted({}, { loginUsername: LOGIN, loginAddress: LOGIN, identities: [] })).toEqual({});
  });

  it('is not taken for one before the server has given the address', () => {
    // A bare login can stand for an address, which the first listing names.
    expect(posted({}, { loginUsername: LOGIN, identities: IDENTITIES })).toEqual({});
  });

  it('saves the first address a message was sent from', async () => {
    const sendDraft = vi.spyOn(messageOperations, 'sendDraft').mockResolvedValue(true);
    const settingsStore = signIn();
    const { el, composeStore } = await open({ customFrom: ' Ada@BÜCHER.example ' }, settingsStore);
    await send(el, composeStore);
    expect((sendDraft.mock.calls[0][0] as FormData).get('from')).toBe('Ada@xn--bcher-kva.example');
    expect(settingsStore.updateSettings.mock.calls).toEqual([[{ identities: [{ name: '', address: 'Ada@xn--bcher-kva.example' }] }]]);
  });

  it('does not save an address nothing was sent from', async () => {
    vi.spyOn(messageOperations, 'sendDraft').mockRejectedValue(new SenderNotAllowedError('refused'));
    const settingsStore = signIn();
    const { el, composeStore } = await open({ customFrom: TYPED }, settingsStore);
    await send(el, composeStore);
    expect(settingsStore.updateSettings).not.toHaveBeenCalled();
  });

  it.each<[string, Record<string, unknown>, boolean]>([
    ['an account that has an address', { loginAddress: 'ada@example.org' }, true],
    ['an account whose address is not known yet', { loginAddress: undefined }, true],
    ['an account that has saved one before', { identities: IDENTITIES }, true],
    ['settings not read from the server yet', {}, false],
    ['the settings of another account', { loginUsername: 'grace' }, true],
  ])('leaves a one-off address out of the settings: %s', async (_, state, recordRead) => {
    vi.spyOn(messageOperations, 'sendDraft').mockResolvedValue(true);
    const settingsStore = signIn(state);
    settingsStore.recordRead = recordRead;
    const { el, composeStore } = await open({ customFrom: TYPED }, settingsStore);
    await send(el, composeStore);
    expect(composeStore.closeComposer).toHaveBeenCalled();
    expect(settingsStore.updateSettings).not.toHaveBeenCalled();
  });

  it('is offered once, as the account, when the saved address has become its own', async () => {
    const { el } = await open({ from: TYPED }, signIn({ loginAddress: TYPED, identities: [{ name: '', address: TYPED }, ...IDENTITIES] }));
    expect(await menu(el)).toEqual({
      value: TYPED, options: [TYPED, 'engines@work.example', 'ada@xn--bcher-kva.example', ':custom:'],
    });
  });
});

describe('the server\'s refusal of a sender', () => {
  it('is a SenderNotAllowedError', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: 'nope', code: 'sender_not_allowed' }), { status: 403 })));
    await expect(messageOperations.sendDraft(new FormData(), 'ada@example.com')).rejects.toBeInstanceOf(SenderNotAllowedError);
  });
});

describe('a change of sender', () => {
  it('is an edit, and a draft saved before it is not the draft after it', () => {
    localStorage.setItem('alps_active_user', OWN);
    const store = new ComposeStore();
    store.openComposer({});
    const [composer] = store.getState().activeComposers;
    const before = draftContentKey(composer);
    store.updateComposer(composer.id, { from: 'engines@work.example' });
    const after = store.getComposer(composer.id)!;
    expect(after.dirty).toBe(true);
    expect(draftContentKey(after)).not.toBe(before);
  });
});

describe('what the reader opens the composer from', () => {
  const message = (envelope: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({
    UID: '5',
    Mailbox: 'INBOX',
    Flags: ['\\Seen'],
    BodyStructure: { Type: 'text', Subtype: 'plain' },
    Envelope: { Subject: 'Engines', Date: '2026-09-01T10:00:00Z', Cc: [], MessageID: '5@remote.test', ...envelope },
    ...extra,
  });

  function settingsStore() {
    const state = {
      enableThreading: true, preferredView: 'text', showRemoteContent: 'never', showSenderAvatars: true,
      loginUsername: OWN, identities: IDENTITIES,
    };
    return Object.assign(new EventTarget(), { getState: () => state });
  }

  async function reader(msg: any) {
    installResizeObserver();
    installScrollIntoView();
    installMatchMedia();
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })));
    MessageCache.set(msg.Mailbox, msg.UID, 'text', {
      Message: msg, Part: { Path: [1], MIMEType: 'text/plain' }, Attachments: [], RawText: 'The engines.', HasText: true,
    });
    const openComposer = vi.fn();
    const el = await mount<El>('alps-message-reader', {
      settingsStore: settingsStore(),
      i18nStore,
      composeStore: { openComposer },
      mailbox: msg.Mailbox,
      mailboxes: [{ Name: 'INBOX', Attrs: [] }, { Name: 'Drafts', Attrs: ['\\Drafts'] }],
      messages: [msg],
      message: msg,
    });
    await waitFor(() => !el.loading && el.threadItems.length > 0, 'the message');
    return { el, openComposer };
  }

  const toEngines = message({ From: [at('charles@remote.test', 'Charles')], To: [at('engines@work.example')] });

  for (const action of ['reply', 'replyAll', 'forward']) {
    it(`${action} starts from the identity the message was addressed to`, async () => {
      const { el, openComposer } = await reader(toEngines);
      void el._handleAction(action);
      await waitFor(() => openComposer.mock.calls.length > 0, 'the composer');
      expect(openComposer.mock.calls[0][0].from).toBe('engines@work.example');
    });
  }

  it('a reply from a card does too, and never goes back to the identity', async () => {
    const { el, openComposer } = await reader(message({ From: [at('charles@remote.test')], To: [at('engines@work.example'), at('bob@remote.test')] }));
    void el._handleActionForItem('replyAll', el.threadItems[0]);
    await waitFor(() => openComposer.mock.calls.length > 0, 'the composer');
    const opened = openComposer.mock.calls[0][0];
    expect(opened.from).toBe('engines@work.example');
    expect([...opened.to, ...opened.cc]).not.toContain('engines@work.example');
  });

  it('a reply to mail for the account starts from the account', async () => {
    const { el, openComposer } = await reader(message({ From: [at('charles@remote.test')], To: [at(OWN)] }));
    void el._handleAction('reply');
    await waitFor(() => openComposer.mock.calls.length > 0, 'the composer');
    expect(openComposer.mock.calls[0][0].from).toBeUndefined();
  });

  it('an edited draft keeps the identity it was saved from, not the one it is addressed to', async () => {
    const draft = message({ From: [at('engines@work.example')], To: [at('ada@xn--bcher-kva.example')] }, { UID: '7', Mailbox: 'Drafts', Flags: ['\\Seen', '\\Draft'] });
    const { el, openComposer } = await reader(draft);
    void el._handleEditDraft();
    await waitFor(() => openComposer.mock.calls.length > 0, 'the composer');
    expect(openComposer.mock.calls[0][0]).toMatchObject({ draftUid: '7', from: 'engines@work.example' });
  });

  it('an edited draft saved from the account opens on the account', async () => {
    const draft = message({ From: [at(OWN)], To: [at('engines@work.example')] }, { UID: '8', Mailbox: 'Drafts', Flags: ['\\Seen', '\\Draft'] });
    const { el, openComposer } = await reader(draft);
    void el._handleEditDraft();
    await waitFor(() => openComposer.mock.calls.length > 0, 'the composer');
    expect(openComposer.mock.calls[0][0].from).toBeUndefined();
  });
});
