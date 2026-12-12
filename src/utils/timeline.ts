import type { SavedClass } from '../types';

export function timeToMinutes(time: string) {
    const [hours, minutes] = time.split(':').map(Number);
    return hours * 60 + minutes;
}

export function timeline(classes: SavedClass[]) {
    const entries = classes.map(cls => ({
        cls, start: timeToMinutes(cls.startTime), end: timeToMinutes(cls.endTime),
        column: 0, columns: 1,
    })).filter(e => e.start >= 0 && e.end <= 1440 && e.end > e.start)
        .sort((a, b) => a.start - b.start || b.end - a.end);

    const gaps: { startMins: number; durationMins: number }[] = [];
    let busyUntil = 0;
    let groupStart = 0;
    const columnEnds: number[] = [];
    function finishGroup(end: number) {
        for (let i = groupStart; i < end; i++) entries[i].columns = columnEnds.length;
        groupStart = end;
        columnEnds.length = 0;
    }

    entries.forEach((entry, index) => {
        if (entry.start >= busyUntil) {
            finishGroup(index);
            if (index && entry.start - busyUntil >= 45) {
                gaps.push({ startMins: busyUntil, durationMins: entry.start - busyUntil });
            }
        }
        const freeColumn = columnEnds.findIndex(end => end <= entry.start);
        entry.column = freeColumn === -1 ? columnEnds.length : freeColumn;
        columnEnds[entry.column] = entry.end;
        busyUntil = Math.max(busyUntil, entry.end);
    });
    finishGroup(entries.length);
    return { entries, gaps };
}
