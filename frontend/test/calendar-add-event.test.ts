/**
 * Add event on a phone.
 *
 * On a phone the calendar's sidebar is a drawer over the page, and Add event
 * is in it. The button opened the event editor and left the drawer open, so
 * once the event was saved or the editor closed, the drawer was still over
 * the calendar, with the new event behind it. New task and Compose close
 * their drawers as they open their editors, and Add event now does as well.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import '../../plugins/caldav/frontend/calendar-page';
import type { AlpsSidebar } from '../src/components/alps-sidebar';
import { loadCalendarZone } from '../src/utils/calendar-zone';
import { calendarService, type CalendarData } from '../../plugins/caldav/frontend/calendar-service';
import { tasksService } from '../../plugins/caldav/frontend/tasks-service';
import { cleanup, flush, mount, shadow, shadowAll, update, waitFor } from './helpers/dom';

type El = HTMLElement & Record<string, any>;

const i18nStore = { t: (key: string) => key, getLanguage: () => 'en' };

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.location.hash = '';
});

async function calendarPage(calendars: CalendarData[] = [{ name: 'Work', description: '', path: '/cal/work/' }]): Promise<El> {
  window.location.hash = '#/calendar/month/2026-09';
  vi.spyOn(calendarService, 'fetchCalendars').mockResolvedValue({ calendars });
  vi.spyOn(calendarService, 'fetchEvents').mockResolvedValue({ events: [] });
  vi.spyOn(tasksService, 'fetchTasks').mockResolvedValue({ tasks: [], calendars: [], failedCalendars: 0 });
  const el = await mount<El>('calendar-page', { i18nStore });
  await waitFor(() => el.loading === false, 'the calendar to load');
  return el;
}

async function settle(el: El): Promise<void> {
  for (let i = 0; i < 3; i++) {
    await flush();
    await el.updateComplete;
  }
}

describe('Add event', () => {
  it('on a phone, closes the drawer as it opens the event editor', async () => {
    const el = await calendarPage();
    await update(el, { isMobile: true });
    shadow(el, 'app-header').dispatchEvent(new CustomEvent('toggle-sidebar'));
    await el.updateComplete;
    const bar = shadow<AlpsSidebar>(el, 'alps-sidebar');
    expect(bar.isOpen).toBe(true);

    shadow(el, 'alps-sidebar alps-create-button').click();
    await settle(el);

    // The editor takes the screen, in the panel, a new event's.
    expect(shadow<El>(el, 'calendar-event-editor').event).toBeUndefined();
    expect(shadowAll(el, '.layout.panel-open')).toHaveLength(1);
    // The drawer stayed open over the editor, and over the calendar once
    // the editor was gone.
    expect(bar.isOpen).toBe(false);
    expect(bar.classList.contains('open')).toBe(false);
  });
});

describe('creating tasks from calendar dates', () => {
  const events = { name: 'Events', path: '/events/', description: '', components: ['VEVENT'] };
  const tasks = { name: 'Errands', path: '/tasks/', description: '', components: ['VTODO'] };
  const shared = { ...tasks, name: 'Shared', path: '/shared/', readOnly: true };
  const mixed = { name: 'Work', path: '/work/', description: '' };

  async function selectDate(el: El) {
    const month = shadow(el, 'calendar-month-view');
    shadowAll(month, 'button.date-number').find(button => button.textContent?.trim() === '16')!.click();
    await settle(el);
  }

  it('opens a task directly if only tasks are writable, even when task display is off', async () => {
    const el = await calendarPage([{ ...events, readOnly: true }, shared, tasks]);
    shadow(el, '.tasks-toggle').click();
    await settle(el);
    try {
      await selectDate(el);
      expect(shadowAll(el, 'calendar-event-editor, [slot=creation]')).toHaveLength(0);
      const panel = shadow<El>(el, 'task-panel');
      expect(panel.dirty).toBe(false);
      expect(panel.input()).toMatchObject({ due: '2026-09-16T00:00:00Z', allDay: true, calendarPath: tasks.path });
      panel.dispatchEvent(new CustomEvent('cancel-edit'));
      await settle(el);
      expect(shadowAll(el, 'task-panel, .panel-open')).toHaveLength(0);
    } finally {
      localStorage.removeItem('alps.calendar.showTasks');
    }
  });

  it('keeps the event editor alone when no task list is writable', async () => {
    const el = await calendarPage([events, shared]);
    await selectDate(el);
    expect(shadowAll(el, 'calendar-event-editor')).toHaveLength(1);
    expect(shadowAll(el, 'task-panel, [slot=creation]')).toHaveLength(0);
  });

  it('offers only writable task lists and keeps the instant picked in the displayed zone', async () => {
    const el = await calendarPage([events, shared, tasks, mixed]);
    await update(el, { viewMode: 'day', currentDate: new Date(2026, 8, 16), displayZone: await loadCalendarZone('Asia/Tokyo') });
    await settle(el);
    const grid = shadow(shadow(el, 'calendar-day-view'), 'calendar-time-grid');
    shadow(grid, 'button[data-slot="0-0"]').click();
    await settle(el);
    const toggle = shadow(el, 'calendar-event-editor alps-toggle');
    shadow(toggle, 'input[value=task]').click();
    await settle(el);
    const panel = shadow<El>(el, 'task-panel');
    expect(shadow<El>(panel, '#task-list').options.map((o: { value: string }) => o.value)).toEqual([tasks.path, mixed.path]);
    expect(panel.input()).toMatchObject({ allDay: false, due: '2026-09-15T15:00:00.000Z' });
    expect(panel.dirty).toBe(false);
    panel.title = 'Draft';
    await el.fetchData();
    expect(shadow<El>(el, 'task-panel').title).toBe('Draft');
  });
});
