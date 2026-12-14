/**
 * Port of lib/screens/notification/view/notification_screen.dart +
 * sub_view/{notification_app_bar,notification_cell}.dart.
 *
 * Each row is a card whose icon says what kind of notice it is — a new trip,
 * a weight change that re-priced a trip, or a wallet payment — grouped by day
 * like the trip lists.
 *
 * Deleting: the bin on a card deletes that one; a long-press starts selection
 * (tap more cards, or Select all) and the bin up top deletes those; Delete all
 * empties the list. Every delete asks first.
 */
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Alert,
  Animated,
  Easing,
  BackHandler,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppBar } from '@/components/app-bar';
import { AppColors, Primary, TextShade, tc } from '@/core/constants/colors';
import { Strings } from '@/core/constants/strings';
import { Typography } from '@/core/constants/typography';
import { DayHeading, EmptyTrips, headingFor, timeOf } from '@/features/history/trip-card';
import { useNotificationStore } from '@/features/notification/notification-store';
import type { NotificationDoc } from '@/types/notification';
import { TruckLoader } from '@/components/truck-loader';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { themed } from '@/core/theme/themed';

type IconName = keyof typeof MaterialCommunityIcons.glyphMap;

interface Look {
  icon: IconName;
  color: string;
  background: string;
  heading: string;
}

function lookOf(item: NotificationDoc): Look {
  const heading = item.metadata?.notificationTitle;
  switch (item.metadata?.type) {
    case 'withdraw-requested':
    case 'withdraw-paid':
    case 'withdraw-rejected':
      return {
        icon: item.metadata?.type === 'withdraw-rejected' ? 'cash-remove' : 'bank-transfer-out',
        color: item.metadata?.type === 'withdraw-rejected' ? AppColors.error500 : AppColors.success500,
        background: item.metadata?.type === 'withdraw-rejected' ? tc('#FEF3F2') : AppColors.success50,
        heading: heading ?? '',
      };
    case 'wallet-payment':
      return {
        icon: 'cash-check',
        color: AppColors.success500,
        background: AppColors.success50,
        heading: heading ?? '',
      };
    case 'off-duty':
      return {
        icon: 'bell-ring-outline',
        color: '#B54708',
        background: tc('#FFFAEB'),
        heading: heading ?? '',
      };
    case 'trip-weight-changed':
      return {
        icon: 'scale-balance',
        color: '#B54708',
        background: tc('#FFFAEB'),
        heading: heading ?? '',
      };
    default:
      return {
        icon: 'truck-plus-outline',
        color: AppColors.primary,
        background: Primary.c100,
        heading: heading ?? Strings.notificationNewTrip,
      };
  }
}

