import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/types';
import { useCoordinationStore } from '../store/coordinationStore';
import { useAgentStore } from '../store/agentStore';
import { useDb } from '../app/DbProvider';
import { ConflictSummary, MeetingOption } from '../domain/models';
import { agentService } from '../agent/AgentService';
import { Colors, Spacing, Radius, Shadow, Typography } from '../utils/theme';
import { formatDateTime, formatTime, durationLabel, tzAbbr } from '../utils/time';

type Props = NativeStackScreenProps<RootStackParamList, 'Confirmation'>;

export default function ConfirmationScreen({ navigation, route }: Props) {
  const { coordinationId, optionId } = route.params;
  const db = useDb();

  const { current, loadOne, advanceStatus } = useCoordinationStore();
  const { options, confirmedOption, loadFromDb } = useAgentStore();

  const [summary, setSummary] = useState<ConflictSummary | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    (async () => {
      await loadOne(db, coordinationId);
      await loadFromDb(db, coordinationId);
      await advanceStatus(db, coordinationId);
    })();
  }, [coordinationId]);

  // Generate conflict summary once we have data
  useEffect(() => {
    if (!current || options.length === 0) return;

    const chosen =
      confirmedOption ??
      options.find(o => o.id === optionId) ??
      options[0];

    if (!chosen) return;

    (async () => {
      setIsLoading(true);
      const result = await agentService.summarize(
        current.participants,
        chosen,
        current.timezone,
      );
      setSummary(result);
      setIsLoading(false);
    })();
  }, [current, options]);

  const chosen: MeetingOption | null =
    confirmedOption ??
    options.find(o => o.id === optionId) ??
    options[0] ??
    null;

  if (!current || !chosen) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={Colors.primary} />
      </View>
    );
  }

  const tz = current.timezone;

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Hero block */}
      <View style={styles.hero}>
        <View style={styles.checkCircle}>
          <Text style={styles.checkIcon}>✓</Text>
        </View>
        <Text style={styles.heroTitle}>Meeting Confirmed</Text>
        <Text style={styles.heroSub}>{current.title}</Text>
      </View>

      {/* Time card */}
      <View style={styles.timeCard}>
        <Text style={styles.timeDate}>
          {formatDateTime(chosen.startUTC, tz)}
        </Text>
        <Text style={styles.timeEnd}>
          until {formatTime(chosen.endUTC, tz)} · {durationLabel(current.durationMin)}
        </Text>
        <View style={styles.tzRow}>
          <Text style={styles.tzText}>🌍 {tz}</Text>
          <Text style={styles.tzText}>{tzAbbr(tz)}</Text>
        </View>
      </View>

      {/* Participants */}
      <SectionHeader title="Participants" />
      <View style={styles.card}>
        {current.participants.map(p => {
          const canAttend = summary?.canAttend.includes(p.id);
          const conflict = summary?.conflicts.find(c => c.participantId === p.id);
          const statusIcon = isLoading ? '⏳' : canAttend ? '✅' : '⚠️';
          const statusText = isLoading
            ? 'Checking…'
            : canAttend
            ? 'Available'
            : 'Conflict';
          const statusColor = isLoading
            ? Colors.textTertiary
            : canAttend
            ? Colors.success
            : Colors.warning;

          return (
            <View key={p.id} style={styles.participantRow}>
              <View style={styles.pAvatar}>
                <Text style={styles.pAvatarText}>{p.name[0]}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.pName}>{p.name}</Text>
                {conflict && (
                  <Text style={styles.pConflict}>{conflict.reason}</Text>
                )}
              </View>
              <View style={[styles.statusBadge, { backgroundColor: statusColor + '20' }]}>
                <Text style={{ fontSize: 12 }}>{statusIcon}</Text>
                <Text style={[styles.statusText, { color: statusColor }]}>{statusText}</Text>
              </View>
            </View>
          );
        })}
      </View>

      {/* AI Summary */}
      <SectionHeader title="Summary" />
      <View style={[styles.card, styles.summaryCard]}>
        <View style={styles.aiLabel}>
          <Text style={styles.aiLabelText}>AI</Text>
        </View>
        {isLoading ? (
          <View style={styles.summaryLoading}>
            <ActivityIndicator size="small" color={Colors.primary} />
            <Text style={styles.summaryLoadingText}>Generating summary…</Text>
          </View>
        ) : (
          <Text style={styles.summaryText}>{summary?.summaryText}</Text>
        )}
      </View>

      {/* Done button */}
      <TouchableOpacity
        style={styles.doneBtn}
        onPress={() => navigation.popToTop()}
        activeOpacity={0.85}
      >
        <Text style={styles.doneBtnText}>Done</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

