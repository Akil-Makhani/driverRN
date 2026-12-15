/** Port of lib/screens/dashboard/view/dashboard_view.dart. */
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  FlatList,
  RefreshControl,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';

import { showLocationOff } from '@/components/location-off-dialog';
import { ActionConfirmDialog } from '@/components/action-confirm-dialog';
import { AppBar } from '@/components/app-bar';
import { BrandMark } from '@/components/brand-mark';
import { confirmLocationDisclosure } from '@/components/location-disclosure-dialog';
import { NotificationBell } from '@/components/notification-bell';
import { Sidebar } from '@/components/sidebar';
import { AppColors, Primary } from '@/core/constants/colors';
import { Strings } from '@/core/constants/strings';
import { Typography } from '@/core/constants/typography';
import { LocationTracker } from '@/core/services/location-tracker';
import { NotificationManager } from '@/core/services/notification-manager';
import { ensureLocationPermission } from '@/core/utils/maps';
import { useAuthStore } from '@/features/auth/auth-store';
import { DashboardCell } from '@/features/dashboard/dashboard-cell';
import {
  DashboardEmptyView,
  DashboardTopView,
  DeliverAllCell,
} from '@/features/dashboard/dashboard-parts';
import { useDashboardStore } from '@/features/dashboard/dashboard-store';
import { DetailsReminder } from '@/features/dashboard/details-reminder';
import { EarningsStrip } from '@/features/dashboard/earnings-strip';
import { WithdrawShortcut } from '@/features/dashboard/withdraw-shortcut';
import { CancelNotice } from '@/features/dashboard/cancel-notice';
import { PendingOffersStrip, usePendingOffers } from '@/features/job/pending-offers-strip';
import { useNotificationStore } from '@/features/notification/notification-store';
import type { TripItem } from '@/types/trip';
import { TruckLoader } from '@/components/truck-loader';
import { themed } from '@/core/theme/themed';

/** The deliver-all card is a synthetic first row, so the list is heterogeneous. */
type Row = { kind: 'deliverAll' } | { kind: 'trip'; trip: TripItem };

