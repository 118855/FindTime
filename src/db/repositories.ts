import * as SQLite from 'expo-sqlite';
import {
  Coordination,
  Participant,
  TimeWindow,
  ChatMessage,
  MeetingOption,
  CoordinationStatus,
  ParticipantStatus,
} from '../domain/models';

// ─── Coordination Repository ──────────────────────────────────────────────────

export async function insertCoordination(
  db: SQLite.SQLiteDatabase,
  c: Omit<Coordination, 'participants'>,
): Promise<void> {
  await db.runAsync(
    `INSERT INTO coordinations (id, title, duration_min, timezone, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [c.id, c.title, c.durationMin, c.timezone, c.status, c.createdAtUTC],
  );
}

export async function getAllCoordinations(
  db: SQLite.SQLiteDatabase,
): Promise<Coordination[]> {
  const rows = await db.getAllAsync<any>(
    `SELECT * FROM coordinations ORDER BY created_at DESC`,
  );
  const result: Coordination[] = [];
  for (const row of rows) {
    const participants = await getParticipantsForCoordination(db, row.id);
    result.push(rowToCoordination(row, participants));
  }
  return result;
}

export async function getCoordination(
  db: SQLite.SQLiteDatabase,
  id: string,
): Promise<Coordination | null> {
  const row = await db.getFirstAsync<any>(
    `SELECT * FROM coordinations WHERE id = ?`,
    [id],
  );
  if (!row) return null;
  const participants = await getParticipantsForCoordination(db, id);
  return rowToCoordination(row, participants);
}

export async function updateCoordinationStatus(
  db: SQLite.SQLiteDatabase,
  id: string,
  status: CoordinationStatus,
): Promise<void> {
  await db.runAsync(
    `UPDATE coordinations SET status = ? WHERE id = ?`,
    [status, id],
  );
}

// ─── Participant Repository ───────────────────────────────────────────────────

export async function insertParticipant(
  db: SQLite.SQLiteDatabase,
  p: Omit<Participant, 'availability'>,
): Promise<void> {
  await db.runAsync(
    `INSERT INTO participants (id, coordination_id, name, status) VALUES (?, ?, ?, ?)`,
    [p.id, p.coordinationId, p.name, p.status],
  );
}

export async function getParticipantsForCoordination(
  db: SQLite.SQLiteDatabase,
  coordinationId: string,
): Promise<Participant[]> {
  const rows = await db.getAllAsync<any>(
    `SELECT * FROM participants WHERE coordination_id = ?`,
    [coordinationId],
  );
  const result: Participant[] = [];
  for (const row of rows) {
    const availability = await getTimeWindowsForParticipant(db, row.id);
    result.push({ ...rowToParticipant(row), availability });
  }
  return result;
}

export async function updateParticipantStatus(
  db: SQLite.SQLiteDatabase,
  id: string,
  status: ParticipantStatus,
): Promise<void> {
  await db.runAsync(
    `UPDATE participants SET status = ? WHERE id = ?`,
    [status, id],
  );
}

// ─── TimeWindow Repository ────────────────────────────────────────────────────

export async function insertTimeWindow(
  db: SQLite.SQLiteDatabase,
  w: TimeWindow,
): Promise<void> {
  await db.runAsync(
    `INSERT INTO time_windows (id, participant_id, start_utc, end_utc) VALUES (?, ?, ?, ?)`,
    [w.id, w.participantId, w.startUTC, w.endUTC],
  );
}

export async function deleteTimeWindow(
  db: SQLite.SQLiteDatabase,
  id: string,
): Promise<void> {
  await db.runAsync(`DELETE FROM time_windows WHERE id = ?`, [id]);
}

export async function getTimeWindowsForParticipant(
  db: SQLite.SQLiteDatabase,
  participantId: string,
): Promise<TimeWindow[]> {
  const rows = await db.getAllAsync<any>(
    `SELECT * FROM time_windows WHERE participant_id = ? ORDER BY start_utc`,
    [participantId],
  );
  return rows.map(rowToTimeWindow);
}

// ─── ChatMessage Repository ───────────────────────────────────────────────────

export async function insertChatMessage(
  db: SQLite.SQLiteDatabase,
  m: ChatMessage,
): Promise<void> {
  await db.runAsync(
    `INSERT INTO chat_messages (id, coordination_id, role, content, created_at) VALUES (?, ?, ?, ?, ?)`,
    [m.id, m.coordinationId, m.role, m.content, m.createdAtUTC],
  );
}

export async function getChatMessages(
  db: SQLite.SQLiteDatabase,
  coordinationId: string,
): Promise<ChatMessage[]> {
  const rows = await db.getAllAsync<any>(
    `SELECT * FROM chat_messages WHERE coordination_id = ? ORDER BY created_at`,
    [coordinationId],
  );
  return rows.map(rowToChatMessage);
}

// ─── MeetingOption Repository ─────────────────────────────────────────────────

export async function saveMeetingOptions(
  db: SQLite.SQLiteDatabase,
  coordinationId: string,
  options: MeetingOption[],
): Promise<void> {
  // Clear previous options
  await db.runAsync(
    `DELETE FROM meeting_options WHERE coordination_id = ?`,
    [coordinationId],
  );
  for (const o of options) {
    await db.runAsync(
      `INSERT INTO meeting_options (id, coordination_id, start_utc, end_utc, score, attendee_ids, reasoning)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [o.id, coordinationId, o.startUTC, o.endUTC, o.score, JSON.stringify(o.attendeeIds), o.reasoning],
    );
  }
}

