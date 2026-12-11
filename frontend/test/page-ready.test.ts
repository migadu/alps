/**
 * Calendar, Tasks and Contacts say when their first data has landed.
 *
 * Each page was drawn as soon as its module ran, empty, and its data appeared
 * a round trip later: two on the calendar, which asked for its events only
 * once its list of calendars had answered. A page now says when its first
 * read has landed (`utils/page-ready`), and the shell keeps the page before it
 * on screen until then (app-root-page-hold.test.ts). A page the app loaded on
 * covers itself with the boot splash until then, as Mail and Contacts already
 * did.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '../../plugins/caldav/frontend/calendar-page';
import '../../plugins/caldav/frontend/tasks-page';
import '../../plugins/carddav/frontend/contacts-page';
import { calendarService } from '../../plugins/caldav/frontend/calendar-service';
import { tasksService } from '../../plugins/caldav/frontend/tasks-service';
import { contactsService } from '../../plugins/carddav/frontend/contacts-service';
import { endBoot, isBooting, resetBootForTests } from '../src/utils/boot-splash';
import { ARRIVING_ATTRIBUTE, PAGE_READY_EVENT, PAGE_SHOWN_EVENT } from '../src/utils/page-ready';
import { cleanup, mount, record, shadow, waitFor } from './helpers/dom';

type El = HTMLElement & Record<string, any>;

const i18nStore = { t: (key: string) => key, getLanguage: () => 'en' };
const settingsStore = Object.assign(new EventTarget(), {
  getState: () => ({ loginUsername: 'ada@example.test', densityMode: 'compact' }),
});

const WORK = { name: 'Work', description: '', path: '/cal/work/' };
const MEETING = {
  uid: 'meeting', summary: 'Meeting', start: '2026-09-10T09:00:00Z', end: '2026-09-10T10:00:00Z',
  path: '/cal/work/meeting.ics', calendarPath: '/cal/work/',
};
const REPORT = { uid: 'report', summary: 'Report', path: '/cal/work/report.ics', calendarPath: '/cal/work/', status: 'needs-action' };
const ADA = { path: '/book/ada.vcf', uid: 'ada', etag: 'v1', name: 'Ada Lovelace', categories: [] };

/** A read held open until the test answers it. */
interface Held {
  resolve: (value: any) => void;
  reject: (error: Error) => void;
}

function holding(reads: Held[]) {
  return () => new Promise<any>((resolve, reject) => { reads.push({ resolve, reject }); });
}

beforeEach(() => {
  endBoot();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  // What the pages read beside their lists: the storage meter, invitations.
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({})));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  resetBootForTests();
  history.replaceState(null, '', '#/');
});

/** The calendar page at `hash`, its list of calendars held open. */
async function calendarPage(hash = '#/calendar/month/2026-09') {
  const reads: Held[] = [];
  vi.spyOn(calendarService, 'fetchCalendars').mockImplementation(holding(reads));
  vi.spyOn(calendarService, 'fetchEvents').mockResolvedValue({ events: [MEETING] });
  vi.spyOn(tasksService, 'fetchTasks').mockResolvedValue({ tasks: [], calendars: [], failedCalendars: 0 });
  history.replaceState(null, '', hash);
  const el = await mount<El>('calendar-page', { i18nStore });
  await waitFor(() => reads.length === 1, 'the calendar read');
  return { el, first: reads[0], reads };
}

interface Subject {
  name: string;
  /** Mounts the page with its first read held open; `reads` gains each later one. */
  open: () => Promise<{ el: El; first: Held; reads: Held[] }>;
  /** The data the first read's answer gives. */
  answer: unknown;
  /** Whether that answer is in the page. */
  drawn: (el: El) => boolean;
  /** Starts another read. */
  readAgain: (el: El) => Promise<unknown>;
}