export default function NotificationsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const isLoading = useNotificationStore((s) => s.isLoading);
  const hasNextPage = useNotificationStore((s) => s.hasNextPage);
  const notifications = useNotificationStore((s) => s.notificationList);
  const [refreshing, setRefreshing] = useState(false);
  /** Selection mode (after a long-press): the ids ticked. */
  const [selected, setSelected] = useState<Set<string> | null>(null);
  /** What the open confirm dialog will delete. */
  const [confirm, setConfirm] = useState<{ kind: 'one' | 'some' | 'all'; ids: string[] } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const selecting = selected != null;

  // Android back leaves selection first, like a gallery app.
  useEffect(() => {
    if (!selecting) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setSelected(null);
      return true;
    });
    return () => sub.remove();
  }, [selecting]);

  useEffect(() => {
    // Start from a clean page 1 each visit, so a notification cleared or read
    // elsewhere is not shown stale from a previous session.
    useNotificationStore.getState().reset();
    void useNotificationStore.getState().getNotifications();
    void useNotificationStore.getState().getNotificationCount();
  }, []);

  const refresh = async () => {
    setRefreshing(true);
    useNotificationStore.getState().reset();
    await Promise.all([
      useNotificationStore.getState().getNotifications(),
      useNotificationStore.getState().getNotificationCount(),
    ]);
    setRefreshing(false);
  };

  const toggle = (id?: string) => {
    if (!id) return;
    setSelected((prev) => {
      const next = new Set(prev ?? []);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const allIds = notifications.map((n) => n.id).filter((id): id is string => !!id);
  const allSelected = selecting && allIds.length > 0 && allIds.every((id) => selected!.has(id));

  const runDelete = async () => {
    if (!confirm) return;
    const { kind, ids } = confirm;
    setConfirm(null);
    setDeleting(true);
    let ok = true;
    if (kind === 'all') {
      await useNotificationStore.getState().clearAll();
    } else {
      ok = await useNotificationStore.getState().deleteMany(ids);
    }
    setDeleting(false);
    setSelected(null);
    if (!ok) Alert.alert(Strings.notificationDeleteFailed);
  };

  const open = (item: NotificationDoc) => {
    if (selecting) {
      toggle(item.id);
      return;
    }
    if (!item.hasClicked && item.id) {
      void useNotificationStore.getState().markClicked(item.id);
    }
    if (String(item.metadata?.type ?? '').startsWith('withdraw-')) {
      router.push('/withdraw');
    } else if (item.metadata?.type === 'wallet-payment') {
      router.push('/wallet');
    } else if (item.metadata?.type === 'off-duty') {
      // The duty switch is on the dashboard.
      router.replace('/dashboard');
    } else if (item.tripId) {
      router.push(`/trip/${item.tripId}`);
    }
  };

  const isEmpty = !isLoading && !hasNextPage && notifications.length === 0;

  return (
    <View style={styles.screen}>
      {selecting ? (
        <AppBar
          title={Strings.notificationSelected.replace('{count}', String(selected!.size))}
          leading="back"
          onLeadingPress={() => setSelected(null)}
          variant="white"
          actions={
            <View style={styles.selectActions}>
              <Pressable
                onPress={() => setSelected(allSelected ? new Set() : new Set(allIds))}
                hitSlop={8}
                style={styles.iconAction}
                accessibilityLabel={Strings.notificationSelectAll}
              >
                <MaterialCommunityIcons
                  name={allSelected ? 'checkbox-multiple-marked' : 'checkbox-multiple-blank-outline'}
                  size={22}
                  color={AppColors.primary}
                />
              </Pressable>
              <Pressable
                onPress={() =>
                  selected!.size > 0 && setConfirm({ kind: 'some', ids: [...selected!] })
                }
                disabled={selected!.size === 0}
                hitSlop={8}
                style={styles.iconAction}
              >
                <MaterialCommunityIcons
                  name="trash-can-outline"
                  size={22}
                  color={selected!.size ? AppColors.error500 : TextShade.c300}
                />
              </Pressable>
            </View>
          }
        />
      ) : (
        <AppBar
          title={Strings.notification}
          leading="back"
          onLeadingPress={() => router.back()}
          variant="white"
          actions={
            notifications.length > 0 ? (
              <Pressable
                onPress={() => setConfirm({ kind: 'all', ids: [] })}
                hitSlop={8}
                style={({ pressed }) => [styles.clearAll, pressed && styles.clearAllPressed]}
              >
                <MaterialCommunityIcons name="trash-can-outline" size={16} color={AppColors.error500} />
                <Text style={styles.clearAllText}>{Strings.notificationDeleteAll}</Text>
              </Pressable>
            ) : null
          }
        />
      )}

      <FlatList
        data={notifications}
        keyExtractor={(item, index) => item.id ?? String(index)}
        contentContainerStyle={[styles.list, { paddingBottom: 24 + insets.bottom }]}
        onEndReached={() => void useNotificationStore.getState().getNotifications()}
        onEndReachedThreshold={0.4}
        ListHeaderComponent={
          notifications.length > 1 && !selecting ? (
            <Text style={styles.hint}>{Strings.notificationSelectHint}</Text>
          ) : null
        }
        refreshControl={
          <RefreshControl
            // The speedometer below shows the refresh, not the round spinner.
            refreshing={false}
            enabled={!selecting}
            onRefresh={() => void refresh()}
            colors={[AppColors.primary]}
            tintColor={AppColors.primary}
          />
        }
        ListEmptyComponent={
          isEmpty ? (
            <EmptyTrips icon="bell-sleep-outline" message={Strings.notificationsEmpty} />
          ) : null
        }
        ListFooterComponent={
          isLoading && notifications.length > 0 ? (
            <View style={styles.footer}>
              <ActivityIndicator color={AppColors.primary} />
            </View>
          ) : null
        }
        renderItem={({ item, index }) => {
          const heading = headingFor(notifications, index, (n) => n.createdAtIso);
          return (
            <>
              {heading ? <DayHeading label={heading} /> : null}
              <NotificationCard
                item={item}
                selecting={selecting}
                checked={!!item.id && !!selected?.has(item.id)}
                onPress={() => open(item)}
                onLongPress={() => {
                  if (!item.id) return;
                  setSelected((prev) => new Set([...(prev ?? []), item.id!]));
                }}
                onDelete={() => item.id && setConfirm({ kind: 'one', ids: [item.id] })}
              />
            </>
          );
        }}
      />

      {refreshing || deleting ? (
        <TruckLoader fill veil />
      ) : !isEmpty && isLoading && notifications.length === 0 ? (
        <TruckLoader fill />
      ) : null}

      <ConfirmDialog
        visible={confirm != null}
        title={
          confirm?.kind === 'all'
            ? Strings.notificationDeleteAllTitle
            : confirm?.kind === 'some'
              ? Strings.notificationDeleteSomeTitle.replace('{count}', String(confirm.ids.length))
              : Strings.notificationDeleteOneTitle
        }
        message={Strings.notificationDeleteMessage}
        confirmLabel={Strings.notificationDeleteConfirm}
        onConfirm={() => void runDelete()}
        onCancel={() => setConfirm(null)}
      />
    </View>
  );
}

/**
 * Rings the icon of a notification the driver has not opened yet - a short
 * bell-like wiggle, then a pause, over and over - so unread ones stand out in
 * a long list. Stops as soon as it is read (tapping marks it read at once).
 * Stays still when the phone asks for reduced motion.
 */
function WiggleIcon({ active, children }: { active: boolean; children: React.ReactNode }) {
  const turn = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!active) {
      turn.setValue(0);
      return;
    }
    let loop: Animated.CompositeAnimation | null = null;
    let cancelled = false;
    const step = (toValue: number, duration: number) =>
      Animated.timing(turn, { toValue, duration, easing: Easing.linear, useNativeDriver: true });
    void AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reduce) => {
        if (cancelled || reduce) return;
        loop = Animated.loop(
          Animated.sequence([
            step(1, 70),
            step(-1, 140),
            step(0.7, 120),
            step(-0.7, 120),
            step(0.35, 100),
            step(0, 80),
            Animated.delay(1400),
          ]),
        );
        loop.start();
      });
    return () => {
      cancelled = true;
      loop?.stop();
      turn.setValue(0);
    };
  }, [active, turn]);

  const rotate = turn.interpolate({ inputRange: [-1, 1], outputRange: ['-18deg', '18deg'] });
  return <Animated.View style={{ transform: [{ rotate }] }}>{children}</Animated.View>;
}

