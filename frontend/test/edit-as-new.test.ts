/**
 * Edit as new opens the composer with a message's own text, recipients and
 * files, for a message that is sent again with a change or two: the weekly
 * note to the same list. What it sends is a message of its own, which
 * replaces nothing and answers nothing.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '../src/components/message-reader';
import '../src/components/alps-floating-composer';
import { cleanup, installMatchMedia, installResizeObserver, installScrollIntoView, mount, record, shadowAll, waitFor } from './helpers/dom';
import { MessageCache } from '../src/utils/message-cache';

type El = HTMLElement & Record<string, any>;

const html = '<p>Hi <b>all</b>,</p><p><img src="cid:plan@alps"></p><div class="alps-signature">-- <br>Me</div>';
const text = 'Hi all,\n\nthe plan is attached.';

const structure = {
  Type: 'multipart', Subtype: 'mixed',
  Children: [
    { Type: 'multipart', Subtype: 'related', Children: [
      { Type: 'text', Subtype: 'html' },
      { Type: 'image', Subtype: 'png', ID: '<plan@alps>', Encoding: 'base64', Size: 400, Extended: { Disposition: { Value: 'inline' } } },
    ] },
    { Type: 'application', Subtype: 'pdf' },
  ],
};
const file = { Filename: 'plan.pdf', Size: 1200, MIMEType: 'application/pdf', Path: [2] };

const message = (over: Record<string, any> = {}) => ({
  UID: '7',
  Mailbox: 'Sent',
  Flags: ['\\Seen'],
  BodyStructure: structure,
  References: ['root@remote.test'],
  ...over,
  Envelope: {
    Subject: 'Weekly note',
    Date: '2026-09-01T10:00:00Z',
    From: [{ Name: 'Me', Mailbox: 'me', Host: 'example.test' }],
    To: [{ Name: 'Lovelace, Ada', Mailbox: 'ada', Host: 'remote.test' }, { Name: '', Mailbox: 'team', Host: 'remote.test' }],
    Cc: [{ Name: '', Mailbox: 'mary', Host: 'remote.test' }],
    Bcc: [{ Name: '', Mailbox: 'hidden', Host: 'remote.test' }],
    InReplyTo: ['root@remote.test'],
    MessageID: '7@example.test',
    ...over.Envelope,
  },
});

const i18nStore = Object.assign(new EventTarget(), { t: (key: string) => key });
/** Whether the server answers the message's HTML view. */
let htmlAnswers: boolean;

beforeEach(() => {
  installResizeObserver();
  installScrollIntoView();
  installMatchMedia();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  htmlAnswers = true;
  vi.stubGlobal('fetch', vi.fn(async (url: string) => htmlAnswers && String(url).includes('/messages/7?view=html')
    ? new Response(JSON.stringify({ Part: { Path: [1, 1], MIMEType: 'text/html' }, Body: html }), { status: 200 })
    : new Response('{}', { status: 404 })));
});

