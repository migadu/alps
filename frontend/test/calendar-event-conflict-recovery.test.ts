import { afterEach, describe, expect, it, vi } from 'vitest';
import '../../plugins/caldav/frontend/calendar-event-modal';
import { calendarService } from '../../plugins/caldav/frontend/calendar-service';
import { I18nStore } from '../src/store/i18n-store';
import { encodePathParam, HttpStatusError } from '../src/utils/fetch-utils';
import { cleanup, mount, shadow, waitFor } from './helpers/dom';

type El = HTMLElement & Record<string, any>;

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

it('keeps the draft and reviews the latest revision again after a second conflict', async () => {
    const path = '/cal/work/review.ics';
    const event = {
        uid: 'review', summary: 'Original title', location: 'Room A',
        start: '2026-09-16T08:00:00Z', end: '2026-09-16T09:00:00Z',
        path, calendarPath: '/cal/work/', etag: 'v1',
    };
    const fetch = vi.fn()
        .mockResolvedValueOnce(Response.json({ ...event, summary: 'Latest title', location: 'Room B', etag: 'v2' }))
        .mockResolvedValueOnce(Response.json({ ...event, summary: 'Latest title', location: 'Room C', etag: 'v3' }));
    vi.stubGlobal('fetch', fetch);
    const conflict = new HttpStatusError(412, 'Changed elsewhere');
    const save = vi.spyOn(calendarService, 'updateEvent')
        .mockRejectedValueOnce(conflict)
        .mockRejectedValueOnce(conflict)
        .mockResolvedValueOnce({ ok: 'true', path });
    const modal = await mount<El>('calendar-event-modal', { i18nStore: { t: (key: string) => key }, event, open: true });
    await modal.updateComplete;
    const title = shadow<El>(modal, '#event-summary');
    title.value = 'My draft title';
    title.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    await modal.handleSave();
    await modal.updateComplete;
    expect(shadow<El>(modal, '#event-summary').value).toBe('My draft title');

    const review = async (latestLocation: string) => {
        shadow(modal, '.review-latest').click();
        await waitFor(() => !!modal.shadowRoot?.querySelector('.conflict-save'), 'the comparison of draft and latest');
        expect(shadow(modal, '.conflict-review').textContent).toContain('My draft title');
        expect(shadow(modal, '.conflict-review').textContent).toContain(latestLocation);
    };
    const select = async (key: string, value: string) => {
        const picker = shadow<El>(modal, `alps-select[data-conflict-field="${key}"]`);
        await picker.updateComplete;
        const field = shadow<HTMLSelectElement>(picker, 'select');
        field.value = value;
        field.dispatchEvent(new Event('change', { bubbles: true }));
        await modal.updateComplete;
    };

    await review('Room B');
    expect(fetch).toHaveBeenCalledWith(`/calendar/events/${encodePathParam(path)}`, expect.anything());
    expect(shadow<El>(modal, '.conflict-save').disabled).toBe(true);
    await select('summary', 'draft');
    await select('location', 'latest');
    shadow(modal, '.conflict-save').click();
    await waitFor(() => !!modal.shadowRoot?.querySelector('.review-latest'), 'the second conflict');
    expect(save).toHaveBeenNthCalledWith(2, path, expect.objectContaining({ etag: 'v2', resolveFields: ['summary'], summary: 'My draft title' }));

    await review('Room C');
    await select('summary', 'draft');
    await select('location', 'latest');
    shadow(modal, '.conflict-save').click();
    await waitFor(() => !modal.open, 'the successful save');
    expect(save).toHaveBeenNthCalledWith(3, path, expect.objectContaining({ etag: 'v3', resolveFields: ['summary'], summary: 'My draft title' }));
});

