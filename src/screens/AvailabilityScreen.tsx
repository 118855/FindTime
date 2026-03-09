import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Alert,
  Modal,
  Platform,
} from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/types';
import { useCoordinationStore } from '../store/coordinationStore';
import { useDb } from '../app/DbProvider';
import { Participant, TimeWindow } from '../domain/models';
import { Colors, Spacing, Radius, Shadow, Typography } from '../utils/theme';
import {
  formatTime,
  formatDate,
  toUTC,
  tzAbbr,
} from '../utils/time';
import dayjs from 'dayjs';

type Props = NativeStackScreenProps<RootStackParamList, 'Availability'>;

export default function AvailabilityScreen({ navigation, route }: Props) {
  const { coordinationId } = route.params;
  const db = useDb();
  const { current, loadOne, addTimeWindow, removeTimeWindow } = useCoordinationStore();

  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [pickerState, setPickerState] = useState<PickerState | null>(null);

 useEffect(() => {
  loadOne(db, coordinationId);
}, [db, coordinationId, loadOne]);

  // Auto-expand first participant
  useEffect(() => {
    if (current?.participants.length && expandedId === null) {
      setExpandedId(current.participants[0].id);
    }
  }, [current?.participants]);

  const handleAddSlot = useCallback(
    (participant: Participant) => {
      // Default: tomorrow 9:00–10:00 in coordination timezone
      const tz = current!.timezone;
      const tomorrow = dayjs().add(1, 'day').format('YYYY-MM-DD');
      setPickerState({
        participantId: participant.id,
        participantName: participant.name,
        date: tomorrow,
        startTime: '09:00',
        endTime: '10:00',
        stage: 'date',
      });
    },
    [current],
  );

  const handleRemoveSlot = useCallback(
    async (windowId: string) => {
      await removeTimeWindow(db, windowId);
    },
    [db],
  );

const handlePickerConfirm = useCallback(async () => {
  if (!pickerState || !current) return;

  const { participantId, date, startTime, endTime } = pickerState;
  const tz = current.timezone;

  const startUTC = toUTC(`${date} ${startTime}`, tz);
  const endUTC = toUTC(`${date} ${endTime}`, tz);

  const newStart = dayjs(startUTC);
  const newEnd = dayjs(endUTC);

  if (!newEnd.isAfter(newStart)) {
    Alert.alert('Invalid time', 'End time must be after start time.');
    return;
  }

  if (newEnd.diff(newStart, 'minute') < current.durationMin) {
    Alert.alert(
      'Slot too short',
      `This slot is shorter than the meeting duration (${current.durationMin} min).`,
    );
    return;
  }

  const participant = current.participants.find(p => p.id === participantId);

  if (!participant) {
    Alert.alert('Error', 'Participant not found.');
    return;
  }

  const exactDuplicateExists = participant.availability.some(w => {
    return w.startUTC === startUTC && w.endUTC === endUTC;
  });

  if (exactDuplicateExists) {
    Alert.alert(
      'Duplicate slot',
      'This exact availability slot already exists for this participant.',
    );
    return;
  }

  const overlappingSlotExists = participant.availability.some(w => {
    const existingStart = dayjs(w.startUTC);
    const existingEnd = dayjs(w.endUTC);

    return newStart.isBefore(existingEnd) && newEnd.isAfter(existingStart);
  });

  if (overlappingSlotExists) {
    Alert.alert(
      'Overlapping slot',
      'This availability slot overlaps with an existing slot for this participant.',
    );
    return;
  }

  await addTimeWindow(db, participantId, startUTC, endUTC);
  setPickerState(null);
}, [pickerState, current, db, addTimeWindow]);

 const canProceed =
  current?.participants.length
    ? current.participants.every(p => p.availability.length > 0)
    : false;

  const handleProceed = () => {
    navigation.navigate('Agent', { coordinationId });
  };

  if (!current) return <LoadingView />;

  const tz = current.timezone;

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll}>
        {/* Header info */}
        <View style={styles.headerCard}>
          <Text style={styles.headerTitle}>{current.title}</Text>
          <Text style={styles.headerMeta}>
            {current.durationMin} min · {tzAbbr(tz)} ({tz})
          </Text>
        </View>

        {/* Accordion */}
        {current.participants.map(p => (
          <ParticipantSection
            key={p.id}
            participant={p}
            isExpanded={expandedId === p.id}
            timezone={tz}
            onToggle={() => setExpandedId(prev => (prev === p.id ? null : p.id))}
            onAddSlot={() => handleAddSlot(p)}
            onRemoveSlot={handleRemoveSlot}
          />
        ))}

        {/* Proceed button */}
        <TouchableOpacity
          style={[styles.proceedBtn, !canProceed && styles.proceedBtnDisabled]}
          onPress={handleProceed}
          disabled={!canProceed}
          activeOpacity={0.85}
        >
          <Text style={styles.proceedText}>
            {canProceed ? 'Find Times with AI →' : 'Each participant needs at least one slot'}          </Text>
        </TouchableOpacity>
      </ScrollView>

      {/* Slot picker modal */}
      {pickerState && current && (
        <SlotPickerModal
          state={pickerState}
          timezone={current.timezone}
          durationMin={current.durationMin}
          onChange={setPickerState}
          onConfirm={handlePickerConfirm}
          onCancel={() => setPickerState(null)}
        />
      )}
    </View>
  );
}

