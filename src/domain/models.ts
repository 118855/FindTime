// ─── Core Domain Models ───────────────────────────────────────────────────────
// All timestamps stored as ISO 8601 UTC strings: "2025-06-09T14:00:00.000Z"
// Timezone stored as IANA string: "America/Edmonton"

export type CoordinationStatus = 'draft' | 'collecting' | 'proposed' | 'confirmed';
export type ParticipantStatus = 'pending' | 'confirmed' | 'declined';
export type MessageRole = 'user' | 'agent';

// ─── Time ─────────────────────────────────────────────────────────────────────

export interface TimeWindow {
  id: string;
  participantId: string;
  startUTC: string; // ISO UTC
  endUTC: string;   // ISO UTC
}

// ─── Participants ──────────────────────────────────────────────────────────────

export interface Participant {
  id: string;
  coordinationId: string;
  name: string;
  status: ParticipantStatus;
  availability: TimeWindow[];
}

// ─── Coordination ─────────────────────────────────────────────────────────────

export interface Coordination {
  id: string;
  title: string;
  durationMin: 15 | 30 | 60;
  timezone: string;       // IANA: "America/Edmonton"
  status: CoordinationStatus;
  createdAtUTC: string;
  participants: Participant[];
}

// ─── Agent ────────────────────────────────────────────────────────────────────

export interface MeetingOption {
  id: string;
  startUTC: string;
  endUTC: string;
  score: number;          // 0–1, higher is better
  attendeeIds: string[];  // participants who are free
  reasoning: string;      // human-readable explanation
}

export interface ChatMessage {
  id: string;
  coordinationId: string;
  role: MessageRole;
  content: string;
  createdAtUTC: string;
  isStreaming?: boolean;
}

// ─── Agent Tool Contracts ─────────────────────────────────────────────────────

export interface Constraints {
  preferTimeOfDay?: 'morning' | 'afternoon' | 'evening'; // before 12 / 12–17 / after 17
  avoidDaysOfWeek?: number[];   // 0=Sun, 1=Mon ... 6=Sat
  dateRangeStart?: string;      // ISO UTC
  dateRangeEnd?: string;        // ISO UTC
}

export interface RankMeetingTimesInput {
  participants: Participant[];
  durationMin: number;
  timezone: string;
  constraints: Constraints;
}

export interface ConflictSummaryInput {
  participants: Participant[];
  chosenOption: MeetingOption;
  timezone: string;
}

export interface ConflictSummary {
  canAttend: string[];    // participant ids
  conflicts: Array<{ participantId: string; reason: string }>;
  summaryText: string;
}

// ─── Mock Contacts (for participant picker) ───────────────────────────────────

export const MOCK_CONTACTS: Array<{ id: string; name: string }> = [
  { id: 'contact-1', name: 'Alice Johnson' },
  { id: 'contact-2', name: 'Bob Smith' },
  { id: 'contact-3', name: 'Carol White' },
  { id: 'contact-4', name: 'David Lee' },
  { id: 'contact-5', name: 'Emma Davis' },
];
