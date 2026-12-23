/**
 * Calendar date logic: the week's first day, month grids, which day an event
 * belongs to, and where a timed event sits in the day.
 *
 * Most of what went wrong here depended on the time zone — a skipped midnight
 * in Santiago, a spring-forward Sunday in New York, an all-day event read as
 * UTC midnight west of Greenwich — so the tests set the zone rather than
 * inheriting the machine's.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, mount, record, shadow, shadowAll, update } from './helpers/dom';
import { I18nStore } from '../src/store/i18n-store';
import { getCalendarColor, isAllDayEvent, weekStart, type EventData } from '../../plugins/caldav/frontend/calendar-service';
import '../../plugins/caldav/frontend/calendar-month-view';
import '../../plugins/caldav/frontend/calendar-mini-month';
import '../../plugins/caldav/frontend/calendar-time-grid';
import '../../plugins/caldav/frontend/calendar-week-view';
import '../../plugins/caldav/frontend/calendar-list-view';

const originalZone = process.env.TZ;
const inZone = (zone: string) => {
  process.env.TZ = zone;
};

afterEach(() => {
  process.env.TZ = originalZone;
  vi.useRealTimers();
  cleanup();
});

const event = (over: Partial<EventData>): EventData => ({
  uid: 'u', summary: 'Event', start: '', end: '', path: '/cal/u.ics', calendarPath: '/cal/', ...over,
});

const i18n = new I18nStore();
const dayNumber = (cell: Element) => cell.querySelector('.date-number, .day-num')?.textContent?.trim();

describe('ISO week numbers', () => {
  for (const firstDay of [0, 1]) {
    it(`labels weeks across New Year with week start ${firstDay}`, async () => {
      inZone('America/Santiago');
      const props = { i18nStore: i18n, date: new Date(2021, 0, 1), weekStart: firstDay };
      const month = await mount('calendar-month-view', props);
      const numbers = (el: HTMLElement) => shadowAll<HTMLElement>(el, 'calendar-week-number')
        .map(child => shadow(child, '.week-number-value').textContent?.trim());
      expect(numbers(month)).toEqual(firstDay === 0 ? ['53', '1', '2', '3', '4', '5'] : ['53', '1', '2', '3', '4']);

      const week = await mount('calendar-week-view', props);
      const grid = shadow(week, 'calendar-time-grid');
      expect(numbers(grid)).toEqual(['53']);
      const weekNumber = shadow<HTMLElement>(grid, 'calendar-week-number');
      expect(shadow(weekNumber, '.week-number-label').textContent?.trim()).toBe('Week 53');
    });
  }
});

describe('calendar helpers', () => {
  it('starts every week on its Monday at midnight, Sundays included', () => {
    inZone('Europe/Belgrade');
    for (let day = 2; day <= 8; day++) {
      const start = weekStart(new Date(2024, 8, day, 15, 30));
      expect([start.getFullYear(), start.getMonth(), start.getDate(), start.getHours()], `September ${day}`).toEqual([2024, 8, 2, 0]);
    }
    const sunday = weekStart(new Date(2024, 8, 1, 9));
    expect([sunday.getMonth(), sunday.getDate()]).toEqual([7, 26]);
  });

  it('starts every week on its Sunday at midnight when firstDayOfWeek is 0', () => {
    inZone('Europe/Belgrade');
    for (let day = 1; day <= 7; day++) {
      const start = weekStart(new Date(2024, 8, day, 15, 30), 0);
      expect([start.getFullYear(), start.getMonth(), start.getDate(), start.getHours()], `September ${day}`).toEqual([2024, 8, 1, 0]);
    }
    const saturday = weekStart(new Date(2024, 7, 31, 9), 0);
    expect([saturday.getMonth(), saturday.getDate()]).toEqual([7, 25]);
  });

  it('does not move the date it is given', () => {
    const date = new Date(2024, 8, 8, 12);
    weekStart(date);
    expect(date.getDate()).toBe(8);
  });

  it('calls an event all-day only when the server says so', () => {
    expect(isAllDayEvent({ allDay: true })).toBe(true);
    expect(isAllDayEvent({ allDay: false })).toBe(false);
    expect(isAllDayEvent({})).toBe(false);
  });

  it('gives a calendar the same colour every time', () => {
    expect(getCalendarColor('/calendars/work/')).toBe(getCalendarColor('/calendars/work/'));
    expect(getCalendarColor('/calendars/work/')).toMatch(/^#[0-9a-f]{6}$/);
  });
});

describe('month view', () => {
  const monthView = (date: Date, events: EventData[] = []) => mount('calendar-month-view', { date, events, i18nStore: i18n });
  const cells = (el: HTMLElement) => shadowAll(el, '.month-cell');
  const inMonth = (el: HTMLElement) => cells(el).filter((c) => !c.classList.contains('other-month'));
  const withEvents = (el: HTMLElement) => inMonth(el).filter((c) => c.querySelector('.event-chip')).map(dayNumber);

  it('lays out whole Monday-first weeks around the month', async () => {
    inZone('Europe/Belgrade');
    const february = await monthView(new Date(2021, 1, 10));
    expect(cells(february)).toHaveLength(28);
    expect(dayNumber(cells(february)[0])).toBe('1');

    const september = await monthView(new Date(2024, 8, 10));
    expect(cells(september)).toHaveLength(42);
    expect(cells(september).slice(0, 6).map(dayNumber)).toEqual(['26', '27', '28', '29', '30', '31']);
    expect(dayNumber(cells(september)[6])).toBe('1');
    const mondayHeaders = shadowAll(september, '.month-header-cell').map((h) => h.textContent?.trim());
    expect(mondayHeaders).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);
  });

  it('lays out Sunday-first weeks when configured', async () => {
    inZone('Europe/Belgrade');
    // September 1, 2024 was a Sunday
    const el = await mount('calendar-month-view', { date: new Date(2024, 8, 10), weekStart: 0, i18nStore: i18n });
    expect(cells(el)).toHaveLength(35);
    expect(dayNumber(cells(el)[0])).toBe('1');
    const sundayHeaders = shadowAll(el, '.month-header-cell').map((h) => h.textContent?.trim());
    expect(sundayHeaders).toEqual(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']);
  });

  it('keeps every day of the month where the clocks skip midnight', async () => {
    // Santiago moved to summer time at 00:00 on 8 September 2024.
    inZone('America/Santiago');
    const el = await monthView(new Date(2024, 8, 10));
    expect(inMonth(el).map(dayNumber)).toEqual(Array.from({ length: 30 }, (_, i) => String(i + 1)));
  });

  it('still highlights today after a skipped midnight', async () => {
    inZone('America/Santiago');
    vi.useFakeTimers({ now: new Date(2024, 8, 20, 12) });
    const el = await monthView(new Date(2024, 8, 20));
    expect(shadowAll(el, '.date-number.today').map((n) => n.textContent?.trim())).toEqual(['20']);
  });

  it('puts an all-day event on its own date west of UTC', async () => {
    inZone('America/New_York');
    const el = await monthView(new Date(2024, 8, 10), [
      event({ allDay: true, start: '2024-09-08T00:00:00Z', end: '2024-09-09T00:00:00Z' }),
    ]);
    expect(withEvents(el)).toEqual(['8']);
  });

  it('shows a timed event on every day it touches, but not on a day it merely ends at midnight', async () => {
    inZone('Europe/Belgrade');
    const el = await monthView(new Date(2024, 8, 10), [
      event({ uid: 'a', start: '2024-09-03T22:00:00', end: '2024-09-04T00:00:00' }),
      event({ uid: 'b', start: '2024-09-10T22:00:00', end: '2024-09-12T02:00:00' }),
    ]);
    expect(withEvents(el)).toEqual(['3', '10', '11', '12']);
  });

  it('shows four events in a cell and counts the rest', async () => {
    inZone('Europe/Belgrade');
    const busy = Array.from({ length: 6 }, (_, i) => event({ uid: String(i), start: `2024-09-15T0${i}:00:00`, end: `2024-09-15T0${i}:30:00` }));
    const el = await monthView(new Date(2024, 8, 10), busy);
    const cell = inMonth(el).find((c) => dayNumber(c) === '15')!;
    expect(cell.querySelectorAll('.event-chip')).toHaveLength(4);
    expect(cell.textContent).toContain(i18n.t('calendar.moreEvents', { count: 2 }));
  });

  it('offers an all-day event from a day cell', async () => {
    inZone('Europe/Belgrade');
    const el = await monthView(new Date(2024, 8, 10));
    const created = record<CustomEvent>(el, 'create-event');
    (inMonth(el).find((c) => dayNumber(c) === '15') as HTMLElement).click();
    expect(created).toHaveLength(1);
    expect(created[0].detail.allDay).toBe(true);
    expect(created[0].detail.date.getDate()).toBe(15);
  });
});

describe('mini month', () => {
  it('counts its cells the same way, marks event days and weekends, and reports a pick', async () => {
    inZone('America/Santiago');
    const el = await mount('calendar-mini-month', {
      year: 2024, month: 8, i18nStore: i18n,
      events: [event({ allDay: true, start: '2024-09-18T00:00:00Z', end: '2024-09-19T00:00:00Z' })],
    });
    const days = shadowAll(el, '.mini-day');
    expect(days).toHaveLength(42);
    const current = days.filter((d) => !d.classList.contains('other-month'));
    expect(current.map(dayNumber)).toEqual(Array.from({ length: 30 }, (_, i) => String(i + 1)));
    expect(current.filter((d) => d.classList.contains('has-event')).map(dayNumber)).toEqual(['18']);
    expect(current.filter((d) => d.classList.contains('weekend')).map(dayNumber).slice(0, 2)).toEqual(['1', '7']);

    const picked = record<CustomEvent>(el, 'date-selected');
    (current[4] as HTMLElement).click();
    expect(picked[0].detail.date.getDate()).toBe(5);
  });

  it('lays out Sunday-first weeks and narrow headers when configured', async () => {
    inZone('Europe/Belgrade');
    const el = await mount('calendar-mini-month', {
      year: 2024, month: 8, weekStart: 0, i18nStore: i18n,
    });
    const days = shadowAll(el, '.mini-day');
    expect(days).toHaveLength(35);
    expect(dayNumber(days[0])).toBe('1');
    const headers = shadowAll(el, '.mini-day-name').map((h) => h.textContent?.trim());
    expect(headers).toEqual(['S', 'M', 'T', 'W', 'T', 'F', 'S']);
  });
});

describe('time grid', () => {
  const grid = (days: Date[], events: EventData[]) => mount('calendar-time-grid', { days, events, i18nStore: i18n });
  const placement = (popup: HTMLElement) => ({
    top: parseFloat(popup.style.getPropertyValue('--event-top')),
    height: parseFloat(popup.style.getPropertyValue('--event-height')),
  });

  it('sizes a timed event by the wall clock on a spring-forward day', async () => {
    // 01:00 to 04:00 on 10 March 2024 in New York is two real hours and three on the clock.
    inZone('America/New_York');
    const el = await grid([new Date(2024, 2, 10)], [event({ start: '2024-03-10T01:00:00', end: '2024-03-10T04:00:00' })]);
    expect(shadowAll(el, '.time-event-place').map(placement)).toEqual([{ top: 48, height: 144 }]);
  });

  it('clips an event that crosses midnight to each day it is on', async () => {
    inZone('Europe/Belgrade');
    const el = await grid([new Date(2024, 8, 10), new Date(2024, 8, 11)], [event({ start: '2024-09-10T23:00:00', end: '2024-09-11T01:00:00' })]);
    const [first, second] = shadowAll(el, '.time-column').map((col) => placement(col.querySelector<HTMLElement>('.time-event-place')!));
    expect(first).toEqual({ top: 23 * 48, height: 48 });
    expect(second).toEqual({ top: 0, height: 48 });
  });

  it('runs an event that ends at midnight to the foot of the day', async () => {
    inZone('Europe/Belgrade');
    const el = await grid([new Date(2024, 8, 10)], [event({ start: '2024-09-10T22:00:00', end: '2024-09-11T00:00:00' })]);
    expect(shadowAll(el, '.time-event-place').map(placement)).toEqual([{ top: 22 * 48, height: 96 }]);
  });

  it('starts an event from the day before at the head of a day whose midnight the clocks skip', async () => {
    // Santiago's 8 September 2024 began at 01:00.
    inZone('America/Santiago');
    const el = await grid([new Date(2024, 8, 8)], [event({ start: '2024-09-07T22:00:00', end: '2024-09-08T02:00:00' })]);
    expect(shadowAll(el, '.time-event-place').map(placement)).toEqual([{ top: 0, height: 96 }]);
  });

  it('sizes an event inside the hour a fall-back night repeats by its real length', async () => {
    // Belgrade's clocks went from 03:00 back to 02:00 on 27 October 2024:
    // 02:30 summer time to 02:15 winter time is three quarters of an hour.
    inZone('Europe/Belgrade');
    const el = await grid([new Date(2024, 9, 27)], [event({ start: '2024-10-27T00:30:00Z', end: '2024-10-27T01:15:00Z' })]);
    expect(shadowAll(el, '.time-event-place').map(placement)).toEqual([{ top: 2.5 * 48, height: 36 }]);
  });

  it('keeps a very short event visible', async () => {
    inZone('Europe/Belgrade');
    const el = await grid([new Date(2024, 8, 10)], [event({ start: '2024-09-10T10:00:00', end: '2024-09-10T10:05:00' })]);
    expect(placement(shadowAll(el, '.time-event-place')[0]).height).toBe(20);
  });

  it('places overlapping timed events side by side while giving solo events the full width', async () => {
    inZone('Europe/Belgrade');
    const el = await grid([new Date(2024, 8, 10)], [
      event({ uid: 'a', summary: 'Long', start: '2024-09-10T09:00:00', end: '2024-09-10T11:00:00' }),
      event({ uid: 'b', summary: 'Mid', start: '2024-09-10T09:30:00', end: '2024-09-10T10:00:00' }),
      event({ uid: 'c', summary: 'Late', start: '2024-09-10T10:00:00', end: '2024-09-10T11:30:00' }),
      event({ uid: 'solo', summary: 'Solo', start: '2024-09-10T14:00:00', end: '2024-09-10T15:00:00' }),
      event({ uid: 's1', summary: 'Short 1', start: '2024-09-10T16:00:00', end: '2024-09-10T16:05:00' }),
      event({ uid: 's2', summary: 'Short 2', start: '2024-09-10T16:10:00', end: '2024-09-10T16:15:00' }),
    ]);
    const columns = Object.fromEntries(shadowAll(el, '.time-event-place').map((popup) => {
      const style = popup.getAttribute('style') || '';
      const start = /--event-start:\s*([\d.]+)%/.exec(style)?.[1];
      const width = /--event-width:\s*([\d.]+)%/.exec(style)?.[1];
      return [popup.querySelector('.time-event-title')?.textContent?.trim(), [start, width]];
    }));
    expect(columns).toEqual({
      'Long': ['0', '50'],
      'Mid': ['50', '50'],
      'Late': ['50', '50'],
      'Solo': ['0', '100'],
      'Short 1': ['0', '50'],
      'Short 2': ['50', '50'],
    });
  });

  it('keeps all-day events out of the hour columns', async () => {
    inZone('Europe/Belgrade');
    const el = await grid([new Date(2024, 8, 10)], [event({ allDay: true, start: '2024-09-10T00:00:00Z', end: '2024-09-11T00:00:00Z' })]);
    expect(shadowAll(el, '.time-event-place')).toHaveLength(0);
  });

  it('asks for a timed event from an hour, even the midnight row', async () => {
    inZone('Europe/Belgrade');
    const el = await grid([new Date(2024, 8, 10)], []);
    const created = record<CustomEvent>(el, 'create-event');
    const column = shadowAll(el, '.time-column')[0];
    column.dispatchEvent(new MouseEvent('click', { clientY: 10, bubbles: true }));
    column.dispatchEvent(new MouseEvent('click', { clientY: 100, bubbles: true }));
    expect(created.map((e) => [e.detail.allDay, e.detail.hour])).toEqual([[false, 0], [false, 2]]);
  });

  it('keeps scroll position on same-day updates and resets when moving to a date without today', async () => {
    inZone('UTC');
    vi.useFakeTimers({ now: new Date('2024-09-10T15:30:00Z') });
    const el = await grid([new Date(2024, 8, 10)], []) as HTMLElement & { days: Date[]; events: EventData[]; updateComplete: Promise<boolean> };
    const scroll = shadow<HTMLElement>(el, '.time-grid-scroll');
    scroll.scrollTop = 120;

    // Refreshing the same date keeps the user's scroll position.
    el.days = [new Date(2024, 8, 10)];
    el.events = [event({ start: '2024-09-10T09:00:00Z', end: '2024-09-10T10:00:00Z' })];
    await el.updateComplete;
    expect(scroll.scrollTop).toBe(120);

    // Moving to a date range that does not include today resets to the top.
    el.days = [new Date(2024, 8, 3)];
    await el.updateComplete;
    expect(scroll.scrollTop).toBe(0);
  });
});

describe('week view', () => {
  it('lays out 7 days starting from Sunday when weekStart is 0', async () => {
    inZone('Europe/Belgrade');
    const el = await mount('calendar-week-view', {
      date: new Date(2024, 8, 4), // Wednesday Sept 4, 2024
      weekStart: 0,
      i18nStore: i18n,
    });
    const timeGrid = shadow<HTMLElement>(el, 'calendar-time-grid');
    await (timeGrid as any).updateComplete;
    const dayHeaders = shadowAll(timeGrid, '.time-grid-day-header');
    expect(dayHeaders).toHaveLength(7);
    const dayNames = dayHeaders.map((h) => h.querySelector('.time-grid-day-name')?.textContent?.trim());
    const dayNums = dayHeaders.map((h) => h.querySelector('.time-grid-day-number')?.textContent?.trim());
    expect(dayNames).toEqual(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']);
    expect(dayNums).toEqual(['1', '2', '3', '4', '5', '6', '7']);
  });

  const columns = async (date: Date, weekStart: number) => {
    const el = await mount('calendar-week-view', { date, weekStart, i18nStore: i18n });
    return (shadow<HTMLElement>(el, 'calendar-time-grid') as unknown as { days: Date[] }).days;
  };

  it('starts each column at its own midnight in the week the clocks skip one', async () => {
    // Santiago moved to summer time at 00:00 on Sunday 8 September 2024.
    inZone('America/Santiago');
    const fromMonday = await columns(new Date(2024, 8, 4), 1);
    expect(fromMonday.map((d) => d.getDate())).toEqual([2, 3, 4, 5, 6, 7, 8]);
    expect(fromMonday.slice(0, 6).map((d) => d.getHours())).toEqual([0, 0, 0, 0, 0, 0]);

    // The transition Sunday opens the week: it is the one column with no
    // midnight, and the six after it must not take its 01:00.
    const fromSunday = await columns(new Date(2024, 8, 10), 0);
    expect(fromSunday.map((d) => d.getDate())).toEqual([8, 9, 10, 11, 12, 13, 14]);
    expect(fromSunday.slice(1).map((d) => d.getHours())).toEqual([0, 0, 0, 0, 0, 0]);

    const next = await columns(new Date(2024, 8, 11), 1);
    expect(next.map((d) => d.getHours())).toEqual([0, 0, 0, 0, 0, 0, 0]);
  });
});

describe('list view', () => {
  it('lists an all-day event under its own date west of UTC, labelled all day', async () => {
    inZone('America/New_York');
    const el = await mount('calendar-list-view', {
      i18nStore: i18n,
      events: [event({ allDay: true, start: '2024-09-08T00:00:00Z', end: '2024-09-09T00:00:00Z' })],
    });
    expect(shadowAll(el, '.date-day').map((d) => d.textContent?.trim())).toEqual(['8']);
    expect(shadowAll(el, '.date-time')[0].textContent?.trim()).toBe(i18n.t('calendar.allDay'));
  });

  it('sorts events by start, and says when there are none', async () => {
    inZone('Europe/Belgrade');
    const el = await mount('calendar-list-view', {
      i18nStore: i18n,
      events: [
        event({ uid: 'b', summary: 'Later', start: '2024-09-12T10:00:00', end: '2024-09-12T11:00:00' }),
        event({ uid: 'a', summary: 'Sooner', start: '2024-09-02T10:00:00', end: '2024-09-02T11:00:00' }),
      ],
    });
    expect(shadowAll(el, '.event-title').map((t) => t.textContent?.trim())).toEqual(['Sooner', 'Later']);
    const empty = await mount('calendar-list-view', { i18nStore: i18n, events: [] });
    expect(shadowAll(empty, '.no-results')[0].textContent?.trim()).toBe(i18n.t('calendar.noResults'));
  });
});

describe('declined invitations', () => {
  const declined = (over: Partial<EventData>) => event({ summary: 'Declined', role: 'attendee', status: 'declined', ...over });
  const accepted = (over: Partial<EventData>) => event({ summary: 'Accepted', role: 'attendee', status: 'accepted', ...over });
  const marked = (els: Element[], titleSelector?: string) => Object.fromEntries(els.map((e) => [
    (titleSelector ? e.querySelector(titleSelector) : e)?.textContent?.trim(),
    e.classList.contains('declined'),
  ]));

  it('stay in view in every calendar view, but read as not happening', async () => {
    inZone('Europe/Belgrade');
    const timed = [
      declined({ uid: 'd', start: '2024-09-10T10:00:00', end: '2024-09-10T11:00:00' }),
      accepted({ uid: 'a', start: '2024-09-10T12:00:00', end: '2024-09-10T13:00:00' }),
    ];
    const allDay = [
      declined({ uid: 'dd', summary: 'Declined day', allDay: true, start: '2024-09-10T00:00:00Z', end: '2024-09-11T00:00:00Z' }),
      accepted({ uid: 'ad', summary: 'Accepted day', allDay: true, start: '2024-09-10T00:00:00Z', end: '2024-09-11T00:00:00Z' }),
    ];

    const month = await mount('calendar-month-view', { date: new Date(2024, 8, 10), events: [...timed, ...allDay], i18nStore: i18n });
    expect(marked(shadowAll(month, '.event-chip'), '.event-chip-title')).toEqual({ 'Declined': true, 'Accepted': false, 'Declined day': true, 'Accepted day': false });

    const grid = await mount('calendar-time-grid', { days: [new Date(2024, 8, 10)], events: [...timed, ...allDay], i18nStore: i18n });
    expect(marked(shadowAll(grid, '.time-event'), '.time-event-title')).toEqual({ 'Declined': true, 'Accepted': false });
    expect(marked(shadowAll(grid, '.event-chip'))).toEqual({ 'Declined day': true, 'Accepted day': false });

    const list = await mount('calendar-list-view', { events: timed, i18nStore: i18n });
    expect(shadowAll(list, '.event-item').map((e) => [e.querySelector('.event-title')?.textContent?.trim(), e.classList.contains('declined')]))
      .toEqual([['Declined', true], ['Accepted', false]]);
  });
});

describe('keyboard event preview triggers', () => {
  it('renders month, all-day, and timed event triggers as native buttons', async () => {
    inZone('UTC');
    const timed = event({ uid: 't', summary: 'Standup', start: '2024-09-10T09:00:00Z', end: '2024-09-10T10:00:00Z' });
    const allDay = event({ uid: 'a', summary: 'Holiday', allDay: true, start: '2024-09-10T00:00:00Z', end: '2024-09-11T00:00:00Z' });

    const month = await mount('calendar-month-view', { date: new Date(2024, 8, 10), events: [timed, allDay], i18nStore: i18n });
    const monthChips = shadowAll(month, '.event-chip');
    expect(monthChips.length).toBe(2);
    expect(monthChips.every((el) => el.tagName === 'BUTTON' && el.getAttribute('type') === 'button')).toBe(true);

    const grid = await mount('calendar-time-grid', { days: [new Date(2024, 8, 10)], events: [timed, allDay], i18nStore: i18n });
    const allDayChip = shadowAll(grid, '.event-chip')[0];
    const timedBlock = shadowAll(grid, '.time-event')[0];
    expect(allDayChip.tagName).toBe('BUTTON');
    expect(allDayChip.getAttribute('type')).toBe('button');
    expect(timedBlock.tagName).toBe('BUTTON');
    expect(timedBlock.getAttribute('type')).toBe('button');
    expect(timedBlock.querySelector('div')).toBeNull();
  });
});

describe('keyboard grid event creation', () => {
  it('offers button targets on month days, all-day cells, and roving time slots', async () => {
    inZone('UTC');
    const month = await mount('calendar-month-view', { date: new Date(2024, 8, 10), events: [], i18nStore: i18n });
    const monthCreated: Array<{ date: Date; allDay: boolean }> = [];
    month.addEventListener('create-event', (e: Event) => monthCreated.push((e as CustomEvent).detail));
    const dateBtn = shadowAll(month, 'button.date-number').find((el) => el.textContent?.trim() === '16') as HTMLButtonElement | undefined;
    expect(dateBtn).toBeDefined();
    dateBtn!.click();
    expect(monthCreated).toHaveLength(1);
    expect(monthCreated[0].allDay).toBe(true);
    expect(monthCreated[0].date.getDate()).toBe(16);

    const grid = await mount('calendar-time-grid', {
      days: [new Date(2024, 8, 15), new Date(2024, 8, 16)],
      events: [],
      i18nStore: i18n,
    });
    const gridCreated: Array<{ date: Date; allDay: boolean; hour?: number }> = [];
    grid.addEventListener('create-event', (e: Event) => gridCreated.push((e as CustomEvent).detail));
    const allDayButtons = shadowAll(grid, 'button.all-day-create') as HTMLButtonElement[];
    expect(allDayButtons).toHaveLength(2);
    allDayButtons[1].click();
    expect(gridCreated[0].allDay).toBe(true);
    expect(gridCreated[0].date.getDate()).toBe(16);

    const tabStops = shadowAll(grid, 'button.time-slot-button[tabindex="0"]');
    expect(tabStops).toHaveLength(1);
    const slot = shadowAll(grid, 'button.time-slot-button[data-slot="1-9"]')[0] as HTMLButtonElement;
    expect(slot).toBeDefined();
    slot.click();
    expect(gridCreated[1].allDay).toBe(false);
    expect(gridCreated[1].date.getDate()).toBe(16);
    expect(gridCreated[1].hour).toBe(9);
  });
});

it('shows a labelled cue for tentative, unanswered and cancelled events in the grids and list', async () => {
  inZone('Europe/Belgrade');
  const day = new Date(2024, 8, 10);
  const base = { start: '2024-09-10T10:00:00', end: '2024-09-10T11:00:00' };
  const events = [
    event({ ...base, summary: 'Pending', role: 'attendee', status: 'needs-action' }),
    event({ ...base, summary: 'Maybe', role: 'attendee', status: 'tentative' }),
    event({ ...base, summary: 'Cancelled', eventState: 'cancelled' } as Partial<EventData>),
    event({ ...base, summary: 'Personal' }),
  ];
  const month = await mount('calendar-month-view', { date: day, events, i18nStore: i18n });
  const grid = await mount('calendar-time-grid', { days: [day], events, i18nStore: i18n });
  const list = await mount('calendar-list-view', { events, i18nStore: i18n });
  const expected = ['Not answered', 'Maybe', 'Cancelled'];
  for (const view of [month, grid, list]) {
    const labels = shadowAll<HTMLElement>(view, 'calendar-event-state').flatMap(marker => {
      const label = marker.shadowRoot?.querySelector('[aria-label]')?.getAttribute('aria-label');
      return label ? [label] : [];
    });
    expect(labels).toEqual(expected);
  }
});

it('opens a month day\'s overflow in place, with every event of the day', async () => {
  inZone('UTC');
  const day = new Date(2024, 8, 10);
  const events = [
    ...Array.from({ length: 5 }, (_, i) => event({
      uid: `t${i}`, summary: `Timed ${i + 1}`,
      start: `2024-09-10T${String(9 + i).padStart(2, '0')}:00:00Z`, end: `2024-09-10T${String(9 + i).padStart(2, '0')}:30:00Z`,
    })),
    event({ uid: 'all', summary: 'All day', start: '2024-09-10', end: '2024-09-11', allDay: true }),
  ];
  const month = await mount('calendar-month-view', { date: day, events, i18nStore: i18n });
  const agenda = record<CustomEvent<{ date: Date }>>(month, 'show-day-events');
  const created = record(month, 'create-event');
  const opened = record<CustomEvent<{ event: EventData }>>(month, 'open-event');
  const popup = shadow<HTMLElement & { openState: boolean; updateComplete: Promise<unknown> }>(month, 'alps-popup.day-events');
  const more = shadow<HTMLButtonElement>(month, 'button.more-events');
  expect(more.textContent?.trim()).toBe('+2 more');
  expect(more.getAttribute('slot')).toBe('trigger');

  more.click();
  await popup.updateComplete;
  expect(popup.openState).toBe(true);
  expect(more.getAttribute('aria-expanded')).toBe('true');
  // The month stays: nothing asks for Agenda, and the day under the list adds no event.
  expect(agenda).toHaveLength(0);
  expect(created).toHaveLength(0);

  const list = shadow(month, '.day-popover');
  expect(list.getAttribute('aria-label')).toContain('September 10, 2024');
  const entries = Array.from(list.querySelectorAll<HTMLButtonElement>('.event-chip'));
  expect(entries.map(entry => entry.querySelector('.event-chip-title')?.textContent)).toEqual(
    ['All day', 'Timed 1', 'Timed 2', 'Timed 3', 'Timed 4', 'Timed 5']);
  expect(entries.every(entry => entry.getAttribute('draggable') === 'false')).toBe(true);

  // An entry opens its event, as a chip in the cell does, and the list goes.
  entries[5].click();
  await popup.updateComplete;
  expect(opened.map(e => e.detail.event.uid)).toEqual(['t4']);
  expect(created).toHaveLength(0);
  expect(popup.openState).toBe(false);

  // The close button closes it, and nothing else happens.
  more.click();
  await popup.updateComplete;
  expect(popup.openState).toBe(true);
  shadow<HTMLElement>(month, '.day-popover-close').click();
  await popup.updateComplete;
  expect(popup.openState).toBe(false);
  expect(created).toHaveLength(0);

  // The date at its head is the way on to the whole day.
  more.click();
  await popup.updateComplete;
  shadow<HTMLButtonElement>(month, '.day-popover-date').click();
  await popup.updateComplete;
  expect(agenda.map(e => e.detail.date.getDate())).toEqual([10]);
  expect(popup.openState).toBe(false);
  expect(created).toHaveLength(0);
});

it('keeps a month day\'s open list through new events, and closes it when the month moves', async () => {
  inZone('UTC');
  const events = Array.from({ length: 6 }, (_, i) => event({
    uid: `t${i}`, summary: `Timed ${i + 1}`,
    start: `2024-09-10T${String(9 + i).padStart(2, '0')}:00:00Z`, end: `2024-09-10T${String(9 + i).padStart(2, '0')}:30:00Z`,
  }));
  const month = await mount('calendar-month-view', { date: new Date(2024, 8, 10), events, i18nStore: i18n });
  const popup = shadow<HTMLElement & { openState: boolean; updateComplete: Promise<unknown> }>(month, 'alps-popup.day-events');
  shadow<HTMLButtonElement>(month, 'button.more-events').click();
  await popup.updateComplete;
  expect(popup.openState).toBe(true);

  const added = event({ uid: 'late', summary: 'Late', start: '2024-09-10T20:00:00Z', end: '2024-09-10T21:00:00Z' });
  await update(month, { events: [...events, added], date: new Date(2024, 8, 12) });
  await popup.updateComplete;
  expect(popup.openState).toBe(true);
  expect(shadowAll(month, '.day-popover .event-chip')).toHaveLength(7);
  expect(shadow(month, 'button.more-events').textContent?.trim()).toBe('+3 more');

  const october = Array.from({ length: 6 }, (_, i) => event({
    uid: `o${i}`, summary: `October ${i + 1}`,
    start: `2024-10-08T${String(9 + i).padStart(2, '0')}:00:00Z`, end: `2024-10-08T${String(9 + i).padStart(2, '0')}:30:00Z`,
  }));
  await update(month, { date: new Date(2024, 9, 1), events: october });
  for (const each of shadowAll<HTMLElement & { openState: boolean; updateComplete: Promise<unknown> }>(month, 'alps-popup.day-events')) {
    await each.updateComplete;
    expect(each.openState).toBe(false);
  }
});

it('keeps the newly opened day\'s list when the previous day\'s deferred close arrives', async () => {
  inZone('UTC');
  const dayA = Array.from({ length: 5 }, (_, i) => event({
    uid: `a${i}`, summary: `Day A ${i + 1}`,
    start: `2024-09-10T${String(9 + i).padStart(2, '0')}:00:00Z`, end: `2024-09-10T${String(9 + i).padStart(2, '0')}:30:00Z`,
  }));
  const dayB = Array.from({ length: 5 }, (_, i) => event({
    uid: `b${i}`, summary: `Day B ${i + 1}`,
    start: `2024-09-11T${String(9 + i).padStart(2, '0')}:00:00Z`, end: `2024-09-11T${String(9 + i).padStart(2, '0')}:30:00Z`,
  }));
  const month = await mount('calendar-month-view', { date: new Date(2024, 8, 10), events: [...dayA, ...dayB], i18nStore: i18n });
  const popups = shadowAll<HTMLElement & { openState: boolean; updateComplete: Promise<unknown> }>(month, 'alps-popup.day-events');
  const buttons = shadowAll<HTMLButtonElement>(month, 'button.more-events');
  expect(popups).toHaveLength(2);

  buttons[0].click();
  await popups[0].updateComplete;
  buttons[1].click();
  await popups[1].updateComplete;
  // Simulate the async light-dismiss popup-close from Day A arriving after Day B opened.
  popups[0].dispatchEvent(new CustomEvent('popup-close', { bubbles: true, composed: true }));
  await popups[1].updateComplete;

  expect(shadow(month, '.day-popover').getAttribute('aria-label')).toContain('September 11, 2024');
  expect(shadowAll(month, '.day-popover .event-chip')).toHaveLength(5);
});

it('clears the open day when its overflow shrinks to four or fewer events', async () => {
  inZone('UTC');
  const events = Array.from({ length: 5 }, (_, i) => event({
    uid: `t${i}`, summary: `Timed ${i + 1}`,
    start: `2024-09-10T${String(9 + i).padStart(2, '0')}:00:00Z`, end: `2024-09-10T${String(9 + i).padStart(2, '0')}:30:00Z`,
  }));
  const month = await mount('calendar-month-view', { date: new Date(2024, 8, 10), events, i18nStore: i18n });
  const popup = shadow<HTMLElement & { openState: boolean; updateComplete: Promise<unknown> }>(month, 'alps-popup.day-events');
  shadow<HTMLButtonElement>(month, 'button.more-events').click();
  await popup.updateComplete;
  expect(shadowAll(month, '.day-popover')).toHaveLength(1);

  await update(month, { events: events.slice(0, 4) });
  expect(shadowAll(month, '.day-popover')).toHaveLength(0);

  await update(month, { events });
  expect(shadowAll(month, 'button.more-events')).toHaveLength(1);
  expect(shadowAll(month, '.day-popover')).toHaveLength(0);
});

it('shows day count triggers in compact month view and opens the day agenda', async () => {
  inZone('UTC');
  const day = new Date(2024, 8, 10);
  const events = [
    event({ uid: 'a', summary: 'First', start: '2024-09-10T09:00:00Z', end: '2024-09-10T10:00:00Z' }),
    event({ uid: 'b', summary: 'Second', start: '2024-09-10T11:00:00Z', end: '2024-09-10T12:00:00Z' }),
  ];
  const month = await mount('calendar-month-view', { date: day, events, compact: true, i18nStore: i18n });
  expect(shadowAll(month, '.event-chip')).toHaveLength(0);
  const counts = shadowAll<HTMLButtonElement>(month, 'button.day-count');
  expect(counts).toHaveLength(1);
  expect(counts[0].textContent?.trim()).toBe('2');

  const opened: Date[] = [];
  month.addEventListener('show-day-events', (e: Event) => opened.push((e as CustomEvent<{ date: Date }>).detail.date));
  counts[0].click();
  expect(opened).toHaveLength(1);
  expect(opened[0].getDate()).toBe(10);
});
