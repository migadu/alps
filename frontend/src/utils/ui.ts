import { html, nothing, type TemplateResult } from 'lit';
import { AsyncDirective } from 'lit/async-directive.js';
import { directive } from 'lit/directive.js';
import type { I18nStore } from '../store/i18n-store';
import { ALL_MAILBOXES, FOLDER_SPAM, mailboxDelimiter, specialMailboxRole, type MailboxRole } from './folders';

/**
 * Icons whose shape points along the reading direction: navigation, reply and
 * forward, undo and redo, indenting, the sidebar's edge. A right-to-left page
 * draws them mirrored. Everything else keeps its shape: a clock, a padlock or
 * a refresh arrow means the same thing either way.
 */
const DIRECTIONAL_ICONS = new Set([
  'arrowLeft', 'caretLeft', 'caretRight',
  'arrowBendUpLeft', 'arrowBendDoubleUpLeft', 'arrowBendUpRight',
  'arrowUUpLeft', 'arrowUUpRight',
  'textIndent', 'textOutdent',
  'sidebar',
]);

/**
 * The sprites a theme can draw its icons from. Each has a symbol for every
 * icon, by the same id: frontend/test/icon-sets.test.ts holds them to that.
 */
const SPRITES = {
  default: '/assets/icons/sprite.svg?v=15',
  pixel: '/assets/icons/sprite-pixel.svg?v=1',
} as const;

export type IconSet = keyof typeof SPRITES;

let iconSet: IconSet = 'default';
const iconSetChanged = new Set<() => void>();

/**
 * Draws icons from this set: those drawn from now on, and those already on
 * the page, which change in place.
 */
export function setIconSet(set: IconSet): void {
  if (set === iconSet) return;
  iconSet = set;
  for (const redraw of iconSetChanged) redraw();
}

/**
 * The sprite address of an icon in the current set. An icon already drawn
 * follows a change of set while it is on the page, and catches up with one
 * made while it was off it, without its component drawing it again.
 */
class SpriteAddress extends AsyncDirective {
  private name = '';
  private drawn?: IconSet;

  private readonly redraw = () => {
    if (this.drawn !== iconSet) this.setValue(this.address());
  };

  private address(): string {
    this.drawn = iconSet;
    return `${SPRITES[iconSet]}#${this.name}`;
  }

  render(name: string): string {
    this.name = name;
    if (this.isConnected) iconSetChanged.add(this.redraw);
    return this.address();
  }

  protected override disconnected(): void {
    iconSetChanged.delete(this.redraw);
  }

  protected override reconnected(): void {
    iconSetChanged.add(this.redraw);
    this.redraw();
  }
}

const spriteAddress = directive(SpriteAddress);

export function renderIcon(name: string): TemplateResult {
  return html`
    <svg class="icon" style=${DIRECTIONAL_ICONS.has(name) ? 'scale: var(--ui-inline-direction, 1) 1' : nothing}>
      <use href=${spriteAddress(name)}></use>
    </svg>
  `;
}

export function getAvatarInitials(name: string, email: string): string {
  if (name) {
    const parts = name.split(' ');
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return name.substring(0, 2).toUpperCase();
  }
  if (email) return email.substring(0, 2).toUpperCase();
  return '??';
}

export function getAvatarColor(identifier: string): string {
  if (!identifier) return '#78909c';
  const colors = [
    '#ef5350', '#ec407a', '#ab47bc', '#7e57c2', '#5c6bc0', 
    '#42a5f5', '#29b6f6', '#26c6da', '#26a69a', '#66bb6a', 
    '#9ccc65', '#d4e157', '#ffca28', '#ffa726', '#ff7043', 
    '#8d6e63', '#78909c'
  ];
  let hash = 0;
  for (let i = 0; i < identifier.length; i++) {
    hash = identifier.charCodeAt(i) + ((hash << 5) - hash);
  }
  const index = Math.abs(hash) % colors.length;
  return colors[index];
}

/**
 * Whether this browser writes the time on a 12-hour clock.
 *
 * Asked of `Intl` with no locale, on purpose: every time alps writes is
 * formatted for the browser's own locale (`toLocaleTimeString(undefined, …)`),
 * which is the clock this reads. It need not be the clock of the interface's
 * language, which is the dictionary nearest the browser's languages rather
 * than the locale the browser formats in.
 */
export function detectBrowserHourFormat(): '12' | '24' {
  try {
    const format = new Intl.DateTimeFormat(undefined, { hour: 'numeric' });
    const cycle = format.resolvedOptions().hourCycle;
    if (cycle === 'h11' || cycle === 'h12') return '12';
    if (cycle === 'h23' || cycle === 'h24') return '24';
    // An engine that resolves no cycle: whether 13:00 keeps its 13.
    return format.format(new Date(2020, 0, 1, 13)).includes('13') ? '24' : '12';
  } catch {
    return '24';
  }
}

