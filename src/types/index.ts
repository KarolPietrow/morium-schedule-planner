export interface Semester {
    id: number;
    name: string;
    start: string;
    end: string;
}

export interface ScheduleBasicInfo {
    id: number;
    name: string;
    semesterId: number;
    semesterName: string;
}

interface ClassInfo {
    id: string;
    subject: string;
    type: string;
    lecturer: string;
    room: string;
    dayID: number;
    startTime: string;
    endTime: string;
    group: string | null;
}

export interface ParsedClass extends ClassInfo {
    source: ScheduleBasicInfo;
    dates: string[];
    note?: string;
}

// XML IDs belong to a different namespace. Keep these records local until replaced.
export interface LegacyClass extends ClassInfo {
    scheduleId: number;
    archived?: boolean;
    source?: undefined;
    dates?: undefined;
    note?: undefined;
}

export type SavedClass = ParsedClass | LegacyClass;

export type RefreshResult =
    | { status: 'UPDATED' | 'UP_TO_DATE' | 'FAILED' | 'LEGACY' }
    | { status: 'PARTIAL'; failed: string[] };
