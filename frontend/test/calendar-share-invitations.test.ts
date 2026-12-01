import { afterEach, expect, it, vi } from 'vitest';
import '../../plugins/caldav/frontend/calendar-page';
import { calendarService } from '../../plugins/caldav/frontend/calendar-service';
import { tasksService } from '../../plugins/caldav/frontend/tasks-service';
import { I18nStore } from '../src/store/i18n-store';
import { cleanup, mount, shadow, waitFor } from './helpers/dom';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  window.location.hash = '';
});

it('shows pending calendar shares and opens the new collection after acceptance', async () => {
  const calendarPath = '/calendars/me/project/';
  const notification = { path: '/notifications/me/first.xml', name: 'Project', owner: 'Kai', access: 'read' };
  let accepted = false;
  const calendars = vi.spyOn(calendarService, 'fetchCalendars').mockImplementation(async () => ({
    calendars: accepted ? [{ name: notification.name, description: '', path: calendarPath, readOnly: true }] : [],
  }));
  vi.spyOn(calendarService, 'fetchEvents').mockResolvedValue({ events: [] });
  vi.spyOn(tasksService, 'fetchTasks').mockResolvedValue({ tasks: [], calendars: [], failedCalendars: 0 });
  const fetch = vi.fn(async (_url: string, options?: RequestInit) => {
    if (options?.method === 'POST') {
      expect(JSON.parse(String(options.body))).toEqual({ action: 'accept' });
      accepted = true;
      return Response.json({ calendarPath });
    }
    return Response.json({ invitations: accepted ? [] : [notification] });
  });
  vi.stubGlobal('fetch', fetch);
  history.replaceState(null, '', '#/calendar/month/2026-09');

  const page = await mount('calendar-page', { i18nStore: new I18nStore() });
  await waitFor(() => !!page.shadowRoot!.querySelector('.share-invitations'), 'pending invitations to appear');
  const section = shadow(page, '.share-invitations');
  expect(section.textContent).toContain('Project');
  expect(section.textContent).toContain('Kai');
  expect(section.textContent).toContain('Read-only');
  const accept = Array.from(section.querySelectorAll('alps-button')).find(button => button.textContent?.trim() === 'Accept');
  expect(accept).toBeDefined();
  (accept as HTMLElement).click();
  await waitFor(() => page.shadowRoot!.activeElement?.getAttribute('aria-label') === 'Project', 'the accepted calendar to open');
  expect(new URLSearchParams(window.location.hash.split('?')[1]).get('cal')).toBe(calendarPath);
  expect(page.shadowRoot!.querySelector('.share-invitations')).toBeNull();
  expect(calendars).toHaveBeenCalledTimes(2);
});

it('does not retry optional share-invitation reads or raise a network error after failure', async () => {
  vi.useFakeTimers();
  const networkErrors = vi.fn();
  window.addEventListener('network-error', networkErrors);
  try {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError('offline'));
    vi.stubGlobal('fetch', fetchMock);
    const pending = calendarService.fetchShareInvitations().then(() => null, err => err);
    await vi.advanceTimersByTimeAsync(2000);
    expect(await pending).toBeInstanceOf(TypeError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(networkErrors).not.toHaveBeenCalled();
  } finally {
    window.removeEventListener('network-error', networkErrors);
    vi.useRealTimers();
  }
});