let browserHourFormat: '12' | '24' | null = null;

/**
 * The clock a time format setting stands for. `auto`, and no setting, is the
 * browser's, asked once per page: the message list asks for every row it
 * draws, and the answer does not change without a reload.
 */
export function resolveHourFormat(hourFormatStr?: string): '12' | '24' {
  if (hourFormatStr === '12' || hourFormatStr === '24') return hourFormatStr;
  return (browserHourFormat ??= detectBrowserHourFormat());
}

/** For tests: ask the browser again, as a reload does. */
export function forgetBrowserHourFormat(): void {
  browserHourFormat = null;
}

function formatTime(date: Date, hourFormatStr?: string): string {
  return date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hour12: resolveHourFormat(hourFormatStr) === '12' });
}

/**
 * The date formats a user can choose, each as its fields in order. `auto`, and
 * any other value, is the browser's own: its order and its separators.
 */
const DATE_FORMATS: Record<string, { order: DateField[]; separator: string }> = {
  'YYYY-MM-DD': { order: ['year', 'month', 'day'], separator: '-' },
  'MM/DD/YYYY': { order: ['month', 'day', 'year'], separator: '/' },
  'DD.MM.YYYY': { order: ['day', 'month', 'year'], separator: '.' },
};

export type DateField = 'year' | 'month' | 'day';

/** One of the formats above, or undefined for the browser's own. */
const chosenDateFormat = (dateFormatStr: string) =>
  Object.hasOwn(DATE_FORMATS, dateFormatStr) ? DATE_FORMATS[dateFormatStr] : undefined;

/** The browser's numeric date: `06/15/2022`, `15.06.2022`, `15. 06. 2022.` */
const BROWSER_DATE: Intl.DateTimeFormatOptions = { year: 'numeric', month: '2-digit', day: '2-digit' };

/**
 * The order a date format writes a date's fields in, for a form that asks for
 * them one by one. Under `auto` it is the browser's order.
 */
export function dateFieldOrder(dateFormatStr: string = 'auto'): DateField[] {
  const chosen = chosenDateFormat(dateFormatStr);
  if (chosen) return chosen.order;
  try {
    const order = new Intl.DateTimeFormat(undefined, BROWSER_DATE)
      .formatToParts(new Date(2000, 0, 31))
      .map((part) => part.type)
      .filter((type): type is DateField => type === 'year' || type === 'month' || type === 'day');
    if (order.length === 3) return order;
  } catch {
    // An engine without formatToParts: the order alps defaulted to before.
  }
  return DATE_FORMATS['YYYY-MM-DD'].order;
}