it('reconciles meeting link, visibility, reminders, and repeat edits on conflict', async () => {
    const path = '/cal/work/extended.ics';
    const event = {
        uid: 'extended',
        summary: 'Standup',
        location: 'Room A',
        conferenceLink: 'https://meet.example.com/a',
        classification: 'PUBLIC',
        reminders: [{ index: 0, amount: 15, unit: 'minute' as const, when: 'before-start' as const }],
        repeat: { frequency: 'DAILY' as const, interval: 1 },
        rrule: 'FREQ=DAILY',
        start: '2026-09-16T08:00:00Z',
        end: '2026-09-16T09:00:00Z',
        path,
        calendarPath: '/cal/work/',
        etag: 'v1',
    };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(Response.json({
        ...event,
        location: 'Room B',
        conferenceLink: 'https://meet.example.com/latest',
        classification: 'CONFIDENTIAL',
        reminders: [{ index: 0, amount: 10, unit: 'minute', when: 'before-start' }],
        repeat: { frequency: 'WEEKLY', interval: 1 },
        rrule: 'FREQ=WEEKLY',
        etag: 'v2',
    })));
    const save = vi.spyOn(calendarService, 'updateEvent')
        .mockRejectedValueOnce(new HttpStatusError(412, 'Changed elsewhere'))
        .mockResolvedValueOnce({ ok: 'true', path });

    const modal = await mount<El>('calendar-event-modal', { i18nStore: { t: (key: string) => key }, event, open: true });
    await modal.updateComplete;

    modal.conferenceLink = 'https://meet.example.com/draft';
    modal.classification = 'PRIVATE';
    modal.reminders = [{ index: 0, amount: 30, unit: 'minute', when: 'before-start' }];
    modal.remindersChanged = true;
    modal.repeatInterval = '2';
    await modal.updateComplete;

    await modal.handleSave();
    await modal.updateComplete;
    shadow(modal, '.review-latest').click();
    await waitFor(() => !!modal.shadowRoot?.querySelector('.conflict-save'), 'conflict review for extended fields');

    const select = async (key: string, value: string) => {
        const picker = shadow<El>(modal, `alps-select[data-conflict-field="${key}"]`);
        await picker.updateComplete;
        const field = shadow<HTMLSelectElement>(picker, 'select');
        field.value = value;
        field.dispatchEvent(new Event('change', { bubbles: true }));
        await modal.updateComplete;
    };

    await select('location', 'latest');
    await select('conferenceLink', 'draft');
    await select('classification', 'latest');
    await select('reminders', 'draft');
    await select('rrule', 'draft');

    shadow(modal, '.conflict-save').click();
    await waitFor(() => !modal.open, 'resolved extended save');
    expect(save).toHaveBeenNthCalledWith(2, path, expect.objectContaining({
        etag: 'v2',
        resolveFields: ['conferenceLink', 'classification', 'reminders', 'rrule'].filter(k => k !== 'classification'),
        conferenceLink: 'https://meet.example.com/draft',
        // Stale alarm indices from v1 are stripped when writing against v2.
        reminders: [{ amount: 30, unit: 'minute', when: 'before-start' }],
        repeatDraft: { frequency: 'DAILY', interval: 2 },
    }));
    const payload = save.mock.calls[1][1] as Record<string, unknown>;
    expect(payload.location).toBeUndefined();
    expect(payload.classification).toBeUndefined();
});