afterEach(() => {
  cleanup();
  MessageCache.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function open(msg: any, opts: { read?: 'html' | 'text' | 'plain'; rawHtml?: string; settings?: Record<string, unknown> } = {}) {
  const { read = 'html', rawHtml = html, settings = {} } = opts;
  const view = read === 'html' ? 'html' : 'text';
  MessageCache.set(msg.Mailbox, '7', view, read === 'html'
    ? { Message: msg, Part: { Path: [1, 1], MIMEType: 'text/html' }, Attachments: [file], RawHtml: rawHtml, HasHTML: true, HasText: true }
    : { Message: msg, Part: { Path: [1], MIMEType: 'text/plain' }, Attachments: [], RawText: text, HasHTML: read === 'text', HasText: true });
  const state = {
    enableThreading: true, preferredView: view, showRemoteContent: 'never', showSenderAvatars: true,
    userEmail: 'me@example.test', address: 'me@example.test',
    identities: [{ name: 'Sales', address: 'sales@example.test' }], ...settings,
  };
  const openComposer = vi.fn();
  const el = await mount<El>('alps-message-reader', {
    settingsStore: Object.assign(new EventTarget(), { getState: () => state }),
    i18nStore,
    composeStore: { openComposer },
    mailbox: msg.Mailbox,
    mailboxes: [{ Name: 'INBOX', Attrs: [] }, { Name: 'Sent', Attrs: ['\\Sent'] }, { Name: 'Drafts', Attrs: ['\\Drafts'] }],
    messages: [msg],
    message: msg,
  });
  await waitFor(() => !el.loading && el.threadItems.length > 0 && !el.threadItems[0].loading, 'the message');
  return { el, openComposer };
}

const entry = (el: El) => shadowAll<HTMLButtonElement>(el, '.more-menu-popup .dropdown-item')
  .find(b => b.textContent!.includes('messageReader.editAsNew'));

async function editAsNew(msg: any, opts: Parameters<typeof open>[1] = {}) {
  const { el, openComposer } = await open(msg, opts);
  entry(el)!.click();
  await waitFor(() => openComposer.mock.calls.length > 0, 'the composer');
  const [data, options] = openComposer.mock.calls[0];
  return { data, options };
}

describe('Edit as new', () => {
  it('opens a sent message with its recipients, Bcc included, its text and its files', async () => {
    const { data, options } = await editAsNew(message());
    expect(data).toMatchObject({
      subject: 'Weekly note',
      to: ['"Lovelace, Ada" <ada@remote.test>', 'team@remote.test'],
      cc: ['mary@remote.test'],
      bcc: ['hidden@remote.test'],
      format: 'html',
      html,
      quoteSource: { mailbox: 'Sent', uid: '7' },
    });
    expect(data.attachments.map((a: any) => [a.partPath, !!a.inline])).toEqual([['2', false], ['1.2', true]]);
    // Its signature is in the text already.
    expect(options).toEqual({ signature: 'none' });
  });

  it('is a message of its own: it replaces no draft and answers nothing', async () => {
    const { data } = await editAsNew(message());
    for (const key of ['draftUid', 'draftMailbox', 'inReplyTo', 'references', 'replyUid', 'replyMailbox']) {
      expect(data[key], key).toBeUndefined();
    }
  });

  it('opens from a conversation\'s card as well', async () => {
    const { el, openComposer } = await open(message());
    await el._handleActionForItem('editAsNew', el.threadItems[0]);
    expect(openComposer.mock.calls[0][0]).toMatchObject({ subject: 'Weekly note', bcc: ['hidden@remote.test'], html });
  });

  it('keeps the format the message was sent in', async () => {
    expect((await editAsNew(message(), { read: 'plain', settings: { composeFormat: 'html' } })).data)
      .toMatchObject({ format: 'text', text, html: '' });
  });

  it('reads the HTML of a message shown as text, and opens nothing when it cannot', async () => {
    expect((await editAsNew(message(), { read: 'text' })).data).toMatchObject({ format: 'html', html });

    cleanup();
    MessageCache.clear();
    htmlAnswers = false;
    const toasts = record<CustomEvent>(window, 'show-toast');
    const { el, openComposer } = await open(message(), { read: 'text' });
    await el._handleAction('editAsNew');
    expect(openComposer).not.toHaveBeenCalled();
    expect(toasts.map(e => e.detail.message)).toEqual(['messageReader.loadError']);
  });

  it('leaves behind what executes in someone else\'s message', async () => {
    const { data } = await editAsNew(message({ Mailbox: 'INBOX' }), {
      rawHtml: '<p onclick="steal()">Hi</p><script>steal()</script><a href="javascript:steal()">x</a>',
    });
    expect(data.html).toContain('Hi');
    expect(data.html).not.toMatch(/steal|script/);
  });

  it('is sent from the address the message left from', async () => {
    const from = (Mailbox: string) => ({ Envelope: { From: [{ Name: '', Mailbox, Host: 'example.test' }] } });
    const sender = async (msg: any, settings = {}) => {
      cleanup();
      const { data } = await editAsNew(msg, { settings });
      return [data.from, data.customFrom];
    };
    expect(await sender(message(from('sales')))).toEqual(['sales@example.test', undefined]);
    expect(await sender(message(from('once')), { allowCustomFrom: true })).toEqual([undefined, 'once@example.test']);
    // Another person's address is never taken for the user's own.
    expect(await sender(message({ Mailbox: 'INBOX', ...from('ada') }), { allowCustomFrom: true })).toEqual([undefined, undefined]);
  });

  it('is not offered on a draft, which has Edit Draft', async () => {
    const { el } = await open(message({ Mailbox: 'Drafts', Flags: ['\\Seen', '\\Draft'] }));
    expect(entry(el)).toBeUndefined();
  });
});

describe('the images of a message edited as new', () => {
  const source = async (over: Record<string, unknown>) => {
    const instance = {
      id: 'c1', format: 'html', html, to: [], cc: [], bcc: [], subject: '', text: '',
      attachments: [{ inline: true, contentId: 'plan@alps', partPath: '1.2' }],
      quoteSource: { mailbox: 'Sent', uid: '7' }, ...over,
    };
    const el = document.createElement('alps-floating-composer') as El;
    el.composeStore = { getComposer: () => instance };
    el.instance = instance;
    return el._imageSource('plan@alps');
  };

  it('are shown from the message until a draft is saved, and from the draft then', async () => {
    expect(await source({})).toBe('/mailboxes/Sent/messages/7/raw?part=1.2');
    expect(await source({ draftUid: '9', draftMailbox: 'Drafts' })).toBe('/mailboxes/Drafts/messages/9/raw?part=1.2');
  });
});