export function formatDateList(dateInput: string | Date, dateFormatStr: string = 'auto', hourFormatStr: string = 'auto'): string {
  if (!dateInput) return '';
  const date = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  const now = new Date();
  
  if (date.getDate() === now.getDate() && 
      date.getMonth() === now.getMonth() && 
      date.getFullYear() === now.getFullYear()) {
    return formatTime(date, hourFormatStr);
  }
  
  if (date.getFullYear() !== now.getFullYear()) {
    if (chosenDateFormat(dateFormatStr)) return formatDateOnly(date, dateFormatStr);
    return date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
  }
  
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

/**
 * A date without its time, in the date format.
 *
 * Asked for here rather than cut from formatFullDate: under `auto` several
 * locales write spaces inside the date itself (`15. 06. 2022.` in Croatian,
 * Czech and Slovak, `2022. 06. 15.` in Hungarian), so the date is not the
 * full form's first word.
 */
export function formatDateOnly(date: Date, dateFormatStr: string = 'auto'): string {
  const chosen = chosenDateFormat(dateFormatStr);
  if (!chosen) return date.toLocaleDateString(undefined, BROWSER_DATE);
  const fields: Record<DateField, string> = {
    year: String(date.getFullYear()),
    month: String(date.getMonth() + 1).padStart(2, '0'),
    day: String(date.getDate()).padStart(2, '0'),
  };
  return chosen.order.map((field) => fields[field]).join(chosen.separator);
}

export function formatFullDate(dateInput: string | Date, dateFormatStr: string = 'auto', hourFormatStr: string = 'auto'): string {
  if (!dateInput) return '';
  const date = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  return `${formatDateOnly(date, dateFormatStr)} ${formatTime(date, hourFormatStr)}`;
}

/**
 * A day of the year with no year to it, such as a birthday whose year the
 * card does not give: the date format without its year.
 */
export function formatDayMonth(month: number, day: number, dateFormatStr: string = 'auto'): string {
  const m = String(month).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  if (dateFormatStr === 'MM/DD/YYYY') return `${m}/${d}`;
  if (dateFormatStr === 'DD.MM.YYYY') return `${d}.${m}.`;
  if (dateFormatStr === 'YYYY-MM-DD') return `${m}-${d}`;
  // In a leap year, so that 29 February is a day.
  return new Date(2000, month - 1, day).toLocaleDateString(undefined, { month: '2-digit', day: '2-digit' });
}

/** The caption of each special folder, by its role. A \All folder has none:
 * the sidebar draws it under its own name. */
const ROLE_CAPTIONS: Partial<Record<MailboxRole, string>> = {
  inbox: 'folderList.inbox',
  drafts: 'folderList.drafts',
  sent: 'folderList.sent',
  archive: 'folderList.archive',
  junk: 'folderList.junk',
  trash: 'folderList.trash',
};

/**
 * A special folder's caption, by its role; null for a folder without one, and
 * for a second folder of a role, which the sidebar draws under its own name.
 * A junk folder whose own name is Spam keeps that word, as its row does, below
 * the top level too ([Gmail]/Spam).
 */
function roleCaption(name: string, i18nStore: I18nStore | undefined, mailboxes: any[]): string | null {
  const role = specialMailboxRole(name, mailboxes);
  const key = role === 'junk' && leafName(name, mailboxes) === FOLDER_SPAM ? 'folderList.spam' : role ? ROLE_CAPTIONS[role] : undefined;
  return (key && i18nStore?.t(key)) || null;
}

/** A folder's own name, its last level; see getMailboxLabel for the split. */
function leafName(name: string, mailboxes: any[]): string {
  const delimiter = mailboxDelimiter(name, mailboxes);
  const parts = delimiter ? name.split(delimiter) : name.split(/[.\/]/);
  return parts[parts.length - 1] || name;
}

/**
 * What a folder is CALLED on screen: in the header's search box, above the
 * list, and in what the list and the page say about it.
 *
 * A special folder is named by its ROLE, in the user's language, whatever the
 * server calls it ("Papierkorb", "[Gmail]/Sent Mail"). A folder without a role
 * keeps its own name, even one that spells a special folder's. This used to
 * read the name alone, so beside a \Trash called "Papierkorb" the user's own
 * folder called "Trash" was captioned as the Trash, while the sidebar drew it
 * as the ordinary folder it is and Delete filed mail into Papierkorb. Of two
 * folders with one role, only the one the sidebar draws as the special folder
 * is named by the role (specialMailboxName); the other keeps its own name, as
 * its row does. A junk folder that is literally called Spam keeps that word,
 * as its sidebar row does.
 *
 * `mailboxes` is the folder list the name belongs to; its entry gives both the
 * role and the delimiter. Before a list has loaded, a well-known English name
 * stands for its role, the same guess `mailboxRoleByName` makes.
 */
export function getMailboxLabel(name: string, i18nStore?: I18nStore, mailboxes: any[] = []): string {
  if (!name) return '';
  // Not a folder, so there is no name to split: the header and the caption
  // above the list read a bare `*` through a search across every folder.
  if (name === ALL_MAILBOXES) return i18nStore?.t('folderList.allFolders') || 'All Folders';
  const caption = roleCaption(name, i18nStore, mailboxes);
  if (caption) return caption;
  // Split on the delimiter the SERVER reported for this folder.
  //
  // This split on `[.\/]` unconditionally, which is a guess at two of the
  // several delimiters IMAP allows — and it is wrong in both directions. On a
  // `/`-delimited server a folder legitimately named "Invoices v1.2" was drawn
  // whole in the sidebar (which has always used `mb.Delimiter`) and truncated
  // to "2" in the header and the search placeholder: the same folder, two
  // different names, in the same app. The loose split stays as the fallback
  // for a name the list does not hold.
  return leafName(name, mailboxes);
}

/**
 * What a folder is called in a list of destinations, and in the toast that
 * says where mail went: a special folder by its role, as everywhere else, and
 * any other folder by its whole path. A flat list has no tree to tell
 * "Clients/Receipts" from "Vendors/Receipts", so the last level alone would
 * not do.
 */
export function getDestinationLabel(name: string, i18nStore?: I18nStore, mailboxes: any[] = []): string {
  return roleCaption(name, i18nStore, mailboxes) ?? name;
}

/**
 * Each unit's dictionary key, beside the English symbol a caller without a
 * store gets. The symbols are the dictionaries' because they differ by
 * language: French counts in octets ("768 Ko"), and Cyrillic Serbian writes
 * "КБ" where a Latin "KB" would stand out inside its text. The browser's own
 * unit formatting does not cover this: it prints "kB" in Serbian Cyrillic too.
 */
const SIZE_UNITS: [key: string, symbol: string][] = [
  ['sizeUnits.bytes', 'B'],
  ['sizeUnits.kilobytes', 'KB'],
  ['sizeUnits.megabytes', 'MB'],
  ['sizeUnits.gigabytes', 'GB'],
  ['sizeUnits.terabytes', 'TB'],
  ['sizeUnits.petabytes', 'PB'],
];

/**
 * A byte count as a short human string, in the units of the store's language.
 *
 * The unit list used to stop at `GB` and the index was used unclamped, so
 * anything at or above a terabyte read `1 undefined` — reachable on a quota
 * line, where TB mailboxes are ordinary. The same unchecked index produced
 * `NaN undefined` for a negative count and `512 undefined` for a fractional
 * one, because `Math.log` of those lands outside the array in both directions.
 *
 * The carry matters too: 1048575 B is `log`-wise still in the KB band, but
 * rounds to 1024 — printed as `1024 KB` rather than `1 MB`. Re-stepping after
 * the rounding is what keeps the mantissa under 1024.
 */
export function formatSize(bytes: number, i18nStore?: I18nStore): string {
  const unit = (i: number) => (i18nStore ? i18nStore.t(SIZE_UNITS[i][0]) : SIZE_UNITS[i][1]);
  if (!Number.isFinite(bytes) || bytes <= 0) return `0 ${unit(0)}`;
  const k = 1024;
  const raw = Math.floor(Math.log(bytes) / Math.log(k));
  let i = Math.min(Math.max(raw, 0), SIZE_UNITS.length - 1);
  let value = Math.round(bytes / Math.pow(k, i));
  if (value >= k && i < SIZE_UNITS.length - 1) {
    value = Math.round(value / k);
    i++;
  }
  return `${value} ${unit(i)}`;
}

export const freemailDomains = new Set([
  'gmail.com', 'yahoo.com', 'hotmail.com', 'outlook.com', 'icloud.com',
  'me.com', 'mac.com', 'aol.com', 'proton.me', 'protonmail.com',
  'live.com', 'msn.com', 'pm.me', 'yandex.ru', 'mail.ru',
  'gmx.de', 'web.de', 't-online.de', 'orange.fr', 'free.fr'
]);

export function getBimiAvatarUrl(domain: string): string {
  if (!domain) return '';
  const d = domain.toLowerCase();
  return !freemailDomains.has(d) ? `/bimi/avatar?domain=${encodeURIComponent(d)}` : '';
}

/**
 * The BIMI logo URL for one contact of one message, or '' when the message has
 * not earned a logo beside that contact.
 *
 * A BIMI logo is a trust mark, not decoration. It belongs only beside the From
 * address of a message the receiving server passed under DMARC
 * (`HasBimiPotential`, read from the receiver's own Authentication-Results).
 * Asking by domain alone drew a real brand's logo beside a forged From, and
 * beside any address of that brand named in To or Cc. A message with several
 * From addresses gets none: DMARC gives no verdict for it.
 */
/**
 * Whether bimiAvatarUrlFor could draw a logo for msg once its verdict is known:
 * a single From address, at a domain a logo is asked for at all. The message
 * list asks the mail server for verdicts only where the answer could change
 * what is drawn.
 */
export function mayShowBimiLogo(msg: any): boolean {
  const from = msg?.Envelope?.From;
  return Array.isArray(from) && from.length === 1 && !!from[0]?.Mailbox && getBimiAvatarUrl(from[0]?.Host || '') !== '';
}

export function bimiAvatarUrlFor(msg: any, contact: any): string {
  if (!msg?.HasBimiPotential) return '';
  const from = msg.Envelope?.From;
  if (!Array.isArray(from) || from.length !== 1) return '';
  const address = (c: any) => (c?.Mailbox && c?.Host ? `${c.Mailbox}@${c.Host}`.toLowerCase() : '');
  const sender = address(from[0]);
  if (!sender || sender !== address(contact)) return '';
  return getBimiAvatarUrl(from[0].Host);
}

/**
 * Calculates the absolute minimum width a flex container needs to display its inflexible contents.
 * It forces the container to 0 width, letting flex layout compress flexible items, 
 * and reads the scrollWidth of the remaining unshrinkable items.
 */
export function getFlexContainerMinWidth(container: HTMLElement): number {
  if (!container) return 0;
  const origWidth = container.style.width;
  container.style.width = '0px';
  const scrollW = container.scrollWidth;
  container.style.width = origWidth;
  return scrollW;
}
