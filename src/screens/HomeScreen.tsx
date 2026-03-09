import React, { useEffect, useCallback } from 'react';
import {
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  StatusBar,
  RefreshControl,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/types';
import { useCoordinationStore } from '../store/coordinationStore';
import { useDb } from '../app/DbProvider';
import { Coordination } from '../domain/models';
import { Colors, Spacing, Radius, Shadow, Typography } from '../utils/theme';
import { durationLabel, tzAbbr } from '../utils/time';

type Props = NativeStackScreenProps<RootStackParamList, 'Home'>;

export default function HomeScreen({ navigation }: Props) {
  const db = useDb();
  const { coordinations, isLoading, loadAll } = useCoordinationStore();

  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', () => {
      loadAll(db);
    });

    return unsubscribe;
  }, [navigation, db, loadAll]);

  const renderItem = useCallback(
    ({ item }: { item: Coordination }) => (
      <CoordinationCard
        item={item}
        onPress={() => {
          if (item.status === 'confirmed') {
            navigation.navigate('Confirmation', {
              coordinationId: item.id,
              optionId: '',
            });
          } else if (item.status === 'proposed') {
            navigation.navigate('Agent', { coordinationId: item.id });
          } else {
            navigation.navigate('Availability', { coordinationId: item.id });
          }
        }}
      />
    ),
    [navigation],
  );

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar barStyle="dark-content" />

      <View style={styles.header}>
        <Text style={styles.screenTitle}>Find Time</Text>
      </View>

      <FlatList
        data={coordinations}
        keyExtractor={c => c.id}
        renderItem={renderItem}
        contentContainerStyle={[
          styles.list,
          coordinations.length === 0 && styles.listEmpty,
        ]}
        refreshControl={
          <RefreshControl
            refreshing={isLoading}
            onRefresh={() => loadAll(db)}
            tintColor={Colors.primary}
          />
        }
        ListEmptyComponent={!isLoading ? <EmptyState /> : null}
        showsVerticalScrollIndicator={false}
      />

      <TouchableOpacity
        style={styles.fab}
        onPress={() => navigation.navigate('CreateCoordination')}
        activeOpacity={0.85}
      >
        <Text style={styles.fabIcon}>+</Text>
      </TouchableOpacity>
    </SafeAreaView>
  );
}

function CoordinationCard({
  item,
  onPress,
}: {
  item: Coordination;
  onPress: () => void;
}) {
  const statusConfig = STATUS_CONFIG[item.status];

  return (
    <TouchableOpacity
      style={styles.card}
      onPress={onPress}
      activeOpacity={0.75}
    >
      <View style={styles.cardHeader}>
        <Text style={styles.cardTitle} numberOfLines={1}>
          {item.title}
        </Text>

        <View style={[styles.badge, { backgroundColor: statusConfig.bg }]}>
          <Text style={[styles.badgeText, { color: statusConfig.color }]}>
            {statusConfig.label}
          </Text>
        </View>
      </View>

      <View style={styles.cardMeta}>
        <MetaChip icon="⏱" label={durationLabel(item.durationMin)} />
        <MetaChip icon="👥" label={`${item.participants.length} people`} />
        <MetaChip icon="🌍" label={tzAbbr(item.timezone)} />
      </View>

      <Text style={styles.cardParticipants} numberOfLines={1}>
        {item.participants.map(p => p.name.split(' ')[0]).join(', ')}
      </Text>
    </TouchableOpacity>
  );
}

function MetaChip({ icon, label }: { icon: string; label: string }) {
  return (
    <View style={styles.chip}>
      <Text style={styles.chipText}>
        {icon} {label}
      </Text>
    </View>
  );
}

function EmptyState() {
  return (
    <View style={styles.emptyContainer}>
      <Text style={styles.emptyEmoji}>🗓</Text>
      <Text style={styles.emptyTitle}>No meetings yet</Text>
      <Text style={styles.emptySubtitle}>
        Tap the + button to coordinate{'\n'}your first meeting.
      </Text>
    </View>
  );
}

const STATUS_CONFIG = {
  draft: {
    label: 'Draft',
    bg: Colors.borderLight,
    color: Colors.textSecondary,
  },
  collecting: {
    label: 'Collecting',
    bg: Colors.warningLight,
    color: Colors.warning,
  },
  proposed: {
    label: 'Proposed',
    bg: Colors.primaryLight,
    color: Colors.primary,
  },
  confirmed: {
    label: 'Confirmed',
    bg: Colors.successLight,
    color: Colors.success,
  },
} as const;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },

  header: {
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.sm,
  },
  screenTitle: {
    ...Typography.h1,
  },

  list: {
    paddingHorizontal: Spacing.md,
    paddingBottom: 120,
    gap: Spacing.sm,
  },
  listEmpty: {
    flexGrow: 1,
  },

  card: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.lg,
    padding: Spacing.md,
    gap: Spacing.sm,
    ...Shadow.md,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  cardTitle: {
    ...Typography.h3,
    flex: 1,
  },
  cardMeta: {
    flexDirection: 'row',
    gap: Spacing.xs,
    flexWrap: 'wrap',
  },
  cardParticipants: {
    ...Typography.bodySmall,
  },

  badge: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 3,
    borderRadius: Radius.full,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '600',
  },

  chip: {
    backgroundColor: Colors.borderLight,
    borderRadius: Radius.full,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 3,
  },
  chipText: {
    fontSize: 12,
    color: Colors.textSecondary,
    fontWeight: '500',
  },

  fab: {
    position: 'absolute',
    bottom: Spacing.xl,
    right: Spacing.lg,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: Colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
    ...Shadow.md,
    shadowColor: Colors.primary,
    shadowOpacity: 0.35,
  },
  fabIcon: {
    fontSize: 28,
    color: '#fff',
    lineHeight: 32,
    fontWeight: '300',
  },

  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingBottom: Spacing.xxl,
  },
  emptyEmoji: {
    fontSize: 64,
    marginBottom: Spacing.sm,
  },
  emptyTitle: {
    ...Typography.h2,
  },
  emptySubtitle: {
    ...Typography.body,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 22,
  },
});