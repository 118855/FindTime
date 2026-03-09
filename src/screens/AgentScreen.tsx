import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/types';
import { useAgentStore } from '../store/agentStore';
import { useCoordinationStore } from '../store/coordinationStore';
import { useDb } from '../app/DbProvider';
import { MeetingOption, ChatMessage } from '../domain/models';
import { Colors, Spacing, Radius, Shadow, Typography } from '../utils/theme';
import { formatDateTime, formatTime, tzAbbr } from '../utils/time';

type Props = NativeStackScreenProps<RootStackParamList, 'Agent'>;

export default function AgentScreen({ navigation, route }: Props) {
  const { coordinationId } = route.params;
  const db = useDb();

  const { current, loadOne } = useCoordinationStore();
  const {
    options,
    messages,
    isStreaming,
    streamingText,
    propose,
    refine,
    confirmOption,
    reset,           // ← needed to clear stale state on re-focus
  } = useAgentStore();

  const [inputText, setInputText] = useState('');
  const [hasFinished, setHasFinished] = useState(false);
  const isRunningRef = useRef(false);
  const scrollRef = useRef<ScrollView>(null);

  // ── Reset + re-propose every time screen is focused ──────────────────────
  // This covers: first visit AND returning from Availability after editing slots.
  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', () => {
      // Clear previous results so we always get fresh proposals
      isRunningRef.current = false;
      setHasFinished(false);
      setInputText('');
      reset();
    });
    return unsubscribe;
  }, [navigation, reset]);

  // ── Load coordination when not yet loaded or stale ───────────────────────
  useEffect(() => {
    loadOne(db, coordinationId);
  }, [db, coordinationId]);

  // ── Run propose once coordination is ready and reset is done ─────────────
  useEffect(() => {
    if (!current || current.id !== coordinationId) return;
    if (hasFinished || isRunningRef.current) return;

    isRunningRef.current = true;

    propose(
      db,
      coordinationId,
      current.participants,
      current.durationMin,
      current.timezone,
    ).finally(() => {
      setHasFinished(true);
      isRunningRef.current = false;
    });
  }, [current, coordinationId, hasFinished]);

  // ── Auto-scroll on new content ───────────────────────────────────────────
  useEffect(() => {
    const t = setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100);
    return () => clearTimeout(t);
  }, [messages.length, streamingText]);

  const handleSend = () => {
    if (!inputText.trim() || !current || isStreaming) return;
    const msg = inputText.trim();
    setInputText('');
    refine(db, coordinationId, msg, current.participants, current.durationMin, current.timezone);
  };

  const handleConfirm = async (option: MeetingOption) => {
    await confirmOption(db, coordinationId, option);
    navigation.navigate('Confirmation', { coordinationId, optionId: option.id });
  };

  const tz = current?.timezone ?? 'UTC';
  const totalParticipants = current?.participants.length ?? 0;

  const optionsLabel = useMemo(() => {
    const abbr = tzAbbr(tz);
    if (options.length === 1) return `BEST SUGGESTION · ${abbr}`;
    return `TOP ${options.length} SUGGESTIONS · ${abbr}`;
  }, [options.length, tz]);

  // ── Loading: coordination not ready yet ─────────────────────────────────
  if (!current || current.id !== coordinationId) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color={Colors.primary} />
        <Text style={styles.loadingText}>Loading…</Text>
      </View>
    );
  }

  // ── Loading: propose in progress ─────────────────────────────────────────
  if (!hasFinished) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color={Colors.primary} />
        <Text style={styles.loadingText}>Analyzing availability…</Text>
      </View>
    );
  }

  // ── Empty: no overlapping times found ────────────────────────────────────
  if (hasFinished && !isStreaming && options.length === 0) {
    return (
      <View style={styles.centered}>
        <Text style={styles.emptyEmoji}>😕</Text>
        <Text style={styles.emptyTitle}>No overlapping times</Text>
        <Text style={styles.emptyText}>
          No time slot works for everyone with the current availability.
        </Text>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => navigation.goBack()}
          activeOpacity={0.85}
        >
          <Text style={styles.backBtnText}>← Edit availability</Text>
        </TouchableOpacity>
      </View>
    );
  }

  // ── Ready ─────────────────────────────────────────────────────────────────
  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={88}
    >
      <View style={styles.container}>

        {/* Option cards */}
        {options.length > 0 && (
          <View style={styles.optionsSection}>
            <Text style={styles.optionsLabel}>{optionsLabel}</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.optionsScroll}
            >
              {options.map((option, index) => (
                <OptionCard
                  key={option.id}
                  option={option}
                  index={index}
                  timezone={tz}
                  totalParticipants={totalParticipants}
                  onConfirm={() => handleConfirm(option)}
                />
              ))}
            </ScrollView>
          </View>
        )}

        {/* Chat */}
        <ScrollView
          ref={scrollRef}
          style={styles.chatScroll}
          contentContainerStyle={styles.chatContent}
          keyboardShouldPersistTaps="handled"
        >
          {messages.map(message => (
            <MessageBubble key={message.id} message={message} />
          ))}

          {isStreaming && (
            <View style={styles.bubbleRow}>
              <View style={styles.agentAvatar}>
                <Text style={styles.agentAvatarText}>AI</Text>
              </View>
              <View style={styles.agentBubble}>
                {streamingText
                  ? <Text style={styles.agentText}>{streamingText}<BlinkCursor /></Text>
                  : <TypingIndicator />
                }
              </View>
            </View>
          )}
        </ScrollView>

        {/* Input */}
        <View style={styles.inputBar}>
          <View style={styles.inputWrap}>
            <TextInput
              style={styles.input}
              placeholder="Prefer afternoons, avoid Fridays…"
              placeholderTextColor={Colors.textTertiary}
              value={inputText}
              onChangeText={setInputText}
              multiline
              maxLength={200}
              editable={!isStreaming}
              returnKeyType="send"
              onSubmitEditing={handleSend}
            />
          </View>
          <TouchableOpacity
            style={[styles.sendBtn, (!inputText.trim() || isStreaming) && styles.sendBtnDisabled]}
            onPress={handleSend}
            disabled={!inputText.trim() || isStreaming}
          >
            <Text style={styles.sendIcon}>↑</Text>
          </TouchableOpacity>
        </View>

        {/* Hint chips */}
        {messages.length > 0 && options.length > 0 && !isStreaming && (
          <View style={styles.hintsRow}>
            {HINT_PROMPTS.map(hint => (
              <TouchableOpacity
                key={hint}
                style={styles.hintChip}
                onPress={() => setInputText(hint)}
              >
                <Text style={styles.hintText}>{hint}</Text>
              </TouchableOpacity>
            ))}
          </View>
        )}

      </View>
    </KeyboardAvoidingView>
  );
}