const subjects: Subject[] = [
  {
    name: 'calendar-page',
    open: () => calendarPage(),
    answer: { calendars: [WORK] },
    drawn: el => el.events.some((event: any) => event.uid === MEETING.uid),
    readAgain: el => el.fetchData(),
  },
  {
    name: 'tasks-page',
    async open() {
      const reads: Held[] = [];
      vi.spyOn(tasksService, 'fetchTasks').mockImplementation(holding(reads));
      history.replaceState(null, '', '#/tasks');
      const el = await mount<El>('tasks-page', { i18nStore });
      await waitFor(() => reads.length === 1, 'the task read');
      return { el, first: reads[0], reads };
    },
    answer: { tasks: [REPORT], calendars: [WORK], failedCalendars: 0 },
    drawn: el => el.tasks.some((task: any) => task.uid === REPORT.uid),
    readAgain: el => el.fetchTasks(),
  },
  {
    name: 'contacts-page',
    async open() {
      const reads: Held[] = [];
      vi.spyOn(contactsService, 'fetchContacts').mockImplementation(holding(reads));
      history.replaceState(null, '', '#/contacts/all');
      const el = await mount<El>('contacts-page', { i18nStore, settingsStore });
      await waitFor(() => reads.length === 1, 'the contact read');
      return { el, first: reads[0], reads };
    },
    answer: { contacts: [ADA] },
    drawn: el => el.contacts.some((contact: any) => contact.uid === ADA.uid),
    readAgain: el => el.fetchContacts(),
  },
];

describe.each(subjects)('$name', (subject) => {
  it('is ready once its first read has landed and been drawn, and not before', async () => {
    const { el, first } = await subject.open();
    const pending: boolean[] = [];
    el.addEventListener(PAGE_READY_EVENT, () => pending.push(el.isUpdatePending));
    expect(el.pageReady).toBe(false);

    first.resolve(subject.answer);
    await waitFor(() => pending.length === 1, 'the page to say it is ready');

    expect(el.pageReady).toBe(true);
    expect(subject.drawn(el)).toBe(true);
    // Said after the render that drew the answer.
    expect(pending).toEqual([false]);
  });

  it('is ready when its first read fails, to show what it says', async () => {
    const { el, first } = await subject.open();
    const ready = record(el, PAGE_READY_EVENT);

    first.reject(new Error('offline'));
    await waitFor(() => ready.length === 1, 'the page to say it is ready');

    expect(el.pageReady).toBe(true);
  });

  it('says so once', async () => {
    const { el, first, reads } = await subject.open();
    const ready = record(el, PAGE_READY_EVENT);
    first.resolve(subject.answer);
    await waitFor(() => ready.length === 1, 'the first read');

    const again = subject.readAgain(el);
    await waitFor(() => reads.length === 2, 'the second read');
    reads[1].resolve(subject.answer);
    await again;
    await el.updateComplete;

    expect(ready).toHaveLength(1);
  });
});

describe.each(subjects.filter(subject => subject.name !== 'contacts-page'))('$name, loaded by the boot', (subject) => {
  // Contacts' splash has tests of its own (contacts-page-return.test.ts and boot-splash.spec.ts).
  it('covers itself with the splash until its first read lands, and ends the boot', async () => {
    resetBootForTests();
    const { el, first } = await subject.open();
    expect(shadow(el, 'alps-initial-loader').hasAttribute('hidden')).toBe(false);

    first.resolve(subject.answer);
    await waitFor(() => shadow(el, 'alps-initial-loader').hasAttribute('hidden'), 'the splash to lift');

    expect(subject.drawn(el)).toBe(true);
    expect(isBooting()).toBe(false);
  });

  it('draws no splash when the app is already up', async () => {
    const { el } = await subject.open();
    expect(shadow(el, 'alps-initial-loader').hasAttribute('hidden')).toBe(true);
  });
});

describe('calendar-page, reached by a link to one of its calendars', () => {
  // The page focuses the calendar the link names. Out of sight, behind the
  // page it replaces, it cannot take focus, and the focus was lost.
  it('is ready before it focuses the calendar, and focuses it once shown', async () => {
    const { el, first } = await calendarPage(`#/calendar/month/2026-09?cal=${encodeURIComponent(WORK.path)}`);
    // What the shell does to a page it draws out of sight (app-root's `place`).
    el.setAttribute(ARRIVING_ATTRIBUTE, '');
    const focused = () => (el.shadowRoot!.activeElement as HTMLElement | null)?.dataset.calendarPath;

    first.resolve({ calendars: [WORK] });
    await waitFor(() => el.pageReady, 'the page to be ready');
    await el.updateComplete;
    expect(focused()).toBeUndefined();

    el.removeAttribute(ARRIVING_ATTRIBUTE);
    el.dispatchEvent(new Event(PAGE_SHOWN_EVENT));
    await waitFor(() => focused() === WORK.path, 'the linked calendar to take focus');
  });
});
