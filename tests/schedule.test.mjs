import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseSchedule, parseSchedules } from '../src/utils/parser.ts';
import { ScheduleStore } from '../src/utils/schedule.ts';
import { dateForDay, defaultWeekStart, occursOn, hasWeekend, warsawNow } from '../src/utils/dates.ts';
import { timeline } from '../src/utils/timeline.ts';
import { fetchSchedule } from '../src/api/universityApi.ts';

const source = { id: 1, semesterId: 29, name: '1 Informatyka', semesterName: 'Zimowy 2026/27' };
const common = {
    id: 17, teachers: [], rooms: [], remote: true,
    start_time: '11:00:00', occurrence_count: 2, occurrence_dates: ['2026-12-07', '2026-12-14'],
};
const activity = {
    ...common, course_name: 'Logika', weekday: 1, unit_type_name: 'wykład',
    activity_time: '01:30:00', breaks: [{ length: '00:15:00' }], group_number: 4,
    cancellations: [{ date: '2026-12-14' }], specializations: [],
};
const event = {
    ...common, name: 'Odrabianie', duration: '01:00:00', weekday: null,
    occurrence_count: 1, occurrence_dates: ['2026-12-12'], event_date: '2026-12-12',
};
const empty = { id_semester: 29, id_programme_edition: 1, activities: [], events: [], course_edition_order: [] };
const plan = { ...empty, activities: [activity], events: [event] };
const [lecture, extra] = parseSchedule(plan, source);

function setup(initial) {
    const saved = [];
    const store = new ScheduleStore(async items => saved.push(items), () => {});
    store.restore(JSON.stringify(initial));
    return { store, saved };
}

test('breaks, cancellations and a one-off weekend event with the same numeric ID', () => {
    assert.equal(lecture.endTime, '12:45');
    assert.equal(occursOn(lecture, '2026-12-14'), false);
    assert.equal(occursOn(lecture, '2026-12-07'), true);
    assert.notEqual(lecture.id, extra.id);
    assert.equal(hasWeekend([extra]), true);
    assert.equal(occursOn(extra, '2026-12-19'), false);
    assert.equal(occursOn(extra, '2026-12-12'), true);
    assert.equal(warsawNow(new Date('2026-10-25T23:15:00Z')).today, '2026-10-26');
    assert.equal(dateForDay('2026-10-25', 1, 1), '2026-10-26');
});

test('weekend selection and Monday rollover use the actual calendar week', () => {
    assert.equal(defaultWeekStart('2026-12-12', [lecture]), '2026-12-14');
    assert.equal(defaultWeekStart('2026-12-12', [lecture, extra]), '2026-12-07');
    assert.equal(defaultWeekStart('2026-12-13', [lecture]), '2026-12-14');
    assert.equal(defaultWeekStart('2026-12-14', [lecture]), '2026-12-14');
});

test('unscheduled rows have no time until assigned, empty semester is valid', () => {
    const unplanned = { ...activity, weekday: 0, start_time: null };
    delete unplanned.occurrence_dates;
    delete unplanned.occurrence_count;
    const [item] = parseSchedule({ ...empty, activities: [unplanned] }, source);
    assert.deepEqual(item.dates, []);
    assert.equal(item.endTime, '');
    assert.deepEqual(parseSchedules({ id_semester: 30, programme_editions: [] }, { id: 30 }), []);
});

test('malformed, incomplete and mismatched plans never erase a saved selection', async t => {
    const { store, saved } = setup([lecture, extra]);
    for (const data of [
        '<html>', {}, { ...empty, id_semester: 30 }, { ...empty, id_programme_edition: 3 },
        { ...empty, events: undefined }, { ...plan, activities: [activity, activity] },
        ...[{ activity_time: undefined }, { start_time: '25:01' }, { weekday: 8 }, { id: null },
            { occurrence_count: 3 }].map(patch => ({ ...plan, activities: [{ ...activity, ...patch }] })),
    ]) {
        assert.equal((await store.refresh(s => parseSchedule(data, s))).status, 'FAILED');
    }
    t.mock.method(globalThis, 'fetch', async () => new Response('<html>maintenance</html>'));
    assert.equal((await store.refresh(fetchSchedule)).status, 'FAILED');
    assert.equal(saved.length, 0);
});

