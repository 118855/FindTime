import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import {
  ConflictSummaryInput,
  ConflictSummary,
} from '../../domain/models';
import { formatDateTime } from '../../utils/time';

dayjs.extend(utc);

// ─── Tool: summarizeConflicts ─────────────────────────────────────────────────
// Given a chosen time slot, explains who can/can't attend and why.

export function summarizeConflicts(input: ConflictSummaryInput): ConflictSummary {
  const { participants, chosenOption, timezone } = input;

  const canAttend: string[] = [];
  const conflicts: ConflictSummary['conflicts'] = [];

  for (const participant of participants) {
    const hasAvailability = participant.availability.length > 0;

    if (!hasAvailability) {
      conflicts.push({
        participantId: participant.id,
        reason: `${firstName(participant.name)} has not submitted availability.`,
      });
      continue;
    }

    const fitsSlot = participant.availability.some(window => {
      const slotStart = dayjs.utc(chosenOption.startUTC);
      const slotEnd = dayjs.utc(chosenOption.endUTC);
      const windowStart = dayjs.utc(window.startUTC);
      const windowEnd = dayjs.utc(window.endUTC);

      return (
        !slotStart.isBefore(windowStart) &&
        !slotEnd.isAfter(windowEnd)
      );
    });

    if (fitsSlot) {
      canAttend.push(participant.id);
    } else {
      conflicts.push({
        participantId: participant.id,
        reason: buildConflictReason(
          participant.name,
          chosenOption.startUTC,
          chosenOption.endUTC,
          timezone,
        ),
      });
    }
  }

  const formattedSlot = formatSlot(
    chosenOption.startUTC,
    chosenOption.endUTC,
    timezone,
  );

  const summaryText = buildSummaryText(
    canAttend,
    conflicts,
    participants,
    formattedSlot,
  );

  return { canAttend, conflicts, summaryText };
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function buildConflictReason(
  name: string,
  startUTC: string,
  endUTC: string,
  timezone: string,
): string {
  return `${firstName(name)} is not available for ${formatSlot(startUTC, endUTC, timezone)}.`;
}

function buildSummaryText(
  canAttend: string[],
  conflicts: ConflictSummary['conflicts'],
  participants: Array<{ id: string; name: string }>,
  formattedSlot: string,
): string {
  const total = participants.length;
  const attending = canAttend.length;

  if (attending === total) {
    return `✓ Confirmed for ${formattedSlot}. All ${total}/${total} participants are available.`;
  }

  if (attending === 0) {
    return `⚠ No participants are available for ${formattedSlot}. Please choose a different time.`;
  }

  const attendingNames = participants
    .filter(participant => canAttend.includes(participant.id))
    .map(participant => firstName(participant.name))
    .join(', ');

  const conflictDetails = conflicts.map(conflict => conflict.reason).join(' ');

  return `${attending}/${total} participants can attend ${formattedSlot}. Available: ${attendingNames}. ${conflictDetails}`;
}

function formatSlot(
  startUTC: string,
  endUTC: string,
  timezone: string,
): string {
  const startLabel = formatDateTime(startUTC, timezone);
  const endLabel = formatTimeOnly(endUTC, timezone);

  return `${startLabel}–${endLabel}`;
}

function formatTimeOnly(utcIso: string, timezone: string): string {
  const full = formatDateTime(utcIso, timezone);
  const parts = full.split('·');
  return parts.length > 1 ? parts[1].trim() : full;
}

function firstName(name: string): string {
  return name.split(' ')[0];
}