// ─── OptionCard ───────────────────────────────────────────────────────────────

function OptionCard({
  option,
  index,
  timezone,
  totalParticipants,
  onConfirm,
}: {
  option: MeetingOption;
  index: number;
  timezone: string;
  totalParticipants: number;
  onConfirm: () => void;
}) {
  const isTop = index === 0;
  const attending = option.attendeeIds.length;
  const coveragePct = totalParticipants > 0
    ? Math.round((attending / totalParticipants) * 100)
    : 100;

  return (
    <View style={[styles.optionCard, isTop && styles.optionCardTop]}>
      {isTop && (
        <View style={styles.bestBadge}>
          <Text style={styles.bestText}>⭐ Best match</Text>
        </View>
      )}
      <Text style={styles.optionDate}>{formatDateTime(option.startUTC, timezone)}</Text>
      <Text style={styles.optionEnd}>until {formatTime(option.endUTC, timezone)}</Text>
      <View style={styles.coverageRow}>
        <View style={[styles.coverageBar, { width: `${coveragePct}%` as any }]} />
      </View>
      <Text style={styles.coverageText}>{attending}/{totalParticipants} available</Text>
      <TouchableOpacity style={styles.confirmBtn} onPress={onConfirm} activeOpacity={0.85}>
        <Text style={styles.confirmText}>Confirm this time</Text>
      </TouchableOpacity>
    </View>
  );
}

// ─── MessageBubble ────────────────────────────────────────────────────────────

function MessageBubble({ message }: { message: ChatMessage }) {
  const isAgent = message.role === 'agent';
  return (
    <View style={[styles.bubbleRow, !isAgent && styles.bubbleRowUser]}>
      {isAgent && (
        <View style={styles.agentAvatar}>
          <Text style={styles.agentAvatarText}>AI</Text>
        </View>
      )}
      <View style={isAgent ? styles.agentBubble : styles.userBubble}>
        <Text style={isAgent ? styles.agentText : styles.userText}>
          {message.content}
        </Text>
      </View>
    </View>
  );
}

function TypingIndicator() {
  return (
    <View style={styles.typingRow}>
      {[0, 1, 2].map(i => (
        <View key={i} style={[styles.dot, { opacity: 0.3 + i * 0.25 }]} />
      ))}
    </View>
  );
}

function BlinkCursor() {
  return <Text style={styles.cursor}>▋</Text>;
}