it('preserves following scope when resolving a range edit conflict', async () => {
    const path = '/cal/work/course.ics';
    const event = {
        uid: 'course',
        summary: 'Course',
        location: 'Room A',
        start: '2026-09-14T00:00:00Z',
        end: '2026-09-15T00:00:00Z',
        allDay: true,
        recurrenceId: '2026-09-14',
        path,
        calendarPath: '/cal/work/',
        etag: 'v1',
    };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(Response.json({
        ...event,
        location: 'Room B',
        etag: 'v2',
    })));
    const save = vi.spyOn(calendarService, 'updateEvent')
        .mockRejectedValueOnce(new HttpStatusError(412, 'Changed elsewhere'))
        .mockResolvedValueOnce({ ok: 'true', path });

    const modal = await mount<El>('calendar-event-modal', {
        i18nStore: { t: (key: string) => key },
        event,
        editingOccurrence: true,
        editingFollowing: true,
        open: true,
    });
    await modal.updateComplete;

    const title = shadow<El>(modal, '#event-summary');
    title.value = 'Revised course';
    title.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    await modal.handleSave();
    await modal.updateComplete;

    shadow(modal, '.review-latest').click();
    await waitFor(() => !!modal.shadowRoot?.querySelector('.conflict-save'), 'conflict review for range edit');

    const select = async (key: string, value: string) => {
        const picker = shadow<El>(modal, `alps-select[data-conflict-field="${key}"]`);
        await picker.updateComplete;
        const field = shadow<HTMLSelectElement>(picker, 'select');
        field.value = value;
        field.dispatchEvent(new Event('change', { bubbles: true }));
        await modal.updateComplete;
    };
    await select('summary', 'draft');
    await select('location', 'latest');
    shadow(modal, '.conflict-save').click();
    await waitFor(() => !modal.open, 'resolved range edit save');

    expect(save).toHaveBeenNthCalledWith(2, path, expect.objectContaining({
        etag: 'v2',
        recurrenceId: '2026-09-14',
        following: true,
        resolveFields: ['summary'],
        summary: 'Revised course',
    }));
});

it('saves a resolved series without sending when its update cannot be sent', async () => {
    const path = '/cal/work/review.ics';
    const event = {
        uid: 'review', summary: 'Original title', start: '2026-09-16T08:00:00Z', end: '2026-09-16T09:00:00Z',
        rrule: 'FREQ=WEEKLY;COUNT=4', seriesDetailsOnly: true, path, calendarPath: '/cal/work/', etag: 'v1',
        role: 'organizer', organizer: { email: 'ada@example.com' }, attendees: [{ email: 'grace@example.org', status: 'accepted' }],
    };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(Response.json({ ...event, location: 'Room B', etag: 'v2' })));
    const save = vi.spyOn(calendarService, 'updateEvent')
        .mockRejectedValueOnce(new HttpStatusError(412, 'Changed elsewhere'))
        .mockRejectedValueOnce(new HttpStatusError(409, 'calendar_series_notify_unavailable'))
        .mockResolvedValueOnce({ ok: 'true', path });
    const modal = await mount<El>('calendar-event-modal', {
        i18nStore: { t: (key: string) => key }, event, editingSeries: true, editingOccurrence: false, scheduling: 'email', open: true,
    });
    await modal.updateComplete;
    const title = shadow<El>(modal, '#event-summary');
    title.value = 'My draft title';
    title.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    await modal.handleSave();
    await modal.updateComplete;
    shadow(modal, 'ui-confirm').dispatchEvent(new CustomEvent('confirm'));
    await waitFor(() => !!modal.shadowRoot?.querySelector('.review-latest'), 'the conflict');

    shadow(modal, '.review-latest').click();
    await waitFor(() => !!modal.shadowRoot?.querySelector('.conflict-save'), 'the comparison of draft and latest');
    for (const [key, value] of [['summary', 'draft'], ['location', 'latest']]) {
        const picker = shadow<El>(modal, `alps-select[data-conflict-field="${key}"]`);
        await picker.updateComplete;
        const field = shadow<HTMLSelectElement>(picker, 'select');
        field.value = value;
        field.dispatchEvent(new Event('change', { bubbles: true }));
        await modal.updateComplete;
    }
    shadow(modal, '.conflict-save').click();
    await waitFor(() => modal.shadowRoot?.querySelector('ui-confirm')?.getAttribute('heading') === 'invitations.notifyUnavailableTitle', 'the reason');
    expect(save.mock.calls[1][1]).toEqual(expect.objectContaining({ etag: 'v2', resolveFields: ['summary'], notify: true }));

    shadow(modal, 'ui-confirm').dispatchEvent(new CustomEvent('confirm'));
    await waitFor(() => !modal.open, 'the resolved save without sending');
    expect(save.mock.calls[2][1]).toEqual(expect.objectContaining({
        etag: 'v2', resolveFields: ['summary'], summary: 'My draft title', notify: false,
    }));
});

