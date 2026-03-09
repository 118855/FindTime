import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/types';
import { useCoordinationStore } from '../store/coordinationStore';
import { useDb } from '../app/DbProvider';
import { MOCK_CONTACTS } from '../domain/models';
import { Colors, Spacing, Radius, Shadow, Typography } from '../utils/theme';
import { todayInTz } from '../utils/time';

type Props = NativeStackScreenProps<RootStackParamList, 'CreateCoordination'>;

const DURATIONS = [15, 30, 60] as const;

const TIMEZONES = [
  { label: 'Edmonton (MT)', value: 'America/Edmonton' },
  { label: 'Toronto (ET)',  value: 'America/Toronto' },
  { label: 'Vancouver (PT)',value: 'America/Vancouver' },
  { label: 'London (GMT)',  value: 'Europe/London' },
  { label: 'Kyiv (EET)',   value: 'Europe/Kiev' },
  { label: 'UTC',          value: 'UTC' },
];

export default function CreateCoordinationScreen({ navigation }: Props) {
  const db = useDb();
  const { createCoordination } = useCoordinationStore();

  const [title, setTitle] = useState('');
  const [duration, setDuration] = useState<15 | 30 | 60>(30);
  const [timezone, setTimezone] = useState('America/Edmonton');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isSaving, setIsSaving] = useState(false);

  const toggleParticipant = (id: string) => {
    setSelectedIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id],
    );
  };

  const canSubmit = title.trim().length > 0 && selectedIds.length >= 1;

  const handleCreate = async () => {
    if (!canSubmit) return;
    setIsSaving(true);
    try {
      const id = await createCoordination(db, {
        title: title.trim(),
        durationMin: duration,
        timezone,
        participantIds: selectedIds,
      });
      navigation.replace('Availability', { coordinationId: id });
    } catch (e: any) {
      Alert.alert('Error', e.message);
      setIsSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        {/* Title */}
        <Section label="Meeting title">
          <TextInput
            style={styles.input}
            placeholder="e.g. Weekly sync, Design review…"
            placeholderTextColor={Colors.textTertiary}
            value={title}
            onChangeText={setTitle}
            maxLength={60}
            returnKeyType="done"
            autoFocus
          />
        </Section>

        {/* Duration */}
        <Section label="Duration">
          <View style={styles.row}>
            {DURATIONS.map(d => (
              <TouchableOpacity
                key={d}
                style={[styles.pill, duration === d && styles.pillActive]}
                onPress={() => setDuration(d)}
              >
                <Text style={[styles.pillText, duration === d && styles.pillTextActive]}>
                  {d} min
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </Section>

        {/* Timezone */}
        <Section label="Timezone">
          <View style={styles.tzGrid}>
            {TIMEZONES.map(tz => (
              <TouchableOpacity
                key={tz.value}
                style={[styles.tzChip, timezone === tz.value && styles.tzChipActive]}
                onPress={() => setTimezone(tz.value)}
              >
                <Text style={[styles.tzText, timezone === tz.value && styles.tzTextActive]}>
                  {tz.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </Section>

        {/* Participants */}
        <Section label={`Participants ${selectedIds.length > 0 ? `(${selectedIds.length})` : ''}`}>
          {MOCK_CONTACTS.map(contact => {
            const selected = selectedIds.includes(contact.id);
            return (
              <TouchableOpacity
                key={contact.id}
                style={[styles.contactRow, selected && styles.contactRowSelected]}
                onPress={() => toggleParticipant(contact.id)}
                activeOpacity={0.7}
              >
                <View style={[styles.avatar, selected && styles.avatarSelected]}>
                  <Text style={styles.avatarText}>
                    {contact.name[0]}
                  </Text>
                </View>
                <Text style={styles.contactName}>{contact.name}</Text>
                <View style={[styles.check, selected && styles.checkSelected]}>
                  {selected && <Text style={styles.checkMark}>✓</Text>}
                </View>
              </TouchableOpacity>
            );
          })}
          {selectedIds.length === 0 && (
            <Text style={styles.hint}>Select at least 1 participant</Text>
          )}
        </Section>

        {/* Submit */}
        <TouchableOpacity
          style={[styles.button, !canSubmit && styles.buttonDisabled]}
          onPress={handleCreate}
          disabled={!canSubmit || isSaving}
          activeOpacity={0.85}
        >
          <Text style={styles.buttonText}>
            {isSaving ? 'Creating…' : 'Collect Availability →'}
          </Text>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

// ─── Section wrapper ──────────────────────────────────────────────────────────

function Section({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionLabel}>{label}</Text>
      {children}
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  content: { padding: Spacing.md, gap: Spacing.lg, paddingBottom: Spacing.xxl },

  section: { gap: Spacing.sm },
  sectionLabel: { ...Typography.label, textTransform: 'uppercase', letterSpacing: 0.5 },

  input: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm + 4,
    ...Typography.body,
    borderWidth: 1.5,
    borderColor: Colors.border,
  },

  // Duration pills
  row: { flexDirection: 'row', gap: Spacing.sm },
  pill: {
    flex: 1,
    paddingVertical: Spacing.sm + 2,
    borderRadius: Radius.md,
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderWidth: 1.5,
    borderColor: Colors.border,
  },
  pillActive: {
    backgroundColor: Colors.primaryLight,
    borderColor: Colors.primary,
  },
  pillText: { ...Typography.body, color: Colors.textSecondary, fontWeight: '600' },
  pillTextActive: { color: Colors.primary },

  // Timezone grid
  tzGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.xs },
  tzChip: {
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: Spacing.xs + 2,
    borderRadius: Radius.full,
    backgroundColor: Colors.surface,
    borderWidth: 1.5,
    borderColor: Colors.border,
  },
  tzChipActive: {
    backgroundColor: Colors.primaryLight,
    borderColor: Colors.primary,
  },
  tzText: { fontSize: 13, fontWeight: '500', color: Colors.textSecondary },
  tzTextActive: { color: Colors.primary },

  // Contacts
  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.sm,
    borderRadius: Radius.md,
    backgroundColor: Colors.surface,
    borderWidth: 1.5,
    borderColor: Colors.border,
  },
  contactRowSelected: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primaryLight,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.borderLight,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarSelected: { backgroundColor: Colors.primary },
  avatarText: { fontSize: 15, fontWeight: '700', color: Colors.textSecondary },
  contactName: { ...Typography.body, flex: 1 },
  check: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: Colors.border,
    justifyContent: 'center',
    alignItems: 'center',
  },
  checkSelected: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  checkMark: { fontSize: 12, color: '#fff', fontWeight: '700' },
  hint: { ...Typography.bodySmall, color: Colors.textTertiary, textAlign: 'center', paddingVertical: Spacing.xs },

  // Button
  button: {
    backgroundColor: Colors.primary,
    borderRadius: Radius.md,
    paddingVertical: Spacing.md,
    alignItems: 'center',
    marginTop: Spacing.sm,
    ...Shadow.md,
    shadowColor: Colors.primary,
    shadowOpacity: 0.3,
  },
  buttonDisabled: { backgroundColor: Colors.border, shadowOpacity: 0 },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '700' },
});