const HINT_PROMPTS = ['Prefer mornings', 'Prefer afternoons', 'Avoid Fridays', 'This week only'];

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },

  centered: {
    flex: 1,
    backgroundColor: Colors.background,
    justifyContent: 'center',
    alignItems: 'center',
    gap: Spacing.sm,
    padding: Spacing.lg,
  },
  loadingText: { ...Typography.bodySmall, color: Colors.textSecondary },

  emptyEmoji: { fontSize: 48, marginBottom: Spacing.xs },
  emptyTitle: { ...Typography.h2, textAlign: 'center' },
  emptyText: {
    ...Typography.body,
    textAlign: 'center',
    color: Colors.textSecondary,
    maxWidth: 300,
    lineHeight: 22,
  },
  backBtn: {
    marginTop: Spacing.md,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm + 2,
  },
  backBtnText: { ...Typography.body, fontWeight: '600' },

  optionsSection: {
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.sm,
  },
  optionsLabel: {
    ...Typography.label,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    paddingHorizontal: Spacing.md,
    marginBottom: Spacing.sm,
  },
  optionsScroll: { paddingHorizontal: Spacing.md, gap: Spacing.sm },

  optionCard: {
    width: 220,
    backgroundColor: Colors.surface,
    borderRadius: Radius.lg,
    padding: Spacing.md,
    gap: Spacing.xs,
    borderWidth: 1.5,
    borderColor: Colors.border,
    ...Shadow.sm,
  },
  optionCardTop: { borderColor: Colors.primary, backgroundColor: Colors.primaryLight },
  bestBadge: {
    alignSelf: 'flex-start',
    backgroundColor: Colors.primary,
    borderRadius: Radius.full,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    marginBottom: Spacing.xs,
  },
  bestText: { fontSize: 11, color: '#fff', fontWeight: '700' },
  optionDate: { ...Typography.h3, fontSize: 15 },
  optionEnd: { ...Typography.bodySmall },
  coverageRow: {
    height: 4,
    backgroundColor: Colors.borderLight,
    borderRadius: 2,
    marginTop: Spacing.xs,
    overflow: 'hidden',
  },
  coverageBar: { height: 4, backgroundColor: Colors.success, borderRadius: 2 },
  coverageText: { ...Typography.caption, color: Colors.success },
  confirmBtn: {
    backgroundColor: Colors.primary,
    borderRadius: Radius.sm,
    paddingVertical: Spacing.sm,
    alignItems: 'center',
    marginTop: Spacing.xs,
  },
  confirmText: { color: '#fff', fontWeight: '700', fontSize: 13 },

  chatScroll: { flex: 1 },
  chatContent: { padding: Spacing.md, gap: Spacing.sm, paddingBottom: Spacing.lg },

  bubbleRow: { flexDirection: 'row', alignItems: 'flex-end', gap: Spacing.sm },
  bubbleRowUser: { flexDirection: 'row-reverse' },
  agentAvatar: {
    width: 28, height: 28, borderRadius: 14,
    backgroundColor: Colors.primary, justifyContent: 'center', alignItems: 'center',
  },
  agentAvatarText: { fontSize: 10, color: '#fff', fontWeight: '800' },
  agentBubble: {
    flex: 1, backgroundColor: Colors.agentBubble,
    borderRadius: Radius.lg, borderBottomLeftRadius: Radius.sm,
    padding: Spacing.md, maxWidth: '85%',
  },
  agentText: { ...Typography.body, lineHeight: 22 },
  userBubble: {
    backgroundColor: Colors.userBubble,
    borderRadius: Radius.lg, borderBottomRightRadius: Radius.sm,
    padding: Spacing.md, maxWidth: '80%',
  },
  userText: { ...Typography.body, color: '#fff', lineHeight: 22 },
  typingRow: { flexDirection: 'row', gap: 4, padding: Spacing.xs },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: Colors.primary },
  cursor: { color: Colors.primary, fontWeight: '300' },

  inputBar: {
    flexDirection: 'row', alignItems: 'flex-end',
    padding: Spacing.sm, gap: Spacing.sm,
    backgroundColor: Colors.surface,
    borderTopWidth: 1, borderTopColor: Colors.borderLight,
  },
  inputWrap: {
    flex: 1, backgroundColor: Colors.background,
    borderRadius: Radius.xl, borderWidth: 1.5, borderColor: Colors.border,
    paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm,
    minHeight: 42, justifyContent: 'center',
  },
  input: { ...Typography.body, maxHeight: 100 },
  sendBtn: {
    width: 42, height: 42, borderRadius: 21,
    backgroundColor: Colors.primary, justifyContent: 'center', alignItems: 'center',
  },
  sendBtnDisabled: { backgroundColor: Colors.border },
  sendIcon: { color: '#fff', fontSize: 20, fontWeight: '700' },

  hintsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    backgroundColor: Colors.surface,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
  },
  hintChip: {
    backgroundColor: Colors.background,
    borderRadius: Radius.full,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs + 2,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  hintText: { fontSize: 13, color: Colors.textSecondary, fontWeight: '500' },
});