// ─── Section header ───────────────────────────────────────────────────────────

function SectionHeader({ title }: { title: string }) {
  return (
    <Text style={styles.sectionHeader}>{title.toUpperCase()}</Text>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  content: { padding: Spacing.md, gap: Spacing.md, paddingBottom: Spacing.xxl },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },

  // Hero
  hero: { alignItems: 'center', paddingVertical: Spacing.lg, gap: Spacing.sm },
  checkCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: Colors.success,
    justifyContent: 'center',
    alignItems: 'center',
    ...Shadow.md,
    shadowColor: Colors.success,
    shadowOpacity: 0.35,
  },
  checkIcon: { fontSize: 36, color: '#fff' },
  heroTitle: { ...Typography.h1, color: Colors.success },
  heroSub: { ...Typography.body, color: Colors.textSecondary },

  // Time card
  timeCard: {
    backgroundColor: Colors.primaryLight,
    borderRadius: Radius.lg,
    padding: Spacing.lg,
    gap: Spacing.xs,
    borderWidth: 1.5,
    borderColor: Colors.primary + '40',
    alignItems: 'center',
  },
  timeDate: { ...Typography.h2, color: Colors.primaryDark, textAlign: 'center' },
  timeEnd: { ...Typography.body, color: Colors.primary },
  tzRow: { flexDirection: 'row', gap: Spacing.md, marginTop: Spacing.xs },
  tzText: { ...Typography.caption, color: Colors.primary },

  // Section
  sectionHeader: {
    ...Typography.label,
    letterSpacing: 0.8,
    marginTop: Spacing.xs,
  },

  // Card
  card: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.lg,
    overflow: 'hidden',
    ...Shadow.sm,
  },

  // Participants
  participantRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Spacing.md,
    gap: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  pAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.primaryLight,
    justifyContent: 'center',
    alignItems: 'center',
  },
  pAvatarText: { fontSize: 15, fontWeight: '700', color: Colors.primary },
  pName: { ...Typography.body },
  pConflict: { ...Typography.caption, color: Colors.warning, marginTop: 2 },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 3,
    borderRadius: Radius.full,
  },
  statusText: { fontSize: 12, fontWeight: '600' },

  // Summary
  summaryCard: { padding: Spacing.md, gap: Spacing.sm },
  aiLabel: {
    alignSelf: 'flex-start',
    backgroundColor: Colors.primary,
    borderRadius: Radius.full,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
  },
  aiLabelText: { fontSize: 10, color: '#fff', fontWeight: '800' },
  summaryText: { ...Typography.body, lineHeight: 22, color: Colors.text },
  summaryLoading: { flexDirection: 'row', gap: Spacing.sm, alignItems: 'center', paddingVertical: Spacing.sm },
  summaryLoadingText: { ...Typography.bodySmall },

  // Done button
  doneBtn: {
    backgroundColor: Colors.primary,
    borderRadius: Radius.md,
    paddingVertical: Spacing.md,
    alignItems: 'center',
    marginTop: Spacing.sm,
    ...Shadow.md,
    shadowColor: Colors.primary,
    shadowOpacity: 0.3,
  },
  doneBtnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
});