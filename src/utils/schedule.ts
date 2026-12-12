import type { ParsedClass, RefreshResult, SavedClass, ScheduleBasicInfo } from '../types';
import { z } from 'zod';
import { DAY_NAMES } from './dates.ts';

const saved = z.object({
    id: z.string(), subject: z.string(), type: z.string(), lecturer: z.string(),
    room: z.string(), group: z.string().nullable(), dayID: z.int(),
    startTime: z.string(), endTime: z.string(),
});
const legacy = saved.extend({
    source: z.undefined().optional(), scheduleId: z.int(), archived: z.boolean().optional(),
});
const storedPlan = z.array(z.union([
    saved.extend({
        source: z.object({
            id: z.int().positive(), name: z.string(),
            semesterId: z.int().positive(), semesterName: z.string(),
        }),
        dates: z.array(z.iso.date()), note: z.string().optional(),
    }),
    legacy,
    // Installations from before 0.2.2 stored Polish weekday names.
    legacy.omit({ dayID: true }).extend({ day: z.string() })
        .transform(({ day, ...item }) => ({ ...item, dayID: DAY_NAMES.indexOf(day) })),
]));

type SaveSchedule = (classes: SavedClass[]) => Promise<void>;
type FetchSchedule = (source: ScheduleBasicInfo) => Promise<ParsedClass[]>;

// A refreshed item keeps its source. Compare values independently of JSON key order.
function unchanged(a: ParsedClass, b: ParsedClass) {
    return a.id === b.id && a.subject === b.subject && a.type === b.type &&
        a.lecturer === b.lecturer && a.room === b.room && a.group === b.group &&
        a.dayID === b.dayID && a.startTime === b.startTime && a.endTime === b.endTime &&
        a.note === b.note && a.dates.length === b.dates.length &&
        a.dates.every((date, index) => date === b.dates[index]);
}

// Serialize local edits, but allow them while the network request is in flight.
export class ScheduleStore {
    private current?: SavedClass[];
    private pending = Promise.resolve();
    private refreshing?: Promise<RefreshResult>;

    private save: SaveSchedule;
    private publish: (classes: SavedClass[]) => void;

    constructor(save: SaveSchedule, publish: (classes: SavedClass[]) => void) {
        this.save = save;
        this.publish = publish;
    }

    restore(raw: string | null) {
        this.load(raw === null ? [] : storedPlan.parse(JSON.parse(raw)));
    }

    private load(classes: SavedClass[]) {
        this.current = classes;
        this.publish(classes);
    }

    private commit(edit: (classes: SavedClass[]) => SavedClass[]) {
        const task = this.pending.then(async () => {
            if (!this.current) throw new Error('Nie odczytano jeszcze zapisanego planu');
            const next = edit(this.current);
            const previous = this.current;
            if (previous.length === next.length && next.every((cls, i) => previous[i] === cls)) return false;
            await this.save(next);
            this.load(next);
            return true;
        });
        this.pending = task.then(() => {}, () => {});
        return task;
    }

    add(cls: ParsedClass) {
        return this.commit(items => {
            if (items.some(c => c.id === cls.id)) return items;
            // A semester ending must not bring the previous XML timetable back.
            const previous = items.map(item => item.source || item.archived ? item : { ...item, archived: true });
            return [...previous, { ...cls }];
        });
    }

    remove(id: string) {
        return this.commit(items => items.filter(c => c.id !== id));
    }

    refresh(fetchPlan: FetchSchedule) {
        if (!this.refreshing) {
            this.refreshing = this.sync(fetchPlan)
                .catch((): RefreshResult => ({ status: 'FAILED' }))
                .finally(() => { this.refreshing = undefined; });
        }
        return this.refreshing;
    }

    private async sync(fetchPlan: FetchSchedule): Promise<RefreshResult> {
        await this.pending;
        if (!this.current) return { status: 'FAILED' };
        const selected = this.current.filter((c): c is ParsedClass => !!c.source);
        if (!selected.length) return { status: this.current.length ? 'LEGACY' : 'UP_TO_DATE' };

        const sourceKey = (s: ScheduleBasicInfo) => s.semesterId + ':' + s.id;
        const sources = new Map(selected.map(c => [sourceKey(c.source), c.source]));
        const fresh = new Map<string, Map<string, ParsedClass>>();
        const failed: string[] = [];
        await Promise.all([...sources].map(async ([key, source]) => {
            try {
                const plan = await fetchPlan(source);
                fresh.set(key, new Map(plan.map(c => [c.id, c])));
            } catch {
                failed.push(source.name + ' · ' + source.semesterName);
            }
        }));
        if (!fresh.size) return { status: 'FAILED' };

        // Object identity protects even an item removed and then re-added with the same ID.
        const original = new Set<SavedClass>(selected);
        const changed = await this.commit(items => items.flatMap((item): SavedClass[] => {
            if (!item.source || !original.has(item)) return [item];
            const plan = fresh.get(sourceKey(item.source));
            if (!plan) return [item];
            const replacement = plan.get(item.id);
            if (!replacement) return [];
            return [unchanged(item, replacement) ? item : replacement];
        }));
        if (failed.length) return { status: 'PARTIAL', failed };
        return { status: changed ? 'UPDATED' : 'UP_TO_DATE' };
    }
}
