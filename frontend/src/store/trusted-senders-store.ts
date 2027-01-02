import { fetchWithTimeout } from '../utils/fetch-utils';
import { addressKey } from '../utils/identities';

/** A sender whose remote content loads without asking. */
export interface TrustedSender {
  address: string;
  name?: string;
}

export interface TrustedSendersState {
  senders: TrustedSender[];
  /** How many the server keeps at most. */
  limit: number;
  /** Whether this session has read the list. */
  loaded: boolean;
}

const DEFAULT_LIMIT = 200;
const UNAVAILABLE = 'trusted_senders_unavailable';

const empty = (): TrustedSendersState => ({ senders: [], limit: DEFAULT_LIMIT, loaded: false });

/**
 * The trusted senders, as the server keeps them (`/settings/trusted-senders`).
 * Every answer carries the whole list, which replaces the one held here.
 * Sends `change` when it does.
 */
export class TrustedSendersStore extends EventTarget {
  private state: TrustedSendersState = empty();
  /** Moves when the session ends, so an answer for it lands nowhere. */
  private epoch = 0;
  /** Numbers each request in the order it was sent. */
  private sent = 0;
  /** The number of the request whose answer the list holds. An older
   * request's answer is dropped, so neither an older read nor an older
   * change can undo a newer one. */
  private applied = 0;
  /** Reads under way. */
  private reading = 0;
  /** Whether the last read failed, until an answer carries the list. */
  private failed = false;
  /** The listed addresses as `addressKey` writes them, for `has`. */
  private keys = new Set<string>();

  constructor() {
    super();
    // The list is the signed-in account's; signing out does not reload the
    // page, and another account can sign in without a sign-out.
    const reset = () => {
      this.epoch++;
      this.state = empty();
      this.keys = new Set();
      this.reading = 0;
      this.failed = false;
      this.dispatchEvent(new Event('change'));
    };
    window.addEventListener('session-cleared', reset);
    window.addEventListener('user-logged-in', reset);
  }

  getState(): TrustedSendersState {
    return this.state;
  }

  /** Whether `address` is listed: the whole address, in any case, its domain
   * in either Unicode or A-label form. */
  has(address: string): boolean {
    return !!address.trim() && this.keys.has(addressKey(address));
  }

  /** Whether a read is under way, and whether the last one failed. */
  getLoadState(): { loading: boolean; failed: boolean } {
    return { loading: this.reading > 0, failed: this.failed };
  }

  /** Reads the list. Rejects with the server's error code. */
  async load(): Promise<void> {
    const epoch = this.epoch;
    const applied = this.applied;
    this.reading++;
    this.dispatchEvent(new Event('change'));
    try {
      await this.request('/settings/trusted-senders', {});
    } catch (error) {
      // Not when a newer answer has brought the list meanwhile.
      if (epoch === this.epoch && this.applied === applied) this.failed = true;
      throw error;
    } finally {
      if (epoch === this.epoch) {
        this.reading--;
        this.dispatchEvent(new Event('change'));
      }
    }
  }

  /** Adds a bare address. Rejects with the server's error code. */
  async add(sender: TrustedSender): Promise<void> {
    await this.request('/settings/trusted-senders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ address: sender.address, name: sender.name ?? '' }),
    });
  }

  /** Removes an address; one not listed is no error. Rejects with the server's error code. */
  async remove(address: string): Promise<void> {
    await this.request(`/settings/trusted-senders/${encodeURIComponent(address)}`, { method: 'DELETE' });
  }

  private async request(url: string, init: RequestInit) {
    const epoch = this.epoch;
    const number = ++this.sent;
    let response: Response;
    try {
      response = await fetchWithTimeout(url, init);
    } catch (error) {
      // Logged by the caller, once.
      throw new Error(UNAVAILABLE, { cause: error });
    }
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(typeof data?.error === 'string' ? data.error : UNAVAILABLE);
    }
    // Not the list: a page from a proxy, say. The list held stays.
    if (!Array.isArray(data?.senders)) throw new Error(UNAVAILABLE);
    if (epoch !== this.epoch || number < this.applied) return;
    const senders: TrustedSender[] = data.senders
      .filter((s: any) => typeof s?.address === 'string')
      .map((s: any) => (typeof s.name === 'string' && s.name ? { address: s.address, name: s.name } : { address: s.address }));
    const limit = Number.isInteger(data.limit) && data.limit > 0 ? data.limit : DEFAULT_LIMIT;
    this.applied = number;
    this.failed = false;
    this.state = { senders, limit, loaded: true };
    this.keys = new Set(senders.map(sender => addressKey(sender.address)));
    this.dispatchEvent(new Event('change'));
  }
}

export const trustedSendersStore = new TrustedSendersStore();
