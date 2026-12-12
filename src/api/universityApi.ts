import type { ScheduleBasicInfo, Semester } from '../types';
import { parseSchedule, parseSchedules, parseSemesters } from '../utils/parser.ts';

const BASE_URL = 'https://moria.umcs.lublin.pl/api';

async function getJSON(path: string): Promise<unknown> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
        const response = await fetch(BASE_URL + path, {
            headers: { Accept: 'application/json' },
            signal: controller.signal,
        });
        if (response.status !== 200 || !response.headers.get('content-type')?.includes('application/json')) {
            throw new Error(`Nieprawidłowa odpowiedź Morii (HTTP ${response.status})`);
        }
        return await response.json();
    } finally {
        clearTimeout(timeout);
    }
}

export async function fetchSemesters() {
    return parseSemesters(await getJSON('/semester'));
}

export async function fetchSchedulesList(semester: Semester) {
    const path = `/semester/scheduled_participants?id_semester=${semester.id}&notes=false`;
    return parseSchedules(await getJSON(path), semester);
}

export async function fetchSchedule(source: ScheduleBasicInfo) {
    const path = `/plan?id_semester=${source.semesterId}&id_programme_edition=${source.id}`
        + '&include=allowed_weekdays,notes,course_order&conflicts=false';
    return parseSchedule(await getJSON(path), source);
}