function NotificationCard({
  item,
  selecting,
  checked,
  onPress,
  onLongPress,
  onDelete,
}: {
  item: NotificationDoc;
  selecting: boolean;
  checked: boolean;
  onPress: () => void;
  onLongPress: () => void;
  onDelete: () => void;
}) {
  const look = lookOf(item);
  const unread = !item.hasClicked;
  const time = timeOf(item.createdAtIso) ?? item.createdAt;
  const tappable =
    item.metadata?.type === 'wallet-payment' ||
    item.metadata?.type === 'off-duty' ||
    String(item.metadata?.type ?? '').startsWith('withdraw-') ||
    !!item.tripId;

  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={350}
      style={({ pressed }) => [
        styles.card,
        unread && styles.cardUnread,
        checked && styles.cardChecked,
        pressed && styles.cardPressed,
      ]}
    >
      {selecting ? (
        <View style={styles.checkTile}>
          <MaterialCommunityIcons
            name={checked ? 'checkbox-marked-circle' : 'checkbox-blank-circle-outline'}
            size={28}
            color={checked ? AppColors.primary : TextShade.c400}
          />
        </View>
      ) : (
        <View style={[styles.iconTile, { backgroundColor: look.background }]}>
          <WiggleIcon active={unread}>
            <MaterialCommunityIcons name={look.icon} size={22} color={look.color} />
          </WiggleIcon>
        </View>
      )}

      <View style={styles.content}>
        <View style={styles.headRow}>
          <Text
            style={[styles.heading, !unread && styles.headingRead]}
            numberOfLines={1}
          >
            {look.heading}
          </Text>
          {unread ? (
            <View style={styles.newPill}>
              <Text style={styles.newPillText}>{Strings.notificationNew}</Text>
            </View>
          ) : null}
        </View>
        <Text style={[styles.body, unread && styles.bodyUnread]}>{item.title ?? ''}</Text>
        <View style={styles.footRow}>
          <MaterialCommunityIcons name="clock-outline" size={13} color={TextShade.c500} />
          <Text style={styles.time}>{time ?? ''}</Text>
          {item.metadata?.driverTripNumber != null ? (
            <Text style={styles.tripTag}>
              {`${Strings.trip} #${item.metadata.driverTripNumber}`}
            </Text>
          ) : null}
        </View>
      </View>

      {selecting ? null : (
        <View style={styles.side}>
          <Pressable
            onPress={onDelete}
            hitSlop={10}
            style={({ pressed }) => [styles.deleteBtn, pressed && styles.deleteBtnPressed]}
            accessibilityLabel={Strings.notificationDeleteConfirm}
          >
            <MaterialCommunityIcons name="trash-can-outline" size={18} color={TextShade.c500} />
          </Pressable>
          {tappable ? (
            <MaterialCommunityIcons name="chevron-right" size={20} color={TextShade.c400} />
          ) : null}
        </View>
      )}
    </Pressable>
  );
}

