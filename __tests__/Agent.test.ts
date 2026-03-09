// __tests__/agent.test.ts
// 5 required tests covering domain logic, time handling, and agent tools

import { rankMeetingTimes } from '../src/agent/tools/rankMeetingTimes';
import { summarizeConflicts } from '../src/agent/tools/summarizeConflicts';
import { parseConstraints } from '../src/agent/AgentService';
import { toUTC, toLocal, windowFitsDuration } from '../src/utils/time';
import { Participant, MeetingOption } from '../src/domain/models';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function makeParticipant(
  id: string,
  name: string,
  slots: Array<[string, string]>, // [startUTC, endUTC]
): Participant {
  return {
    id,
    coordinationId: 'coord-1',
    name,
    status: 'pending',
    availability: slots.map((s, i) => ({
      id: `w-${id}-${i}`,
      participantId: id,
      startUTC: s[0],
      endUTC: s[1],
    })),
  };
}

// ─── Test 1: rankMeetingTimes finds correct overlap ───────────────────────────

test('rankMeetingTimes returns overlapping slot when two participants share availability', () => {
  const alice = makeParticipant('a', 'Alice', [
    ['2025-06-09T14:00:00.000Z', '2025-06-09T17:00:00.000Z'],
  ]);
  const bob = makeParticipant('b', 'Bob', [
    ['2025-06-09T13:00:00.000Z', '2025-06-09T16:00:00.000Z'],
  ]);

  const results = rankMeetingTimes({
    participants: [alice, bob],
    durationMin: 30,
    timezone: 'America/Edmonton',
    constraints: {},
  });

  expect(results.length).toBeGreaterThan(0);

  // Both should be in attendees for the top result
  const top = results[0];
  expect(top.attendeeIds).toContain('a');
  expect(top.attendeeIds).toContain('b');
  expect(top.score).toBe(1); // 100% coverage
});

// ─── Test 2: rankMeetingTimes returns empty for no overlap ────────────────────

test('rankMeetingTimes returns empty array when no overlapping windows exist', () => {
  const alice = makeParticipant('a', 'Alice', [
    ['2025-06-09T09:00:00.000Z', '2025-06-09T12:00:00.000Z'],
  ]);
  const bob = makeParticipant('b', 'Bob', [
    ['2025-06-09T14:00:00.000Z', '2025-06-09T17:00:00.000Z'],
  ]);

  const results = rankMeetingTimes({
    participants: [alice, bob],
    durationMin: 60,
    timezone: 'UTC',
    constraints: {},
  });

  expect(results).toEqual([]);
});

// ─── Test 3: Timezone conversion round-trip ───────────────────────────────────

test('toUTC and toLocal correctly round-trip a datetime through timezone conversion', () => {
  const tz = 'America/Edmonton'; // UTC-6 (MDT) or UTC-7 (MST)
  const localDatetime = '2025-06-09 09:00'; // June = MDT = UTC-6

  const utc = toUTC(localDatetime, tz);
  const backToLocal = toLocal(utc, tz);

  // Should convert 9am MDT to 15:00 UTC
  expect(utc).toContain('T15:00:00'); // 9am MDT = 3pm UTC

  // Round-trip: local hour should be 9
  expect(backToLocal.hour()).toBe(9);
  expect(backToLocal.minute()).toBe(0);
});

// ─── Test 4: Constraints filter removes avoided days ─────────────────────────

test('rankMeetingTimes excludes Friday slots when avoidDaysOfWeek includes 5', () => {
  // 2025-06-13 is a Friday (day 5)
  const alice = makeParticipant('a', 'Alice', [
    ['2025-06-13T14:00:00.000Z', '2025-06-13T17:00:00.000Z'], // Friday
    ['2025-06-10T14:00:00.000Z', '2025-06-10T17:00:00.000Z'], // Tuesday
  ]);

  const results = rankMeetingTimes({
    participants: [alice],
    durationMin: 30,
    timezone: 'UTC',
    constraints: { avoidDaysOfWeek: [5] }, // avoid Fridays
  });

  const hasFriday = results.some(r => {
    const date = new Date(r.startUTC);
    return date.getUTCDay() === 5;
  });

  expect(hasFriday).toBe(false);
  expect(results.length).toBeGreaterThan(0); // Tuesday slots remain
});

// ─── Test 5: parseConstraints correctly parses natural language ───────────────

test('parseConstraints correctly parses afternoon preference and day avoidance', () => {
  const result1 = parseConstraints('prefer afternoons please');
  expect(result1.preferTimeOfDay).toBe('afternoon');

  const result2 = parseConstraints('avoid Fridays if possible');
  expect(result2.avoidDaysOfWeek).toContain(5);

  const result3 = parseConstraints('make it this week only');
  expect(result3.dateRangeStart).toBeDefined();
  expect(result3.dateRangeEnd).toBeDefined();

  const result4 = parseConstraints('prefer mornings and avoid Mondays');
  expect(result4.preferTimeOfDay).toBe('morning');
  expect(result4.avoidDaysOfWeek).toContain(1);
});