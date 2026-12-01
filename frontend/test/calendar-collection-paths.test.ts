/**
 * The calendar's path in the routes about one calendar.
 *
 * The path goes into the URL as one segment, and the server decodes that
 * segment twice: Go's ServeMux once, to match the route, and the handler
 * once more (parseObjectPath). Encoded once, a path holding a literal `%`,
 * as `%40` in an address, reached the handler decoded one time too many and
 * named another calendar, which the server refused.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { calendarService } from '../../plugins/caldav/frontend/calendar-service';

afterEach(() => {
  vi.unstubAllGlobals();
});

/** A path as the server lists it for a calendar shared by an address. */
const path = '/calendars/ada%40example.com/team/';

/** The path the handler reads from a URL the page asked for. */
function pathOnTheServer(url: string): string {
  const segment = /^\/calendar\/calendars\/([^/?]+)/.exec(url)?.[1];
  if (segment === undefined) throw new Error(`not a route about one calendar: ${url}`);
  return decodeURIComponent(decodeURIComponent(segment));
}

describe('a calendar path holding a percent sign', () => {
  it.each([
    ['exporting the calendar', () => calendarService.exportCalendar(path)],
    ['reading who it is shared with', () => calendarService.fetchCalendarSharing(path)],
    ['changing who it is shared with', () => calendarService.changeCalendarSharing(path, { email: 'bo@example.com', access: 'read' })],
    ['including it in free/busy', () => calendarService.setCalendarFreeBusy(path, true)],
    ['deleting it', () => calendarService.deleteCalendar(path)],
  ])('reaches the server unchanged when %s', async (_, call) => {
    const fetch = vi.fn(async () => Response.json({}));
    vi.stubGlobal('fetch', fetch);
    await call();
    const [url] = fetch.mock.calls[0] as unknown as [string];
    expect(pathOnTheServer(url)).toBe(path);
  });
});
