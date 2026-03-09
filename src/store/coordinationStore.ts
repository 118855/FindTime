import { create } from 'zustand';
import { generateId } from '../utils/id';
import * as SQLite from 'expo-sqlite';
import {
  Coordination,
  Participant,
  TimeWindow,
  MOCK_CONTACTS,
} from '../domain/models';
import {
  insertCoordination,
  getAllCoordinations,
  getCoordination,
  insertParticipant,
  insertTimeWindow,
  deleteTimeWindow,
  updateCoordinationStatus,
} from '../db/repositories';

interface CoordinationState {
  coordinations: Coordination[];
  current: Coordination | null;
  isLoading: boolean;
  error: string | null;

  // Actions
  loadAll: (db: SQLite.SQLiteDatabase) => Promise<void>;
  loadOne: (db: SQLite.SQLiteDatabase, id: string) => Promise<void>;
  createCoordination: (
    db: SQLite.SQLiteDatabase,
    data: {
      title: string;
      durationMin: 15 | 30 | 60;
      timezone: string;
      participantIds: string[];
    },
  ) => Promise<string>; // returns id
  addTimeWindow: (
    db: SQLite.SQLiteDatabase,
    participantId: string,
    startUTC: string,
    endUTC: string,
  ) => Promise<void>;
  removeTimeWindow: (db: SQLite.SQLiteDatabase, windowId: string) => Promise<void>;
  advanceStatus: (db: SQLite.SQLiteDatabase, id: string) => Promise<void>;
}

export const useCoordinationStore = create<CoordinationState>((set, get) => ({
  coordinations: [],
  current: null,
  isLoading: false,
  error: null,

  loadAll: async (db) => {
    set({ isLoading: true, error: null });
    try {
      const coordinations = await getAllCoordinations(db);
      set({ coordinations, isLoading: false });
    } catch (e: any) {
      set({ error: e.message, isLoading: false });
    }
  },

  loadOne: async (db, id) => {
    set({ isLoading: true, error: null });
    try {
      const current = await getCoordination(db, id);
      set({ current, isLoading: false });
    } catch (e: any) {
      set({ error: e.message, isLoading: false });
    }
  },

  createCoordination: async (db, { title, durationMin, timezone, participantIds }) => {
    const id = generateId();
    const now = new Date().toISOString();

    const coordination: Omit<Coordination, 'participants'> = {
      id,
      title,
      durationMin,
      timezone,
      status: 'collecting',
      createdAtUTC: now,
    };

    await insertCoordination(db, coordination);

    // Insert selected participants
    for (const contactId of participantIds) {
      const contact = MOCK_CONTACTS.find(c => c.id === contactId);
      if (!contact) continue;
      const participant: Omit<Participant, 'availability'> = {
        id: generateId(),
        coordinationId: id,
        name: contact.name,
        status: 'pending',
        availability: [],
      };
      await insertParticipant(db, participant);
    }

    // Reload list
    await get().loadAll(db);
    return id;
  },

  addTimeWindow: async (db, participantId, startUTC, endUTC) => {
    const window: TimeWindow = {
      id: generateId(),
      participantId,
      startUTC,
      endUTC,
    };
    await insertTimeWindow(db, window);

    // Reload current coordination
    const current = get().current;
    if (current) await get().loadOne(db, current.id);
  },

  removeTimeWindow: async (db, windowId) => {
    await deleteTimeWindow(db, windowId);
    const current = get().current;
    if (current) await get().loadOne(db, current.id);
  },

  advanceStatus: async (db, id) => {
    const statusFlow: Record<string, Coordination['status']> = {
      draft: 'collecting',
      collecting: 'proposed',
      proposed: 'confirmed',
    };
    const current = get().current;
    if (!current) return;
    const next = statusFlow[current.status];
    if (next) await updateCoordinationStatus(db, id, next);
    await get().loadOne(db, id);
  },
}));