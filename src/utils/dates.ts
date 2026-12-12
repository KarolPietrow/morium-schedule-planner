import type { SavedClass } from '../types';

export const DAY_NAMES = ['', 'Poniedziałek', 'Wtorek', 'Środa', 'Czwartek', 'Piątek', 'Sobota', 'Niedziela'];

const warsaw = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Warsaw', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

export function warsawNow(now = new Date()) {
    const parts = Object.fromEntries(warsaw.formatToParts(now).map(part => [part.type, part.value]));
    return {
        today: [parts.year, parts.month, parts.day].join('-'),
        minutes: Number(parts.hour) * 60 + Number(parts.minute),
    };
}

// ISO dates represent calendar days in Lublin. UTC arithmetic avoids DST jumps.
export function weekday(date: string) {
    return new Date(date).getUTCDay() || 7;
}

export function dateForDay(today: string, day: number, offset: number) {
    const date = new Date(today);
    date.setUTCDate(date.getUTCDate() + day - weekday(today) + 7 * offset);
    return date.toISOString().slice(0, 10);
}

export const formatDate = (date: string) => date.split('-').reverse().join('.');

export function classWhen(cls: SavedClass) {
    if (!DAY_NAMES[cls.dayID]) return 'Termin do ustalenia';
    if (cls.dates?.length === 0) return 'Brak aktywnych terminów';
    const day = cls.dates?.length === 1 ? formatDate(cls.dates[0]) : DAY_NAMES[cls.dayID];
    return `${day}, ${cls.startTime}–${cls.endTime} • ${cls.room}`;
}

export function occursOn(cls: SavedClass, date: string) {
    return cls.dates ? cls.dates.includes(date) : cls.dayID === weekday(date);
}

export function hasWeekend(classes: SavedClass[]) {
    return classes.some(cls => cls.dates ? cls.dates.some(date => weekday(date) >= 6) : cls.dayID === 6 || cls.dayID === 7);
}

export function defaultWeekStart(today: string, classes: SavedClass[]) {
    const showNextWeek = weekday(today) >= 6 && !hasWeekend(classes);
    return dateForDay(today, 1, showNextWeek ? 1 : 0);
}