describe('the review of a changed repeat and reminders', () => {
    const path = '/cal/work/planning.ics';
    const event = {
        uid: 'planning', summary: 'Planning', start: '2026-09-14T08:00:00Z', end: '2026-09-14T09:00:00Z',
        reminders: [{ index: 0, amount: 15, unit: 'minute' as const, when: 'before-start' as const }],
        repeat: { frequency: 'WEEKLY' as const, interval: 2, weekdays: ['MO'] },
        rrule: 'FREQ=WEEKLY;INTERVAL=2;BYDAY=MO',
        path, calendarPath: '/cal/work/', etag: 'v1',
    };

    /** Saves the draft into a conflict with `latest` and opens the comparison. */
    async function review(modal: El, latest: Record<string, unknown>) {
        vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(Response.json({ ...event, ...latest, etag: 'v2' })));
        vi.spyOn(calendarService, 'updateEvent').mockRejectedValueOnce(new HttpStatusError(412, 'Changed elsewhere'));
        await modal.handleSave();
        await modal.updateComplete;
        shadow(modal, '.review-latest').click();
        await waitFor(() => !!modal.shadowRoot?.querySelector('.conflict-save'), 'the comparison of draft and latest');
    }

    /** The draft's and the latest version's value of one field, as the review shows them. */
    function compared(modal: El, key: string) {
        const field = shadow(modal, `alps-select[data-conflict-field="${key}"]`).closest('.conflict-field')!;
        return [...field.querySelectorAll('dd')].map(value => value.textContent);
    }

    it('says them as the editor does', async () => {
        const modal = await mount<El>('calendar-event-modal', { i18nStore: new I18nStore(), event, open: true });
        modal.repeatInterval = '3';
        modal.repeatEnd = 'until';
        modal.repeatUntil = '2026-12-31';
        modal.reminders = [{ index: 0, amount: 30, unit: 'minute', when: 'after-start' }];
        modal.remindersChanged = true;
        await modal.updateComplete;
        await review(modal, {
            repeat: { frequency: 'MONTHLY', interval: 1, count: 6 }, rrule: 'FREQ=MONTHLY;COUNT=6',
            reminders: [
                { index: 0, amount: 1, unit: 'hour', when: 'before-end' },
                { index: 1, amount: 0, unit: 'minute', when: 'before-start' },
            ],
        });

        expect({ rrule: compared(modal, 'rrule'), reminders: compared(modal, 'reminders') }).toEqual({
            rrule: ['Every 3 weeks · Monday · Ends on Dec 31, 2026', 'Monthly · Ends after 6 occurrences'],
            reminders: ['30 minutes after start', '1 hour before end, At start'],
        });
    });

    it('names the repeat a draft keeps from the version it opened', async () => {
        const modal = await mount<El>('calendar-event-modal', { i18nStore: new I18nStore(), event, open: true });
        modal.summary = 'Sprint planning';
        await modal.updateComplete;
        await review(modal, { repeat: undefined, rrule: 'FREQ=MONTHLY;BYDAY=2TU' });

        expect(compared(modal, 'rrule')).toEqual(['Every 2 weeks · Monday', 'Custom']);
    });

    it('tells apart two rules the editor calls Custom by the rules themselves', async () => {
        const custom = { ...event, repeat: undefined, rrule: 'FREQ=MONTHLY;BYDAY=2TU' };
        const modal = await mount<El>('calendar-event-modal', { i18nStore: new I18nStore(), event: custom, open: true });
        modal.summary = 'Sprint planning';
        await modal.updateComplete;
        await review(modal, { repeat: undefined, rrule: 'FREQ=MONTHLY;BYDAY=3TU' });

        expect(compared(modal, 'rrule')).toEqual(['FREQ=MONTHLY;BYDAY=2TU', 'FREQ=MONTHLY;BYDAY=3TU']);
    });
});
