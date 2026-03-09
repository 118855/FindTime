import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import timezonePlugin from 'dayjs/plugin/timezone';
import { generateId } from '../../utils/id';
import {
  Participant,
  MeetingOption,
  Constraints,
  RankMeetingTimesInput,
} from '../../domain/models';
import { localHour, formatDateTime } from '../../utils/time';

dayjs.extend(utc);
dayjs.extend(timezonePlugin);

// ─── Tool: rankMeetingTimes ───────────────────────────────────────────────────
//
// Algorithm:
//   1. Find real intersection ranges across ALL participants
//   2. Slide through each range with step = durationMin  ← BUG FIX (was 30)
//   3. Apply constraint filters
//   4. Deduplicate EXACT duplicates only  ← BUG FIX (was "within 30 min")
//   5. Return top 3
//
// Example: both free 15:00–16:30, durationMin=15
//   slots: 15:00, 15:15, 15:30, 15:45, 16:00, 16:15 → 6 candidates
//   OLD (step=30): 15:00, 15:30, 16:00 → only 3 (missed half) ✗

export function rankMeetingTimes(input: RankMeetingTimesInput): MeetingOption[] {
  const { participants, durationMin, timezone: tz, constraints } = input;

  if (participants.length === 0) return [];

  // Only intersect participants who have submitted availability
  const active = participants.filter(p => p.availability.length > 0);
  if (active.length === 0) return [];

  // Step 1: find ranges where ALL active participants overlap
  const overlapRanges = findFullOverlapRanges(active);
  if (overlapRanges.length === 0) return [];

  // Step 2: slide through overlaps → candidate slots
  const candidates = expandToSlots(overlapRanges, durationMin);
  if (candidates.length === 0) return [];

  // Step 3: apply constraints
  const filtered = candidates.filter(s =>
    passesConstraints(s.startUTC, tz, constraints),
  );

  // Honest empty state — do NOT fall back silently
  if (filtered.length === 0) return [];

  // Step 4: deduplicate exact pairs
  const unique = deduplicateExact(filtered);

  // Step 5: build options, return top 3
  return unique.slice(0, 3).map(slot => buildOption(slot, participants, tz));
}

// ─── Step 1 ───────────────────────────────────────────────────────────────────

interface TimeRange { startUTC: string; endUTC: string }

function findFullOverlapRanges(participants: Participant[]): TimeRange[] {
  let current: TimeRange[] = participants[0].availability.map(w => ({
    startUTC: w.startUTC,
    endUTC: w.endUTC,
  }));

  for (let i = 1; i < participants.length; i++) {
    const next: TimeRange[] = participants[i].availability.map(w => ({
      startUTC: w.startUTC,
      endUTC: w.endUTC,
    }));
    current = intersect(current, next);
    if (current.length === 0) return [];
  }

  return mergeRanges(current);
}

function intersect(a: TimeRange[], b: TimeRange[]): TimeRange[] {
  const result: TimeRange[] = [];
  for (const ra of a) {
    for (const rb of b) {
      const start = dayjs.utc(ra.startUTC).isAfter(dayjs.utc(rb.startUTC))
        ? ra.startUTC : rb.startUTC;
      const end = dayjs.utc(ra.endUTC).isBefore(dayjs.utc(rb.endUTC))
        ? ra.endUTC : rb.endUTC;
      if (dayjs.utc(start).isBefore(dayjs.utc(end))) {
        result.push({ startUTC: start, endUTC: end });
      }
    }
  }
  return mergeRanges(result);
}

function mergeRanges(ranges: TimeRange[]): TimeRange[] {
  if (ranges.length === 0) return [];
  const sorted = [...ranges].sort((a, b) =>
    dayjs.utc(a.startUTC).diff(dayjs.utc(b.startUTC)),
  );
  const merged: TimeRange[] = [{ ...sorted[0] }];
  for (let i = 1; i < sorted.length; i++) {
    const last = merged[merged.length - 1];
    const curr = sorted[i];
    if (!dayjs.utc(curr.startUTC).isAfter(dayjs.utc(last.endUTC))) {
      if (dayjs.utc(curr.endUTC).isAfter(dayjs.utc(last.endUTC))) {
        last.endUTC = curr.endUTC;
      }
    } else {
      merged.push({ ...curr });
    }
  }
  return merged;
}

// ─── Step 2 ───────────────────────────────────────────────────────────────────

function expandToSlots(ranges: TimeRange[], durationMin: number): TimeRange[] {
  const slots: TimeRange[] = [];
  // FIX: step = durationMin, not 30
  const stepMin = durationMin;

  for (const range of ranges) {
    let cursor = dayjs.utc(range.startUTC);
    const end = dayjs.utc(range.endUTC);

    while (true) {
      const slotEnd = cursor.add(durationMin, 'minute');
      if (slotEnd.isAfter(end)) break;
      slots.push({
        startUTC: cursor.toISOString(),
        endUTC: slotEnd.toISOString(),
      });
      cursor = cursor.add(stepMin, 'minute');
    }
  }

  return slots;
}

// ─── Step 3 ───────────────────────────────────────────────────────────────────

function passesConstraints(startUTC: string, tz: string, constraints: Constraints): boolean {
  const hour = localHour(startUTC, tz);
  // FIX: compute day-of-week in coordination timezone, not UTC
  const dayOfWeek = dayjs.utc(startUTC).tz(tz).day();

  if (constraints.preferTimeOfDay) {
    if (constraints.preferTimeOfDay === 'morning' && hour >= 12) return false;
    if (constraints.preferTimeOfDay === 'afternoon' && (hour < 12 || hour >= 17)) return false;
    if (constraints.preferTimeOfDay === 'evening' && hour < 17) return false;
  }

  if (constraints.avoidDaysOfWeek?.includes(dayOfWeek)) return false;

  if (constraints.dateRangeStart &&
    dayjs.utc(startUTC).isBefore(dayjs.utc(constraints.dateRangeStart))) return false;
  if (constraints.dateRangeEnd &&
    dayjs.utc(startUTC).isAfter(dayjs.utc(constraints.dateRangeEnd))) return false;

  return true;
}

// ─── Step 4 ───────────────────────────────────────────────────────────────────

function deduplicateExact(slots: TimeRange[]): TimeRange[] {
  // FIX: exact dedup only — old "within 30 min" collapsed 15:00 and 15:15 into one
  const seen = new Set<string>();
  return slots.filter(slot => {
    const key = `${slot.startUTC}|${slot.endUTC}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

// ─── Step 5 ───────────────────────────────────────────────────────────────────

function buildOption(slot: TimeRange, participants: Participant[], tz: string): MeetingOption {
  const attendeeIds = participants.map(p => p.id);
  return {
    id: generateId(),
    startUTC: slot.startUTC,
    endUTC: slot.endUTC,
    score: 1,
    attendeeIds,
    reasoning: buildReasoning(slot, participants, tz),
  };
}

function buildReasoning(slot: TimeRange, participants: Participant[], tz: string): string {
  const startLabel = formatDateTime(slot.startUTC, tz);
  const endLabel = formatTimeOnly(slot.endUTC, tz);
  const names = participants.map(p => p.name.split(' ')[0]).join(', ');
  const n = participants.length;
  return `${startLabel}–${endLabel} · ${n}/${n} available (${names})`;
}

function formatTimeOnly(utcIso: string, tz: string): string {
  const full = formatDateTime(utcIso, tz);
  const parts = full.split('·');
  return parts.length > 1 ? parts[1].trim() : full;
}