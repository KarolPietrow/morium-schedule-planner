import { z } from 'zod';
import type { ParsedClass, ScheduleBasicInfo, Semester } from '../types';
import { weekday } from './dates.ts';

const id = z.int().positive();
const text = z.string().trim().min(1);
const date = z.iso.date();
const time = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d(?::00)?$/);
const duration = time.refine(value => minutes(value) > 0);
const optionalText = z.string().trim().nullish();

const semesters = z.object({
    semesters: z.array(z.object({
        id, semester: z.union([z.literal(1), z.literal(2)]), year: id,
        begin_date: date, end_date: date,
    }).refine(s => s.begin_date <= s.end_date)).min(1),
});

export function parseSemesters(data: unknown): Semester[] {
    return semesters.parse(data).semesters.map(s => ({
        id: s.id,
        name: (s.semester === 1 ? 'Zimowy ' : 'Letni ') + s.year + '/' + String(s.year + 1).slice(-2),
        start: s.begin_date, end: s.end_date,
    })).sort((a, b) => a.start.localeCompare(b.start));
}

const catalogue = z.object({
    id_semester: id,
    programme_editions: z.array(z.object({
        id, year_of_study: id, programme: z.object({ name: text }),
    })),
});

export function parseSchedules(data: unknown, semester: Semester): ScheduleBasicInfo[] {
    const list = catalogue.parse(data);
    if (list.id_semester !== semester.id) throw new Error('Nieprawidłowy semestr');
    return list.programme_editions
        .sort((a, b) => a.programme.name.localeCompare(b.programme.name, 'pl') || a.year_of_study - b.year_of_study)
        .map(row => ({
            id: row.id, name: row.year_of_study + ' ' + row.programme.name,
            semesterId: semester.id, semesterName: semester.name,
        }));
}

function minutes(value: string) {
    return Number(value.slice(0, 2)) * 60 + Number(value.slice(3, 5));
}

function clock(value: number) {
    if (!Number.isInteger(value) || value > 1440) throw new Error('Nieprawidłowa godzina końca');
    return String(Math.floor(value / 60)).padStart(2, '0') + ':' + String(value % 60).padStart(2, '0');
}

const common = {
    id,
    teachers: z.array(z.object({
        first_name: optionalText, last_name: text, title_before: optionalText, title_after: optionalText,
    })),
    rooms: z.array(z.object({ name: text })),
    location_description: optionalText, remote: z.boolean(),
    plan_note: optionalText,
};

const dated = {
    start_time: time,
    occurrence_dates: z.array(date),
    occurrence_count: z.int().nonnegative(),
};

const activity = z.object({
    ...common,
    course_name: text, unit_type_name: text, activity_time: duration,
    group_number: id.nullable(),
    specializations: z.array(z.object({ id_programme_edition: id, number: id.nullable() })),
    breaks: z.array(z.object({ length: duration })),
    cancellations: z.array(z.object({ date })),
});

const day = z.int().min(1).max(7);
const plan = z.object({
    id_semester: id,
    id_programme_edition: id,
    activities: z.array(z.union([
        activity.extend({ ...dated, weekday: day }),
        activity.extend({ weekday: z.literal(0), start_time: z.null() }),
    ])),
    events: z.array(z.object({
        ...common, ...dated, name: text, duration, weekday: day.nullable(),
        event_date: date.nullish(), description: optionalText,
    })),
    course_edition_order: z.array(id),
});

export function parseSchedule(data: unknown, source: ScheduleBasicInfo): ParsedClass[] {
    const result = plan.parse(data);
    if (result.id_semester !== source.semesterId || result.id_programme_edition !== source.id) {
        throw new Error('Odpowiedź dotyczy innego planu');
    }

    const seen = new Set<string>();
    const classes = [...result.activities, ...result.events].map(row => {
        const isActivity = 'course_name' in row;
        const key = [source.semesterId, source.id, isActivity ? 'activity' : 'event', row.id].join(':');
        if (seen.has(key)) throw new Error('Powtórzony identyfikator zajęć');
        seen.add(key);

        const cancelled = new Set(isActivity ? row.cancellations.map(c => c.date) : []);
        const dates = 'occurrence_dates' in row ? row.occurrence_dates : [];
        if ('occurrence_count' in row && (dates.length !== row.occurrence_count || new Set(dates).size !== dates.length)) {
            throw new Error('Niekompletna lista terminów');
        }
        const dayID = row.weekday ?? (dates.length ? weekday(dates[0]) : 0);
        const length = isActivity
            ? minutes(row.activity_time) + row.breaks.reduce((sum, b) => sum + minutes(b.length), 0)
            : minutes(row.duration);
        const group = isActivity ? row.group_number ??
            row.specializations.find(s => s.id_programme_edition === source.id)?.number : null;
        const type = isActivity ? row.unit_type_name : 'Wydarzenie';
        const note = row.plan_note || (!isActivity && row.description);
        return {
            id: key, source,
            subject: isActivity ? row.course_name : row.name,
            type: type.charAt(0).toUpperCase() + type.slice(1),
            lecturer: row.teachers.map(t => [t.title_before, t.first_name, t.last_name, t.title_after]
                .filter(Boolean).join(' ')).join(', ') || '–',
            room: row.location_description || row.rooms.map(r => r.name).join(', ') ||
                (row.remote ? 'Zdalnie' : 'Brak sali'),
            group: group ? String(group) : null,
            dayID,
            startTime: row.start_time?.slice(0, 5) ?? '',
            endTime: row.start_time ? clock(minutes(row.start_time) + length) : '',
            dates: dates.filter(d => !cancelled.has(d)).sort(),
            ...(note ? { note } : {}),
        };
    });
    return classes.sort((a, b) => a.dayID - b.dayID || a.startTime.localeCompare(b.startTime));
}