export async function getMeetingOptions(
  db: SQLite.SQLiteDatabase,
  coordinationId: string,
): Promise<MeetingOption[]> {
  const rows = await db.getAllAsync<any>(
    `SELECT * FROM meeting_options WHERE coordination_id = ? ORDER BY score DESC`,
    [coordinationId],
  );
  return rows.map(rowToMeetingOption);
}

export async function saveConfirmedOption(
  db: SQLite.SQLiteDatabase,
  coordinationId: string,
  optionId: string,
): Promise<void> {
  await db.runAsync(
    `INSERT OR REPLACE INTO confirmed_option (coordination_id, option_id) VALUES (?, ?)`,
    [coordinationId, optionId],
  );
}

export async function getConfirmedOption(
  db: SQLite.SQLiteDatabase,
  coordinationId: string,
): Promise<string | null> {
  const row = await db.getFirstAsync<any>(
    `SELECT option_id FROM confirmed_option WHERE coordination_id = ?`,
    [coordinationId],
  );
  return row?.option_id ?? null;
}

// ─── Row mappers ──────────────────────────────────────────────────────────────

function rowToCoordination(row: any, participants: Participant[]): Coordination {
  return {
    id: row.id,
    title: row.title,
    durationMin: row.duration_min,
    timezone: row.timezone,
    status: row.status,
    createdAtUTC: row.created_at,
    participants,
  };
}

function rowToParticipant(row: any): Omit<Participant, 'availability'> {
  return {
    id: row.id,
    coordinationId: row.coordination_id,
    name: row.name,
    status: row.status,
    availability: [],
  };
}

function rowToTimeWindow(row: any): TimeWindow {
  return {
    id: row.id,
    participantId: row.participant_id,
    startUTC: row.start_utc,
    endUTC: row.end_utc,
  };
}

function rowToChatMessage(row: any): ChatMessage {
  return {
    id: row.id,
    coordinationId: row.coordination_id,
    role: row.role,
    content: row.content,
    createdAtUTC: row.created_at,
  };
}

function rowToMeetingOption(row: any): MeetingOption {
  return {
    id: row.id,
    startUTC: row.start_utc,
    endUTC: row.end_utc,
    score: row.score,
    attendeeIds: JSON.parse(row.attendee_ids),
    reasoning: row.reasoning,
  };
}
