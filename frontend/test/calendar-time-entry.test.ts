import { describe, expect, it } from 'vitest';
import { calendarTimeEntry } from '../../plugins/caldav/frontend/calendar-time-entry';

describe('calendar time entry', () => {
    it.each([
        ['130p', '13:30'],
        ['12 am', '00:00'],
        ['12:00 p.m.', '12:00'],
        ['9.15 AM', '09:15'],
        ['00:15', '00:15'],
        ['23:15', '23:15'],
        ['915', undefined],
        ['24:00', undefined],
        ['9:99 am', undefined],
        ['15:00 am', undefined],
        ['', undefined],
    ])('parses %j in a 12-hour clock', (value, expected) => {
        expect(calendarTimeEntry('en-US', true).parse(value)).toBe(expected);
    });

    it.each(['da', 'en-US', 'es', 'fr', 'ar-EG', 'ja', 'ko', 'zh-Hans', 'hi-u-nu-deva'])(
        'reads the hours it displays in %s', (language) => {
            for (const hour12 of [true, false]) {
                const entry = calendarTimeEntry(language, hour12);
                for (const time of ['00:05', '09:15', '12:25', '21:45']) {
                    expect(entry.parse(entry.format(time))).toBe(time);
                }
            }
        },
    );

    it('accepts the clock with separators or compact digits in 24-hour mode', () => {
        const entry = calendarTimeEntry('en-GB', false);
        expect(entry.parse('9.15')).toBe('09:15');
        expect(entry.parse('915')).toBe('09:15');
        expect(entry.parse('17,30')).toBe('17:30');
    });
});
