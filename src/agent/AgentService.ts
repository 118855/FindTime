import { generateId } from '../utils/id';
import {
  Participant,
  MeetingOption,
  ChatMessage,
  Constraints,
  ConflictSummary,
} from '../domain/models';
import { rankMeetingTimes } from './tools/rankMeetingTimes';
import { summarizeConflicts } from './tools/summarizeConflicts';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface ProposeResult {
  options: MeetingOption[];
  agentMessage: ChatMessage;
}

export interface RefineResult {
  options: MeetingOption[];
  agentMessage: ChatMessage;
}

// Streaming callback — called with each new chunk of text
export type StreamCallback = (chunk: string, done: boolean) => void;

// ─── AgentService ─────────────────────────────────────────────────────────────

export class AgentService {
  // Tool call 1: propose top-3 times
  async propose(
    coordinationId: string,
    participants: Participant[],
    durationMin: number,
    timezone: string,
    onStream: StreamCallback,
  ): Promise<ProposeResult> {
    // Simulate "thinking" delay
    await delay(600);

    // Call tool
    const options = rankMeetingTimes({
      participants,
      durationMin,
      timezone,
      constraints: {},
    });

    const text = buildProposalText(options, participants, timezone);

    // Stream the response
    await streamText(text, onStream);

    const agentMessage: ChatMessage = {
      id: generateId(),
      coordinationId,
      role: 'agent',
      content: text,
      createdAtUTC: new Date().toISOString(),
    };

    return { options, agentMessage };
  }

  // Tool call 1 (refined): re-rank with new constraints from user message
  async refine(
    coordinationId: string,
    userMessage: string,
    participants: Participant[],
    durationMin: number,
    timezone: string,
    onStream: StreamCallback,
  ): Promise<RefineResult> {
    await delay(400);

    // Parse constraints from natural language
    const constraints = parseConstraints(userMessage);

    const options = rankMeetingTimes({
      participants,
      durationMin,
      timezone,
      constraints,
    });

    const text = buildRefinedText(options, constraints, participants, timezone, userMessage);

    await streamText(text, onStream);

    const agentMessage: ChatMessage = {
      id: generateId(),
      coordinationId,
      role: 'agent',
      content: text,
      createdAtUTC: new Date().toISOString(),
    };

    return { options, agentMessage };
  }

  // Tool call 2: summarize conflicts for confirmed time
  async summarize(
    participants: Participant[],
    chosenOption: MeetingOption,
    timezone: string,
  ): Promise<ConflictSummary> {
    await delay(300);
    return summarizeConflicts({ participants, chosenOption, timezone });
  }
}

// ─── Constraint Parser ────────────────────────────────────────────────────────
// Parses natural language follow-up messages into Constraints object

export function parseConstraints(message: string): Constraints {
  const lower = message.toLowerCase();
  const constraints: Constraints = {};

  // Time of day
  if (lower.includes('morning')) constraints.preferTimeOfDay = 'morning';
  else if (lower.includes('afternoon')) constraints.preferTimeOfDay = 'afternoon';
  else if (lower.includes('evening') || lower.includes('night')) constraints.preferTimeOfDay = 'evening';

  // Avoid days
  const dayMap: Record<string, number> = {
    sunday: 0, sun: 0,
    monday: 1, mon: 1,
    tuesday: 2, tue: 2,
    wednesday: 3, wed: 3,
    thursday: 4, thu: 4,
    friday: 5, fri: 5,
    saturday: 6, sat: 6,
  };

  const avoidDays: number[] = [];
  const avoidMatch = lower.match(/avoid\s+(\w+)/);
  if (avoidMatch) {
    const day = dayMap[avoidMatch[1]];
    if (day !== undefined) avoidDays.push(day);
  }
  // "no fridays" pattern
  for (const [name, num] of Object.entries(dayMap)) {
    if (lower.includes(`no ${name}`) || lower.includes(`not ${name}`)) {
      if (!avoidDays.includes(num)) avoidDays.push(num);
    }
  }
  if (avoidDays.length > 0) constraints.avoidDaysOfWeek = avoidDays;

  // "this week" — limit to next 7 days
  if (lower.includes('this week')) {
    const now = new Date();
    constraints.dateRangeStart = now.toISOString();
    const nextWeek = new Date(now);
    nextWeek.setDate(now.getDate() + 7);
    constraints.dateRangeEnd = nextWeek.toISOString();
  }

  return constraints;
}

// ─── Text builders ────────────────────────────────────────────────────────────

function buildProposalText(
  options: MeetingOption[],
  participants: Participant[],
  timezone: string,
): string {
  if (options.length === 0) {
    return "I couldn't find any overlapping times. Try expanding availability windows or adding more participants.";
  }

  const intro = `I found ${options.length} possible time${options.length > 1 ? 's' : ''} for your ${participants.length}-person meeting:\n\n`;
  const details = options
    .map((o, i) => `${i + 1}. ${o.reasoning}`)
    .join('\n');
  const hint = '\n\nYou can ask me to "prefer mornings", "avoid Fridays", or "make it this week only".';

  return intro + details + hint;
}

function buildRefinedText(
  options: MeetingOption[],
  constraints: Constraints,
  participants: Participant[],
  timezone: string,
  userMessage: string,
): string {
  if (options.length === 0) {
    return `With your preference ("${userMessage}"), I couldn't find matching slots. Here are the best options without that filter — or try relaxing the constraint.`;
  }

  const appliedFilters: string[] = [];
  if (constraints.preferTimeOfDay) appliedFilters.push(`${constraints.preferTimeOfDay}s preferred`);
  if (constraints.avoidDaysOfWeek?.length) appliedFilters.push('certain days excluded');
  if (constraints.dateRangeEnd) appliedFilters.push('this week only');

  const filterNote = appliedFilters.length > 0
    ? `Applied: ${appliedFilters.join(', ')}.\n\n`
    : '';

  const details = options
    .map((o, i) => `${i + 1}. ${o.reasoning}`)
    .join('\n');

  return `${filterNote}Updated suggestions:\n\n${details}`;
}

// ─── Streaming simulation ─────────────────────────────────────────────────────

async function streamText(text: string, onStream: StreamCallback): Promise<void> {
  const words = text.split(' ');
  let buffer = '';

  for (let i = 0; i < words.length; i++) {
    buffer += (i === 0 ? '' : ' ') + words[i];
    onStream(buffer, false);
    await delay(30); // ~30ms per word = natural reading pace
  }

  onStream(buffer, true);
}

function delay(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// ─── Singleton ────────────────────────────────────────────────────────────────

export const agentService = new AgentService();