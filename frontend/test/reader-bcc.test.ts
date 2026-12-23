/**
 * The reader shows whom a message was blind-copied to, where the message says
 * so: in Sent, which keeps the Bcc of what the user sent, and in Drafts. It
 * showed To and Cc only, in the reader and on a conversation's card alike.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '../src/components/message-reader';
import '../src/components/alps-thread-card';
import { cleanup, installMatchMedia, installResizeObserver, installScrollIntoView, mount, shadowAll, waitFor } from './helpers/dom';
import { MessageCache } from '../src/utils/message-cache';

type El = HTMLElement & Record<string, any>;

const i18nStore = Object.assign(new EventTarget(), { t: (key: string) => key });

const sent = (bcc: unknown[] | null) => ({
  UID: '7',
  Mailbox: 'Sent',
  Flags: ['\\Seen'],
  Envelope: {
    Subject: 'Notes',
    Date: '2026-09-01T10:00:00Z',
    From: [{ Name: '', Mailbox: 'me', Host: 'example.test' }],
    To: [{ Name: 'Ada', Mailbox: 'ada', Host: 'remote.test' }],
    Cc: null,
    Bcc: bcc,
  },
});

const hidden = [
  { Name: 'Hopper, Grace', Mailbox: 'grace', Host: 'remote.test' },
  { Name: '', Mailbox: 'hidden', Host: 'remote.test' },
];

/** The recipient rows on screen, by label: the addresses each one names. */
const rows = (el: El) => Object.fromEntries(shadowAll<HTMLElement>(el, '.reader-recipients:not(.mobile-only)').map(row => [
  row.querySelector('.reader-recipients-label')!.textContent!.trim(),
  [...row.querySelectorAll('alps-recipient-pill')].map(pill => pill.getAttribute('address')),
]));

beforeEach(() => {
  installResizeObserver();
  installScrollIntoView();
  installMatchMedia();
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })));
});

afterEach(() => {
  cleanup();
  MessageCache.clear();
  vi.unstubAllGlobals();
});

async function reader(message: any): Promise<El> {
  MessageCache.set('Sent', '7', 'html', {
    Message: message, Part: { Path: [1], MIMEType: 'text/plain' }, Attachments: [], RawText: 'See you.', HasHTML: false, HasText: true,
  });
  const state = { enableThreading: true, preferredView: 'html', showRemoteContent: 'never', showSenderAvatars: true };
  const el = await mount<El>('alps-message-reader', {
    settingsStore: Object.assign(new EventTarget(), { getState: () => state }),
    i18nStore,
    mailbox: 'Sent',
    mailboxes: [{ Name: 'Sent', Attrs: ['\\Sent'] }],
    messages: [message],
    message,
  });
  await waitFor(() => !el.loading && el.content === 'See you.', 'the message');
  return el;
}

const card = (message: any) => mount<El>('alps-thread-card', {
  i18nStore,
  mailbox: 'Sent',
  item: {
    message, content: 'See you.', mimeType: 'text/plain', loading: false, attachments: [], rawMessageHtml: '',
    hasHtml: false, hasText: true, activeBanners: [], allowRemoteResources: false, hasRemoteResources: false,
    isSent: true, mailbox: 'Sent', expanded: true,
  },
});

describe.each([['the reader', reader], ['a conversation\'s card', card]])('%s', (_, open) => {
  it('names the Bcc recipients under To', async () => {
    expect(rows(await open(sent(hidden)))).toEqual({
      'messageReader.to': ['ada@remote.test'],
      'messageReader.bcc': ['grace@remote.test', 'hidden@remote.test'],
    });
  });

  it.each([[null], [[]]])('has no Bcc line for a message without any (%j)', async (bcc) => {
    expect(rows(await open(sent(bcc)))).toEqual({ 'messageReader.to': ['ada@remote.test'] });
  });
});
