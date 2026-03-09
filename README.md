# 📅 FindTime — AI Meeting Coordinator

> A React Native mobile app that helps 2–5 people coordinate a meeting time through an AI agent. The agent analyzes availability, proposes top-3 time slots with reasoning, and refines suggestions based on natural language follow-ups.

---

## 🚀 Quick Start

```bash
# 1. Install dependencies
npm install

# 2. iOS only — install native pods
cd ios && pod install && cd ..

# 3. Start
npx expo start          # development build
npx expo run:ios        # native iOS simulator
npx expo run:android    # native Android emulator

# 4. Run tests
npm test
```

**Requirements:** Node 18+, Expo CLI, Xcode (iOS) or Android Studio (Android)

---

## 📱 User Flow

```
1. Create Coordination   →  title · duration (15/30/60 min) · timezone · participants
2. Collect Availability  →  each participant adds time windows via accordion UI
3. AI Proposes Times     →  agent streams top-3 slots + reasoning · chat refinement
4. Confirm               →  host selects a time · summary · participant statuses
```

---

## 🏗️ Architecture

```
┌──────────────────────────────────────────────────────┐
│                      UI Layer                        │
│                                                      │
│  HomeScreen  CreateCoordination  AvailabilityScreen  │
│  AgentScreen                     ConfirmationScreen  │
│                                                      │
│           Zustand (coordinationStore, agentStore)    │
└─────────────────────┬────────────────────────────────┘
                      │  calls
┌─────────────────────▼────────────────────────────────┐
│                   Domain Layer                       │
│                                                      │
│   models.ts          pure TypeScript types           │
│   utils/time.ts      UTC ↔ local timezone helpers    │
│   utils/theme.ts     design tokens                   │
└─────────────────────┬────────────────────────────────┘
                      │  implements
┌─────────────────────▼────────────────────────────────┐
│               Infrastructure Layer                   │
│                                                      │
│   db/schema.ts          SQLite schema + init         │
│   db/repositories.ts    all CRUD operations          │
│                                                      │
│   agent/AgentService.ts            orchestrator      │
│   agent/tools/rankMeetingTimes.ts  Tool 1            │
│   agent/tools/summarizeConflicts.ts  Tool 2          │
└──────────────────────────────────────────────────────┘
```

### Dependency rule
Arrows go **down only**. UI knows nothing about SQLite or the agent implementation. Domain models have zero React Native imports.

---

## 🤖 AI Agent Design

The agent layer is intentionally **framework-agnostic** — it can be swapped from stub to real LLM without touching any screen or store.

### Tool 1 — `rankMeetingTimes(availability, constraints)`
Finds the real intersection of all participants' availability windows, slides through overlaps with a step equal to `durationMin`, applies user constraints, and returns the top 3 ranked slots.

```
Overlap ranges → expand to slots (step = durationMin) → filter constraints → top 3
```

### Tool 2 — `summarizeConflicts(availability, chosenTime)`
For the confirmed slot, evaluates who can attend and who has a conflict, and returns a human-readable summary.

### Constraint parser
Natural language → structured `Constraints` object:

| Input | Parsed |
|---|---|
| `"prefer afternoons"` | `{ preferTimeOfDay: 'afternoon' }` |
| `"avoid Fridays"` | `{ avoidDaysOfWeek: [5] }` |
| `"this week only"` | `{ dateRangeStart, dateRangeEnd }` |

### Stub streaming
`AgentService` simulates word-by-word streaming with `setTimeout(30ms)` — same UX as a real LLM. Replacing with Claude/GPT requires only changing `AgentService.ts`.

---

## ⏱️ Time Handling

| Rule | Implementation |
|---|---|
| **Store in UTC** | All `TimeWindow`, `MeetingOption` timestamps are ISO 8601 UTC strings |
| **Timezone as IANA string** | `"America/Edmonton"`, not offset strings like `"UTC-6"` |
| **Convert only at display** | `utils/time.ts` is the single place for `toUTC()` / `toLocal()` |
| **Day-of-week in local tz** | Constraint filter uses `dayjs.utc(t).tz(tz).day()`, not UTC day |

---

## 🗂️ Project Structure

```
src/
├── domain/
│   └── models.ts              all TypeScript types
├── utils/
│   ├── time.ts                UTC ↔ local helpers (dayjs)
│   ├── theme.ts               colors, spacing, typography
│   └── id.ts                  UUID without crypto.getRandomValues
├── db/
│   ├── schema.ts              SQLite tables + PRAGMA setup
│   └── repositories.ts        typed CRUD for all entities
├── agent/
│   ├── AgentService.ts        orchestrator + constraint parser + streaming
│   └── tools/
│       ├── rankMeetingTimes.ts
│       └── summarizeConflicts.ts
├── store/
│   ├── coordinationStore.ts   Zustand
│   └── agentStore.ts          Zustand
├── screens/                   5 screens
├── navigation/
│   ├── RootNavigator.tsx
│   └── types.ts               typed RootStackParamList
└── app/
    └── DbProvider.tsx         SQLite context + initialization
```

---

## ⚖️ Tradeoffs

**Stub LLM instead of real API**
AgentService simulates streaming with `setTimeout`. The architecture is designed so that replacing it with Claude or GPT function calling requires changing only `AgentService.ts` — all stores, screens, and tools remain untouched.

**Mock contacts**
`MOCK_CONTACTS` are defined in `domain/models.ts`. In production this would use `expo-contacts` with a permission flow.

**Single-device availability input**
All participants submit availability on the same device. A real product would send deep links so each participant fills in their own availability from their phone.

**No optimistic updates**
DB writes complete before state updates to guarantee consistency. This adds ~10ms latency per action — acceptable for this use case.

**Accordion over tab navigator for availability**
React Navigation tabs would require a nested navigator, extra state coordination, and risk of picker bugs when switching tabs mid-interaction. A plain `ScrollView` with accordion sections is simpler, faster to build, and easier to test.

---

## 🔭 What I'd Do Next

1. **Real LLM integration** — pass availability as structured JSON in the system prompt, use Claude's function calling to invoke `rankMeetingTimes` and `summarizeConflicts` as actual tools
2. **Calendar read integration** — `expo-calendar` to auto-populate availability from the device calendar (bonus requirement)
3. **Push notifications** — `expo-notifications` local notification when a meeting is confirmed
4. **Participant invite flow** — generate a deep link per participant so each person submits availability from their own device
5. **Conflict resolution suggestions** — when no full overlap exists, agent suggests the "best partial" option and explains who would need to adjust
6. **Analytics events** — `proposed`, `refined`, `confirmed` lifecycle events for product metrics

---

## 🧪 Tests

```
__tests__/agent.test.ts

  ✓ rankMeetingTimes — finds correct overlap (two participants)
  ✓ rankMeetingTimes — returns empty array when no overlap exists
  ✓ Timezone round-trip: toUTC + toLocal (America/Edmonton / MDT)
  ✓ Constraint filter: avoidDaysOfWeek removes all Friday slots
  ✓ parseConstraints: parses afternoon preference + day avoidance from natural language
```

Run with:
```bash
npm test
```

---

## 🛠️ Tech Stack

| | |
|---|---|
| Framework | React Native + Expo (bare workflow) |
| Navigation | React Navigation v6 NativeStack |
| State | Zustand |
| Database | expo-sqlite (SQLite, WAL mode) |
| Time | dayjs + utc + timezone plugins |
| Language | TypeScript (strict) |
| Tests | Jest + jest-expo |