test('a removed event and then a confirmed empty semester plan are applied', async () => {
    const { store, saved } = setup([lecture, extra]);
    assert.equal((await store.refresh(s => parseSchedule(plan, s))).status, 'UP_TO_DATE');
    assert.equal(saved.length, 0);
    await store.refresh(s => parseSchedule({ ...plan, events: [] }, s));
    assert.deepEqual(saved[0], [lecture]);
    assert.equal((await store.refresh(s => parseSchedule(empty, s))).status, 'UPDATED');
    assert.deepEqual(saved[1], []);
});

test('refresh updates dates and room after a restart', async () => {
    const { store, saved } = setup([lecture]);
    const relocated = { ...lecture, dates: ['2026-12-15'], room: 'B 104' };
    assert.equal((await store.refresh(async () => [relocated])).status, 'UPDATED');
    assert.deepEqual(saved, [[relocated]]);
});

test('a failed source survives a successful deletion in another semester', async () => {
    const [summer] = parseSchedule({ ...plan, id_semester: 30 }, { ...source, semesterId: 30, semesterName: 'Letni' });
    const { store, saved } = setup([lecture, summer]);
    const result = await store.refresh(s => parseSchedule(empty, s));
    assert.deepEqual(result, { status: 'PARTIAL', failed: ['1 Informatyka · Letni'] });
    assert.deepEqual(saved[0], [summer]);
});

test('refresh cannot resurrect a deletion or overwrite a re-added selection', async () => {
    const { store, saved } = setup([lecture, extra]);
    const started = Promise.withResolvers();
    const request = Promise.withResolvers();
    const refresh = store.refresh(() => {
        started.resolve();
        return request.promise;
    });
    await started.promise;
    await Promise.all([store.remove(lecture.id), store.remove(extra.id), store.add(extra)]);
    request.resolve([lecture]);
    await refresh;
    assert.deepEqual(saved.at(-1), [extra]);
});

test('legacy classes stay local and remain archived after the new semester is cleared', async () => {
    const legacy = {
        id: '17', scheduleId: 1, subject: 'Stary przedmiot', type: 'Wykład', lecturer: '-',
        group: null, dayID: 2, startTime: '10:00', endTime: '11:30', room: 'B 1',
    };
    const { store, saved } = setup([legacy]);
    let requests = 0;
    const refresh = () => store.refresh(async () => { requests++; return []; });
    assert.equal((await refresh()).status, 'LEGACY');
    await store.add(lecture);
    await refresh();
    assert.equal(requests, 1);
    assert.deepEqual(saved.at(-1), [{ ...legacy, archived: true }]);
    const original = setup([{ ...legacy, dayID: undefined, day: 'Wtorek' }]);
    await original.store.add(extra);
    assert.deepEqual(original.saved[0][0], { ...legacy, archived: true });
});

test('a failed read cannot overwrite the stored plan and can be retried', async () => {
    const writes = [];
    const store = new ScheduleStore(async items => writes.push(items), () => {});
    await assert.rejects(store.add(lecture));
    for (const raw of ['{', '{}', '[null]', JSON.stringify([{ ...lecture, dates: 5 }])]) {
        assert.throws(() => store.restore(raw));
        await assert.rejects(store.add(lecture));
    }
    assert.equal(writes.length, 0);
    store.restore(null);
    await store.add(lecture);
    assert.deepEqual(writes, [[lecture]]);
});

test('a failed write does not publish an edit or block the next operation', async () => {
    let first = true;
    let current;
    const store = new ScheduleStore(async () => {
        if (first) { first = false; throw new Error('disk full'); }
    }, items => { current = items; });
    store.restore(JSON.stringify([lecture]));
    await assert.rejects(store.remove(lecture.id));
    assert.deepEqual(current, [lecture]);
    await store.add(extra);
    assert.deepEqual(current, [lecture, extra]);
});

test('overlapping classes share columns and gaps start at the latest end', () => {
    const slot = (startTime, endTime) => ({ startTime, endTime });
    const { entries, gaps } = timeline([
        slot('09:00', '12:00'), slot('09:30', '10:00'), slot('11:00', '11:45'), slot('13:00', '14:00'),
    ]);
    assert.deepEqual(entries.map(c => c.column), [0, 1, 1, 0]);
    assert.deepEqual(entries.map(c => c.columns), [2, 2, 2, 1]);
    assert.deepEqual(gaps, [{ startMins: 720, durationMins: 60 }]);
});
