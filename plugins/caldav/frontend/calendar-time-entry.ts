/** Read and display wall-clock times without involving the date of the event. */
export function calendarTimeEntry(locale: string | undefined, hour12: boolean) {
    const twelveHour = new Intl.DateTimeFormat(locale, {
        hour: 'numeric', minute: '2-digit', hourCycle: 'h12', timeZone: 'UTC',
    });
    const display = hour12 ? twelveHour : new Intl.DateTimeFormat(locale, {
        hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'UTC',
    });
    const clock = (hour: number, minute = 0) => new Date(Date.UTC(2000, 0, 1, hour, minute));
    const normalize = (text: string) => text.normalize('NFKC').replace(/\p{Bidi_Control}/gu, '')
        .replace(/\s+/g, ' ').trim().toLocaleLowerCase(locale);
    const localizedPeriod = (hour: number) =>
        normalize(twelveHour.formatToParts(clock(hour)).find(part => part.type === 'dayPeriod')?.value ?? '');
    const periods = [
        { marker: localizedPeriod(1), offset: 0 },
        { marker: localizedPeriod(13), offset: 12 },
        ...['a.m.', 'a.m', 'am', 'a'].map(marker => ({ marker, offset: 0 })),
        ...['p.m.', 'p.m', 'pm', 'p'].map(marker => ({ marker, offset: 12 })),
    ].filter(({ marker }) => marker).sort((a, b) => b.marker.length - a.marker.length);
    const numerals = new Intl.NumberFormat(locale, { useGrouping: false });
    const digits = Array.from({ length: 10 }, (_, digit) => normalize(numerals.format(digit)));
    const pad = (digit: number) => String(digit).padStart(2, '0');

    return {
        format(time: string) {
            if (!time) return '';
            const [hour, minute] = time.split(':').map(Number);
            return display.format(clock(hour, minute));
        },
        parse(input: string): string | undefined {
            let text = [...normalize(input)].map(character => {
                const digit = digits.indexOf(character);
                return digit < 0 ? character : String(digit);
            }).join('');
            let offset: number | undefined;
            for (const period of periods) {
                if (text.startsWith(period.marker)) {
                    text = text.slice(period.marker.length).trim();
                } else if (text.endsWith(period.marker)) {
                    text = text.slice(0, -period.marker.length).trim();
                } else {
                    continue;
                }
                offset = period.offset;
                break;
            }
            const separated = /^(\d{1,2})[.:,](\d{2})$/.exec(text);
            const compact = /^(\d{1,2})(\d{2})?$/.exec(text);
            const value = separated ?? compact;
            if (!value) return;
            let hour = Number(value[1]);
            const minute = Number(value[2] ?? '0');
            if (minute > 59 || hour > 23) return;
            if (offset !== undefined) {
                if (hour < 1 || hour > 12) return;
                hour = hour % 12 + offset;
            } else if (hour12 && hour >= 1 && hour <= 12) {
                // In a 12-hour clock, an unmarked value like 9:15 is ambiguous.
                return;
            }
            return `${pad(hour)}:${pad(minute)}`;
        },
    };
}