const styles = themed(() => ({
  screen: { flex: 1, backgroundColor: '#F7F9FA' },
  clearAll: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: Primary.c100,
  },
  clearAllPressed: { backgroundColor: Primary.c200 },
  clearAllText: { ...Typography.caption.extraBold, color: AppColors.primary, marginLeft: 4 },
  list: { paddingHorizontal: 12, paddingTop: 4, flexGrow: 1 },
  center: { paddingVertical: 48, alignItems: 'center' },
  footer: { padding: 16, alignItems: 'center' },
  card: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: AppColors.white,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: TextShade.c100,
    padding: 12,
    marginBottom: 10,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  cardUnread: {
    backgroundColor: '#F2F8F7',
    borderColor: Primary.c300,
    borderLeftWidth: 4,
    borderLeftColor: AppColors.primary,
  },
  cardPressed: { backgroundColor: AppColors.secondary100 },
  iconTile: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  content: { flex: 1 },
  headRow: { flexDirection: 'row', alignItems: 'center' },
  heading: { ...Typography.subtitle2.extraBold, color: AppColors.text, flexShrink: 1 },
  headingRead: { color: TextShade.c800 },
  newPill: {
    marginLeft: 8,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: AppColors.primary,
  },
  newPillText: { ...Typography.overline2.extraBold, color: AppColors.white, letterSpacing: 0.5 },
  body: { ...Typography.body2.regular, color: TextShade.c700, marginTop: 4, lineHeight: 20 },
  bodyUnread: { color: TextShade.c900 },
  footRow: { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
  time: { ...Typography.caption.regular, color: TextShade.c500, marginLeft: 4 },
  tripTag: {
    ...Typography.caption.extraBold,
    color: AppColors.primary,
    marginLeft: 10,
    paddingHorizontal: 8,
    paddingVertical: 1,
    borderRadius: 6,
    backgroundColor: Primary.c100,
    overflow: 'hidden',
  },
  side: { alignSelf: 'stretch', alignItems: 'center', justifyContent: 'space-between', marginLeft: 4 },
  deleteBtn: { padding: 4, borderRadius: 999 },
  deleteBtnPressed: { backgroundColor: '#FEF3F2' },
  cardChecked: { borderColor: AppColors.primary, backgroundColor: Primary.c100 },
  checkTile: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  selectActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  iconAction: { padding: 6 },
  hint: { ...Typography.caption.regular, color: TextShade.c500, textAlign: 'center', marginVertical: 6 },
}));
