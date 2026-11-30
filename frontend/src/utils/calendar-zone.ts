import { createContext } from '@lit/context';
import type { Temporal } from 'temporal-polyfill';

type TemporalAPI = typeof Temporal;

function localDate(year: number, month: number, day: number): Date {
    const date = new Date(0);
    date.setFullYear(year, month - 1, day);
    date.setHours(0, 0, 0, 0);
    return date;
}

/** The calendar's dates are civil dates. Only timed instants use this zone. */
export class CalendarZone {
    readonly name?: string;
    private readonly temporal?: TemporalAPI;

    constructor(name?: string, temporal?: TemporalAPI) {
        this.name = name;
        this.temporal = temporal;
    }

    private zoned(instant: Date) {
        if (!Number.isFinite(+instant) || !this.name) return undefined;
        return this.temporal?.Instant.fromEpochMilliseconds(+instant).toZonedDateTimeISO(this.name);
    }

    date(instant: Date): Date {
        const zoned = this.zoned(instant);
        return zoned ? localDate(zoned.year, zoned.month, zoned.day) : instant;
    }

    minutes(instant: Date): number {
        const zoned = this.zoned(instant);
        return zoned ? zoned.hour * 60 + zoned.minute : instant.getHours() * 60 + instant.getMinutes();
    }

    clockMilliseconds(instant: Date): number {
        const zoned = this.zoned(instant);
        return zoned ? ((zoned.hour * 60 + zoned.minute) * 60 + zoned.second) * 1000 + zoned.millisecond
            : ((instant.getHours() * 60 + instant.getMinutes()) * 60 + instant.getSeconds()) * 1000 + instant.getMilliseconds();
    }

    startOfDay(date: Date): Date {
        if (!this.temporal || !this.name) return localDate(date.getFullYear(), date.getMonth() + 1, date.getDate());
        const day = this.temporal.PlainDate.from({ year: date.getFullYear(), month: date.getMonth() + 1, day: date.getDate() });
        return new Date(day.toZonedDateTime(this.name).epochMilliseconds);
    }

    atTime(date: Date, hour: number, minute: number, second = 0, millisecond = 0): Date {
        if (!this.temporal || !this.name) {
            const start = this.startOfDay(date);
            start.setHours(hour, minute, second, millisecond);
            return start;
        }
        const wall = this.temporal.PlainDateTime.from({
            year: date.getFullYear(), month: date.getMonth() + 1, day: date.getDate(), hour, minute, second, millisecond,
        });
        return new Date(wall.toZonedDateTime(this.name, { disambiguation: 'compatible' }).epochMilliseconds);
    }

    /** Floating wall-clock timestamps belong to the displayed zone's clock, not the browser's. */
    parseEventTime(value: string, floating?: boolean): Date {
        if (!floating || !this.temporal || !this.name) return new Date(value);
        try {
            const wall = this.temporal.PlainDateTime.from(value);
            return new Date(wall.toZonedDateTime(this.name, { disambiguation: 'compatible' }).epochMilliseconds);
        } catch {
            return new Date(value);
        }
    }
}

export const browserCalendarZone = new CalendarZone();
export const calendarZoneContext = createContext<CalendarZone>('calendar-display-zone');

export async function loadCalendarZone(name: string): Promise<CalendarZone> {
    if (!name) return browserCalendarZone;
    const native = (globalThis as { Temporal?: TemporalAPI }).Temporal;
    const temporal = native ?? (await import('temporal-polyfill')).Temporal;
    return new CalendarZone(name, temporal);
}

export function nextCalendarDay(date: Date): Date {
    return localDate(date.getFullYear(), date.getMonth() + 1, date.getDate() + 1);
}