export default function DashboardScreen() {
  const router = useRouter();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const isLoading = useDashboardStore((s) => s.isLoading);
  const activeTrips = useDashboardStore((s) => s.activeTrips);
  const inTransitTrips = useDashboardStore((s) => s.inTransitTrips);
  const completedTripCount = useDashboardStore((s) => s.completedTripCount);
  const dutyValue = useDashboardStore((s) => s.selectedDutyValue);
  const onTripBlock = useDashboardStore((s) => s.onTripBlock);
  const notificationCount = useNotificationStore((s) => s.notificationCount);
  /**
   * The speedometer over the page: while the fetch made on opening the
   * dashboard (or coming back to it) runs, and while a pull-to-refresh runs.
   * Background refetches (a push, a socket event) stay quiet.
   */
  const [pageLoading, setPageLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // Refetch whenever the dashboard regains focus — returning from a trip
  // detail must show the status the driver just changed. Replaces both the
  // Flutter initState fetch and the goBack() refresh in TripDetail.
  useFocusEffect(
    useCallback(() => {
      setPageLoading(true);
      void useDashboardStore
        .getState()
        .getTrips()
        .finally(() => setPageLoading(false));
      void useNotificationStore.getState().getNotificationCount();
      // Picks up the admin turning Test location on or off for this driver.
      void useAuthStore.getState().loadProfile();
    }, []),
  );

  // Products are static for the session; fetch once.
  useEffect(() => {
    void useDashboardStore.getState().getProducts();
  }, []);

  /**
   * Going on duty is when the driver starts needing directions, so location is
   * requested here rather than at the first map tap. Without location the
   * toggle stays off: dispatch would take the driver straight back off duty
   * (see core/realtime/dispatch.ts).
   *
   * Starting and stopping the reporting itself is not done here: the dispatch
   * layer follows the duty value, which also covers a driver who was already
   * on duty when the app opened. This handler adds only what needs a screen —
   * the disclosure in front of the background-location prompt, which is the
   * one request that is never made without a driver action.
   *
   * ensureLocationPermission shows the disclosure before the foreground
   * prompt (Play rejected 1.0.9 when the OS prompt came first); the
   * background prompt right after reuses that answer.
   */
  /**
   * The dashboard is the screen in front. Android's Switch (new architecture)
   * can fire onValueChange(false) on its own while the screen is being left
   * - opening History, Cancelled Trips or a trip - and that was sending Off
   * Duty with nobody touching the switch. Only a change made while this
   * screen is in front, to a value different from the current one, counts.
   */
  const focused = useRef(true);
  useFocusEffect(
    useCallback(() => {
      focused.current = true;
      return () => {
        focused.current = false;
      };
    }, []),
  );

  const onSwitch = (value: boolean) => {
    if (!focused.current) return;
    if (value === useDashboardStore.getState().selectedDutyValue) return;
    void handleDutyChange(value);
  };

  const handleDutyChange = async (value: boolean) => {
    if (value) {
      await ensureLocationPermission();
      if (!(await LocationTracker.ensureLocationOn())) {
        // Its button turns location on and, once it is, finishes going On Duty.
        showLocationOff('needed', () => void handleDutyChange(true));
        return;
      }
    }
    await useDashboardStore.getState().setDuty(value);
    if (value) await LocationTracker.requestBackground(confirmLocationDisclosure);
  };

  // A push while the app is open refreshes the list (replaces
  // dashboardRefreshNotifier); tapping one opens that trip.
  useEffect(
    () =>
      NotificationManager.register({
        onForeground: () => {
          void useDashboardStore.getState().getTrips();
          void useNotificationStore.getState().getNotificationCount();
        },
        onOpen: (tripId) => {
          if (tripId) router.push(`/trip/${tripId}`);
        },
      }),
    [router],
  );

  // In-transit trips are full cards too, so the driver can open one and see
  // or deliver it on its own; DELIVER ALL follows them.
  const rows: Row[] = [
    ...activeTrips.map((trip) => ({ kind: 'trip' as const, trip })),
    ...inTransitTrips.map((trip) => ({ kind: 'trip' as const, trip })),
    // Not for tempo trips: each needs the customer's delivery code, entered on
    // the trip itself, so the server refuses them in DELIVER ALL.
    ...(inTransitTrips.length > 0 && !inTransitTrips.some((t) => t.orderKind === 'tempo')
      ? [{ kind: 'deliverAll' as const }]
      : []),
  ];

  const isEmpty = activeTrips.length === 0 && inTransitTrips.length === 0;
  // A ringing offer is on screen: the big "No trip assigned" circle under it
  // only competed with it, so it steps aside.
  const hasPendingOffer = usePendingOffers().length > 0;
  const nextInTransit = inTransitTrips.find((t) => t.id != null);

  return (
    <View style={styles.screen}>
      <AppBar
        leading="menu"
        onLeadingPress={() => setDrawerOpen(true)}
        leadingExtra={<BrandMark />}
        titleContent={
          <View style={styles.dutyRow}>
            <Switch
              value={dutyValue}
              onValueChange={onSwitch}
              trackColor={{ true: AppColors.success500, false: Primary.c300 }}
              thumbColor={AppColors.white}
            />
            <Text style={styles.dutyText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
              {dutyValue ? Strings.onDuty : Strings.offDuty}
            </Text>
          </View>
        }
        actions={
          <NotificationBell
            count={notificationCount}
            onPress={() => router.push('/notifications')}
          />
        }
      />

      {/* Today's / 7 days / month / 3 months earnings; tap to pick the period.
          Refetched when the completed-trip count moves (a trip delivered). */}
      <EarningsStrip refreshKey={completedTripCount} />

      <View style={styles.body}>
        <View style={styles.topWrap}>
          <DashboardTopView completedTripCount={completedTripCount} />
        </View>

        {/* Tiles Drop: the registration details still owed, and once past the
            admin's trip limit, that no new trips come until they are in. */}
        <DetailsReminder hasTrips={!isEmpty} />

        {/* After the driver cancels a trip: how many cancelled this period and
            how many the limit still allows (set by the trip screen). */}
        <CancelNotice />

        {/* Offers the driver pushed aside. Renders nothing when there are
            none, so the dashboard is unchanged for everyone else. */}
        <PendingOffersStrip />

        {isLoading && isEmpty && !pageLoading && !refreshing ? (
          <View style={styles.center}>
            <TruckLoader />
          </View>
        ) : (
          <FlatList
            data={rows}
            keyExtractor={(row, index) =>
              row.kind === 'deliverAll' ? 'deliver-all' : row.trip.id ?? String(index)
            }
            // Room at the end so the Withdraw button never covers the last trip.
            contentContainerStyle={isEmpty ? styles.emptyContent : styles.listContent}
            ListEmptyComponent={hasPendingOffer ? null : <DashboardEmptyView />}
            refreshControl={
              <RefreshControl
                // The speedometer shows the refresh, not the round spinner.
                refreshing={false}
                onRefresh={() => {
                  setRefreshing(true);
                  void useDashboardStore
                    .getState()
                    .getTrips()
                    .finally(() => setRefreshing(false));
                }}
                colors={[AppColors.primary]}
                tintColor={AppColors.primary}
              />
            }
            renderItem={({ item }) =>
              item.kind === 'deliverAll' ? (
                <DeliverAllCell
                  // Opens the trip rather than acting from here: Mark Reached and
                  // Delivered go through the trip screen's Confirm Delivery sheet
                  // (the qty and weight actually handed over) and "are you sure?".
                  // Named after that trip's next step. With several trips in
                  // transit, the first one; once it is done the list refreshes
                  // and this moves on to the next.
                  label={
                    nextInTransit?.reachedAt
                      ? Strings.statusDelivered.toUpperCase()
                      : Strings.markReached
                  }
                  onPress={() => {
                    if (nextInTransit?.id) router.push(`/trip/${nextInTransit.id}`);
                  }}
                />
              ) : (
                <DashboardCell
                  trip={item.trip}
                  onPress={() => router.push(`/trip/${item.trip.id ?? ''}`)}
                  onAcceptPress={() =>
                    void useDashboardStore.getState().acceptTrip(item.trip.id ?? '')
                  }
                />
              )
            }
          />
        )}
      </View>

      {/* Withdraw, fixed at the bottom-right corner over the trip list. */}
      <WithdrawShortcut />

      {pageLoading || refreshing ? <TruckLoader fill veil /> : null}

      {/* Tried to go off duty on a trip: not until it is delivered. */}
      <ActionConfirmDialog
        visible={onTripBlock != null}
        tone="warning"
        icon="truck-delivery-outline"
        title={Strings.dutyOnTripTitle}
        message={onTripBlock ?? Strings.dutyOnTripMessage}
        cancelLabel={Strings.dutyOnTripOk}
        cancelIcon="check"
        onCancel={() => useDashboardStore.getState().clearOnTripBlock()}
      />

      <Sidebar visible={drawerOpen} onClose={() => setDrawerOpen(false)} />

    </View>
  );
}

const styles = themed(() => ({
  screen: { flex: 1, backgroundColor: AppColors.white },
  body: { flex: 1, paddingVertical: 10 },
  topWrap: { paddingHorizontal: 10 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  emptyContent: { flexGrow: 1 },
  listContent: { paddingBottom: 84 },
  dutyRow: { flexDirection: 'row', alignItems: 'center', flexShrink: 1 },
  dutyText: { ...Typography.h4.extraBold, color: AppColors.text, marginLeft: 8, flexShrink: 1 },
}));
