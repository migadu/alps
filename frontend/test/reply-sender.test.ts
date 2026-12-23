/**
 * Who a reply is from and to, when the original names an address of the
 * user's that is not saved among their identities: the one a message was sent
 * to, or a one-off address the user sent it from.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '../src/components/message-reader';
import { cleanup, installMatchMedia, installResizeObserver, installScrollIntoView, mount, waitFor } from './helpers/dom';
import { MessageCache } from '../src/utils/message-cache';

type El = HTMLElement & Record<string, any>;

const at = (address: string) => {
  const [Mailbox, Host] = address.split('@');
  return { Name: '', Mailbox, Host };
};

const OWN = 'me@example.test';
const ALIAS = 'me.shop@example.test';
const i18nStore = Object.assign(new EventTarget(), { t: (key: string) => key });

beforeEach(() => {
  installResizeObserver();
  installScrollIntoView();
  installMatchMedia();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })));
});

afterEach(() => {
  cleanup();
  MessageCache.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** Answers a message in `mailbox` from the toolbar, or from its card. */
async function answer(
  action: string, mailbox: string, envelope: Record<string, unknown>, settings: Record<string, unknown> = {}, fromCard = false,
) {
  const message = {
    UID: '7', Mailbox: mailbox, Flags: ['\\Seen'], BodyStructure: { Type: 'text', Subtype: 'plain' },
    Envelope: { Subject: 'Order', Date: '2026-09-01T10:00:00Z', MessageID: '7@remote.test', ...envelope },
  };
  MessageCache.set(mailbox, '7', 'html', {
    Message: message, Part: { Path: [1], MIMEType: 'text/plain' }, Attachments: [], RawText: 'Hello', HasHTML: false, HasText: true,
  } as any);
  const state = { enableThreading: true, preferredView: 'html', loginUsername: OWN, identities: [], allowCustomFrom: true, ...settings };
  const openComposer = vi.fn();
  const el = await mount<El>('alps-message-reader', {
    settingsStore: Object.assign(new EventTarget(), { getState: () => state }),
    i18nStore,
    composeStore: { openComposer },
    mailbox,
    mailboxes: [{ Name: 'INBOX', Attrs: [] }, { Name: 'Sent', Attrs: ['\\Sent'] }],
    messages: [message],
    message,
  });
  await waitFor(() => !el.loading && el.threadItems.length > 0 && !el.threadItems[0].loading, 'the message');
  await (fromCard ? el._handleActionForItem(action, el.threadItems[0]) : el._handleAction(action));
  const [{ from, customFrom, to, cc }] = openComposer.mock.calls[0];
  return { from, customFrom, to, cc };
}

describe.each([['the toolbar', false], ['a card', true]])('from %s', (_, fromCard) => {
  const received = { From: [at('shop@remote.test')], To: [at(ALIAS)], Cc: [at('grace@remote.test')] };
  const sent = { From: [at(ALIAS)], To: [at('shop@remote.test')], Cc: [at('grace@remote.test')] };

  it('a reply starts from the address the message was sent to, with the setting on', async () => {
    expect(await answer('reply', 'INBOX', received, { replyFromReceived: true }, fromCard))
      .toEqual({ from: undefined, customFrom: ALIAS, to: ['shop@remote.test'], cc: [] });
  });

  it('a Reply All is not sent to the address it is sent from', async () => {
    expect(await answer('replyAll', 'INBOX', received, { replyFromReceived: true }, fromCard))
      .toEqual({ from: undefined, customFrom: ALIAS, to: ['shop@remote.test'], cc: ['grace@remote.test'] });
  });

  it('a reply starts from the account with the setting off', async () => {
    expect(await answer('reply', 'INBOX', received, {}, fromCard)).toMatchObject({ from: undefined, customFrom: undefined });
  });

  it('a forward starts from the account', async () => {
    expect(await answer('forward', 'INBOX', received, { replyFromReceived: true }, fromCard))
      .toMatchObject({ from: undefined, customFrom: undefined });
  });

  it('a reply to a message sent from a one-off address goes to its recipients, from that address', async () => {
    expect(await answer('reply', 'Sent', sent, {}, fromCard))
      .toEqual({ from: undefined, customFrom: ALIAS, to: ['shop@remote.test'], cc: [] });
    cleanup();
    expect(await answer('replyAll', 'Sent', sent, {}, fromCard))
      .toEqual({ from: undefined, customFrom: ALIAS, to: ['shop@remote.test'], cc: ['grace@remote.test'] });
  });

  it('ignores incomplete From entries on a sent message when deriving reply self addresses', async () => {
    const incomplete = {
      From: [{ Name: 'Undisclosed', Mailbox: '', Host: '' }, at(ALIAS)],
      To: [at('shop@remote.test')],
      Cc: [at('grace@remote.test')],
    };
    expect(await answer('replyAll', 'Sent', incomplete, {}, fromCard))
      .toEqual({ from: undefined, customFrom: undefined, to: ['shop@remote.test'], cc: ['grace@remote.test'] });
    cleanup();
    const onlyIncomplete = {
      From: [{ Name: 'Undisclosed', Mailbox: '', Host: '' }],
      To: [at('shop@remote.test')],
      Cc: [at('grace@remote.test')],
    };
    expect(await answer('reply', 'Sent', onlyIncomplete, {}, fromCard))
      .toEqual({ from: undefined, customFrom: undefined, to: ['shop@remote.test'], cc: [] });
  });
});
