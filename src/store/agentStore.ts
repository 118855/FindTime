import { create } from 'zustand';
import * as SQLite from 'expo-sqlite';
import { generateId } from '../utils/id';
import { MeetingOption, ChatMessage, Participant } from '../domain/models';
import { agentService } from '../agent/AgentService';
import {
  saveMeetingOptions,
  getMeetingOptions,
  insertChatMessage,
  getChatMessages,
  saveConfirmedOption,
  getConfirmedOption,
} from '../db/repositories';

interface AgentState {
  options: MeetingOption[];
  messages: ChatMessage[];
  confirmedOption: MeetingOption | null;
  isStreaming: boolean;
  streamingText: string;
  error: string | null;

  // Actions
  loadFromDb: (db: SQLite.SQLiteDatabase, coordinationId: string) => Promise<void>;
  propose: (
    db: SQLite.SQLiteDatabase,
    coordinationId: string,
    participants: Participant[],
    durationMin: number,
    timezone: string,
  ) => Promise<void>;
  refine: (
    db: SQLite.SQLiteDatabase,
    coordinationId: string,
    userMessage: string,
    participants: Participant[],
    durationMin: number,
    timezone: string,
  ) => Promise<void>;
  confirmOption: (
    db: SQLite.SQLiteDatabase,
    coordinationId: string,
    option: MeetingOption,
  ) => Promise<void>;
  reset: () => void;
}

export const useAgentStore = create<AgentState>((set, get) => ({
  options: [],
  messages: [],
  confirmedOption: null,
  isStreaming: false,
  streamingText: '',
  error: null,

  loadFromDb: async (db, coordinationId) => {
    const [options, messages] = await Promise.all([
      getMeetingOptions(db, coordinationId),
      getChatMessages(db, coordinationId),
    ]);
    const confirmedId = await getConfirmedOption(db, coordinationId);
    const confirmedOption = confirmedId
      ? options.find(o => o.id === confirmedId) ?? null
      : null;
    set({ options, messages, confirmedOption });
  },

  propose: async (db, coordinationId, participants, durationMin, timezone) => {
    set({ isStreaming: true, streamingText: '', error: null });

    try {
      const { options, agentMessage } = await agentService.propose(
        coordinationId,
        participants,
        durationMin,
        timezone,
        (chunk, done) => {
          set({ streamingText: chunk, isStreaming: !done });
        },
      );

      // Persist
      await saveMeetingOptions(db, coordinationId, options);
      await insertChatMessage(db, agentMessage);

      set(state => ({
        options,
        messages: [...state.messages, agentMessage],
        isStreaming: false,
        streamingText: '',
      }));
    } catch (e: any) {
      set({ error: e.message, isStreaming: false });
    }
  },

  refine: async (db, coordinationId, userMessage, participants, durationMin, timezone) => {
    // Add user message immediately
    const userMsg: ChatMessage = {
      id: generateId(),
      coordinationId,
      role: 'user',
      content: userMessage,
      createdAtUTC: new Date().toISOString(),
    };
    await insertChatMessage(db, userMsg);
    set(state => ({
      messages: [...state.messages, userMsg],
      isStreaming: true,
      streamingText: '',
      error: null,
    }));

    try {
      const { options, agentMessage } = await agentService.refine(
        coordinationId,
        userMessage,
        participants,
        durationMin,
        timezone,
        (chunk, done) => {
          set({ streamingText: chunk, isStreaming: !done });
        },
      );

      await saveMeetingOptions(db, coordinationId, options);
      await insertChatMessage(db, agentMessage);

      set(state => ({
        options,
        messages: [...state.messages, agentMessage],
        isStreaming: false,
        streamingText: '',
      }));
    } catch (e: any) {
      set({ error: e.message, isStreaming: false });
    }
  },

  confirmOption: async (db, coordinationId, option) => {
    await saveConfirmedOption(db, coordinationId, option.id);
    set({ confirmedOption: option });
  },

  reset: () => set({
    options: [],
    messages: [],
    confirmedOption: null,
    isStreaming: false,
    streamingText: '',
    error: null,
  }),
}));