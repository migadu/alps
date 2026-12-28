/**
 * Whether a message loads its remote content without being asked, and whether
 * its banner offers to always load it from the sender.
 *
 * With "Load from trusted senders", a message loads it only once its own
 * verdict is in, and only when that verdict did not fail: a forged From
 * address of a listed sender loads nothing.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { offersAlwaysLoad, remoteContentAllowed, trustedSenderName } from '../src/utils/remote-content';
import { TrustedSendersStore } from '../src/store/trusted-senders-store';

const listed = new Set(['ada@example.com']);
const isTrusted = (address: string) => listed.has(address.toLowerCase());

const decision = (o: Partial<Parameters<typeof remoteContentAllowed>[0]> = {}) => ({
  setting: 'trusted' as const, from: 'ada@example.com', verdictKnown: true, verdictFailed: false, isTrusted, ...o,
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('remote content', () => {
  it('loads everything when the setting is always', () => {
    expect(remoteContentAllowed(decision({ setting: 'always', from: 'grace@example.com' }))).toBe(true);
    expect(remoteContentAllowed(decision({ setting: 'always', from: undefined, verdictKnown: false }))).toBe(true);
    expect(offersAlwaysLoad(decision({ setting: 'always', from: 'grace@example.com' }))).toBe(false);
  });

  it('loads nothing from the list when the setting is ask', () => {
    expect(remoteContentAllowed(decision({ setting: 'ask' }))).toBe(false);
    expect(offersAlwaysLoad(decision({ setting: 'ask', from: 'grace@example.com' }))).toBe(false);
  });

  it('loads a trusted sender whose verdict did not fail', () => {
    expect(remoteContentAllowed(decision())).toBe(true);
    expect(offersAlwaysLoad(decision())).toBe(false);
  });

  it('decides nothing for a failed verdict', () => {
    expect(remoteContentAllowed(decision({ verdictFailed: true }))).toBe(false);
    expect(offersAlwaysLoad(decision({ verdictFailed: true }))).toBe(false);
    expect(offersAlwaysLoad(decision({ verdictFailed: true, from: 'grace@example.com' }))).toBe(false);
  });

  it('waits for the verdict', () => {
    expect(remoteContentAllowed(decision({ verdictKnown: false }))).toBe(false);
    expect(offersAlwaysLoad(decision({ verdictKnown: false, from: 'grace@example.com' }))).toBe(false);
  });

  it('matches the whole address, ignoring case', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ senders: [{ address: 'foo@example.com' }], limit: 200 }))));
    const store = new TrustedSendersStore();
    await store.load();
    const allowed = (from: string) => remoteContentAllowed(decision({ from, isTrusted: a => store.has(a) }));
    expect(allowed('Foo@Example.COM')).toBe(true);
    expect(allowed('xfoo@example.com')).toBe(false);
    expect(allowed('foo@example.com.evil')).toBe(false);
    expect(allowed('foo@example')).toBe(false);
  });

  it('offers the button only to a sender not yet listed', () => {
    expect(offersAlwaysLoad(decision({ from: 'grace@example.com' }))).toBe(true);
    expect(offersAlwaysLoad(decision({ from: 'Ada@Example.com' }))).toBe(false);
    expect(offersAlwaysLoad(decision({ from: undefined }))).toBe(false);
    expect(offersAlwaysLoad(decision({ from: '' }))).toBe(false);
  });
});

describe('the name stored with a sender', () => {
  it('is trimmed and kept within 256 characters', () => {
    expect(trustedSenderName('  Ada Lovelace  ', 'ada@example.com')).toBe('Ada Lovelace');
    const long = '😀'.repeat(300);
    expect([...trustedSenderName(long, 'ada@example.com')]).toHaveLength(256);
  });

  it('is left out when it only repeats the address, or is missing', () => {
    expect(trustedSenderName('ADA@example.com', 'ada@example.com')).toBe('');
    expect(trustedSenderName(undefined, 'ada@example.com')).toBe('');
  });
});