// ─── ParticipantSection (accordion item) ─────────────────────────────────────

function ParticipantSection({
  participant,
  isExpanded,
  timezone,
  onToggle,
  onAddSlot,
  onRemoveSlot,
}: {
  participant: Participant;
  isExpanded: boolean;
  timezone: string;
  onToggle: () => void;
  onAddSlot: () => void;
  onRemoveSlot: (id: string) => void;
}) {
  const count = participant.availability.length;

  return (
    <View style={styles.accordion}>
      {/* Header row */}
      <TouchableOpacity style={styles.accordionHeader} onPress={onToggle} activeOpacity={0.7}>
        <View style={styles.participantAvatar}>
          <Text style={styles.avatarText}>{participant.name[0]}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.participantName}>{participant.name}</Text>
          <Text style={styles.slotCount}>
            {count === 0 ? 'No slots yet' : `${count} slot${count > 1 ? 's' : ''} added`}
          </Text>
        </View>
        <Text style={styles.chevron}>{isExpanded ? '▲' : '▼'}</Text>
      </TouchableOpacity>

      {/* Expanded content */}
      {isExpanded && (
        <View style={styles.accordionBody}>
          {participant.availability.length === 0 ? (
            <Text style={styles.emptySlots}>No availability added yet</Text>
          ) : (
            participant.availability.map(w => (
              <SlotRow
                key={w.id}
                window={w}
                timezone={timezone}
                onRemove={() => onRemoveSlot(w.id)}
              />
            ))
          )}

          <TouchableOpacity style={styles.addSlotBtn} onPress={onAddSlot} activeOpacity={0.7}>
            <Text style={styles.addSlotText}>+ Add slot</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

// ─── SlotRow ──────────────────────────────────────────────────────────────────

function SlotRow({
  window,
  timezone,
  onRemove,
}: {
  window: TimeWindow;
  timezone: string;
  onRemove: () => void;
}) {
  return (
    <View style={styles.slotRow}>
      <View style={styles.slotInfo}>
        <Text style={styles.slotDate}>{formatDate(window.startUTC, timezone)}</Text>
        <Text style={styles.slotTime}>
          {formatTime(window.startUTC, timezone)} – {formatTime(window.endUTC, timezone)}
        </Text>
      </View>
      <TouchableOpacity onPress={onRemove} style={styles.removeBtn} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
        <Text style={styles.removeText}>✕</Text>
      </TouchableOpacity>
    </View>
  );
}

// ─── SlotPickerModal ──────────────────────────────────────────────────────────

type PickerState = {
  participantId: string;
  participantName: string;
  date: string;
  startTime: string;
  endTime: string;
  stage: 'date' | 'start' | 'end';
};

function SlotPickerModal({
  state,
  timezone,
  durationMin,
  onChange,
  onConfirm,
  onCancel,
}: {
  state: PickerState;
  timezone: string;
  durationMin: number;
  onChange: (s: PickerState) => void;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const dateObj = new Date(`${state.date}T${state.startTime}:00`);

  const handleDateChange = (_: any, selected?: Date) => {
    if (!selected) return;
    const d = dayjs(selected).format('YYYY-MM-DD');
    onChange({ ...state, date: d, stage: 'start' });
  };

  const handleStartChange = (_: any, selected?: Date) => {
    if (!selected) return;
    const t = dayjs(selected).format('HH:mm');
    const endT = dayjs(selected).add(durationMin, 'minute').format('HH:mm');
    onChange({ ...state, startTime: t, endTime: endT, stage: 'end' });
  };

  const handleEndChange = (_: any, selected?: Date) => {
    if (!selected) return;
    const t = dayjs(selected).format('HH:mm');
    onChange({ ...state, endTime: t });
  };

  const stageLabel = state.stage === 'date' ? 'Pick date' : state.stage === 'start' ? 'Start time' : 'End time';

  return (
    <Modal animationType="slide" transparent onRequestClose={onCancel}>
      <View style={modal.overlay}>
        <View style={modal.sheet}>
          <View style={modal.handle} />

          <Text style={modal.title}>Add slot for {state.participantName.split(' ')[0]}</Text>
          <Text style={modal.tz}>{timezone}</Text>

          {/* Summary row */}
          <View style={modal.summaryRow}>
            <SummaryChip
              label="Date"
              value={dayjs(state.date).format('MMM D')}
              active={state.stage === 'date'}
              onPress={() => onChange({ ...state, stage: 'date' })}
            />
            <SummaryChip
              label="Start"
              value={state.startTime}
              active={state.stage === 'start'}
              onPress={() => onChange({ ...state, stage: 'start' })}
            />
            <SummaryChip
              label="End"
              value={state.endTime}
              active={state.stage === 'end'}
              onPress={() => onChange({ ...state, stage: 'end' })}
            />
          </View>

          {/* Picker */}
          <View style={modal.pickerWrap}>
            {state.stage === 'date' && (
              <DateTimePicker
                value={new Date(state.date)}
                mode="date"
                display="spinner"
                minimumDate={new Date()}
                onChange={handleDateChange}
                textColor={Colors.text}
              />
            )}
            {state.stage === 'start' && (
              <DateTimePicker
                value={new Date(`${state.date}T${state.startTime}:00`)}
                mode="time"
                display="spinner"
                minuteInterval={15}
                onChange={handleStartChange}
                textColor={Colors.text}
              />
            )}
            {state.stage === 'end' && (
              <DateTimePicker
                value={new Date(`${state.date}T${state.endTime}:00`)}
                mode="time"
                display="spinner"
                minuteInterval={15}
                onChange={handleEndChange}
                textColor={Colors.text}
              />
            )}
          </View>

          {/* Actions */}
          <View style={modal.actions}>
            <TouchableOpacity style={modal.cancelBtn} onPress={onCancel}>
              <Text style={modal.cancelText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity style={modal.confirmBtn} onPress={onConfirm}>
              <Text style={modal.confirmText}>Add Slot</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

function SummaryChip({
  label,
  value,
  active,
  onPress,
}: {
  label: string;
  value: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity
      style={[modal.chip, active && modal.chipActive]}
      onPress={onPress}
    >
      <Text style={modal.chipLabel}>{label}</Text>
      <Text style={[modal.chipValue, active && modal.chipValueActive]}>{value}</Text>
    </TouchableOpacity>
  );
}

function LoadingView() {
  return (
    <View style={styles.center}>
      <Text style={Typography.bodySmall}>Loading…</Text>
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  scroll: { padding: Spacing.md, gap: Spacing.sm, paddingBottom: Spacing.xxl },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },

  headerCard: {
    backgroundColor: Colors.primaryLight,
    borderRadius: Radius.lg,
    padding: Spacing.md,
    marginBottom: Spacing.xs,
    borderWidth: 1,
    borderColor: Colors.primary + '30',
  },
  headerTitle: { ...Typography.h3, color: Colors.primaryDark },
  headerMeta: { ...Typography.bodySmall, color: Colors.primary, marginTop: 2 },

  // Accordion
  accordion: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.lg,
    overflow: 'hidden',
    ...Shadow.sm,
  },
  accordionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Spacing.md,
    gap: Spacing.sm,
  },
  participantAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: Colors.primaryLight,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: { fontSize: 16, fontWeight: '700', color: Colors.primary },
  participantName: { ...Typography.h3 },
  slotCount: { ...Typography.caption, marginTop: 1 },
  chevron: { fontSize: 12, color: Colors.textTertiary },

  accordionBody: {
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
    padding: Spacing.md,
    gap: Spacing.sm,
  },
  emptySlots: { ...Typography.bodySmall, textAlign: 'center', paddingVertical: Spacing.sm },

  // Slot row
  slotRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.background,
    borderRadius: Radius.sm,
    padding: Spacing.sm,
  },
  slotInfo: { flex: 1 },
  slotDate: { ...Typography.label },
  slotTime: { ...Typography.body, marginTop: 1 },
  removeBtn: { padding: Spacing.xs },
  removeText: { fontSize: 14, color: Colors.textTertiary },

  // Add slot button
  addSlotBtn: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: Colors.primary,
    borderRadius: Radius.md,
    paddingVertical: Spacing.sm,
    alignItems: 'center',
  },
  addSlotText: { color: Colors.primary, fontWeight: '600', fontSize: 14 },

  // Proceed
  proceedBtn: {
    backgroundColor: Colors.primary,
    borderRadius: Radius.md,
    paddingVertical: Spacing.md,
    alignItems: 'center',
    marginTop: Spacing.sm,
    ...Shadow.md,
    shadowColor: Colors.primary,
    shadowOpacity: 0.3,
  },
  proceedBtnDisabled: { backgroundColor: Colors.border, shadowOpacity: 0 },
  proceedText: { color: '#fff', fontSize: 15, fontWeight: '700' },
});

const modal = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    padding: Spacing.lg,
    paddingBottom: Spacing.xxl,
    gap: Spacing.md,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.border,
    alignSelf: 'center',
    marginBottom: Spacing.xs,
  },
  title: { ...Typography.h3, textAlign: 'center' },
  tz: { ...Typography.caption, textAlign: 'center', marginTop: -Spacing.sm },

  summaryRow: { flexDirection: 'row', gap: Spacing.sm },
  chip: {
    flex: 1,
    backgroundColor: Colors.borderLight,
    borderRadius: Radius.md,
    padding: Spacing.sm,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  chipActive: { borderColor: Colors.primary, backgroundColor: Colors.primaryLight },
  chipLabel: { ...Typography.caption },
  chipValue: { ...Typography.h3, marginTop: 2 },
  chipValueActive: { color: Colors.primary },

  pickerWrap: { alignItems: 'center' },

  actions: { flexDirection: 'row', gap: Spacing.sm },
  cancelBtn: {
    flex: 1,
    paddingVertical: Spacing.sm + 2,
    borderRadius: Radius.md,
    alignItems: 'center',
    backgroundColor: Colors.borderLight,
  },
  cancelText: { ...Typography.body, fontWeight: '600', color: Colors.textSecondary },
  confirmBtn: {
    flex: 2,
    paddingVertical: Spacing.sm + 2,
    borderRadius: Radius.md,
    alignItems: 'center',
    backgroundColor: Colors.primary,
  },
  confirmText: { color: '#fff', fontWeight: '700', fontSize: 15 },
});