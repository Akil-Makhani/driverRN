/**
 * The driver's wallet: what each delivered tempo trip earned, what the office
 * has paid (cash or UPI, recorded in the admin panel), what it has charged
 * (a trip-cancel charge), and what is still due.
 *
 * Nothing is worked out on the phone — the server sums trips, payments and
 * charges, so the driver and the admin always see the same numbers. A charge
 * bigger than the earnings takes the balance below zero: the card then says
 * the driver owes the office, in red, until their next trips pay it back.
 */
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { AppBar } from '@/components/app-bar';
import { NotificationBell } from '@/components/notification-bell';
import { Sidebar } from '@/components/sidebar';
import { AppColors, Primary, TextShade } from '@/core/constants/colors';
import { Strings } from '@/core/constants/strings';
import { Typography } from '@/core/constants/typography';
import { WalletRepository } from '@/core/services/wallet-repository';
import { formatRupees } from '@/core/utils/number-format';
import { useNotificationStore } from '@/features/notification/notification-store';
import { isSuccess } from '@/types/api';
import type { Wallet, WalletCharge, WalletPayment, WalletTrip } from '@/types/wallet';

type Tab = 'trips' | 'payments' | 'charges';

type Row = WalletTrip | WalletPayment | WalletCharge;

const isPayment = (item: Row): item is WalletPayment => 'mode' in item;
const isCharge = (item: Row): item is WalletCharge => 'cancelledBy' in item;

const timeOf = (iso?: string): number => {
  const t = iso ? Date.parse(iso) : NaN;
  return Number.isNaN(t) ? 0 : t;
};

/**
 * The Trips tab is the wallet's running story: what each trip added (+, green)
 * and each cancel penalty took off (-, red), newest first, so a -₹500 shows
 * right where the driver looks first rather than only under Charges.
 */
const tripsAndCharges = (wallet: Wallet | null): Row[] =>
  [...(wallet?.trips ?? []), ...(wallet?.charges ?? [])].sort(
    (a, b) =>
      timeOf(isCharge(b) ? b.chargedAtIso : (b as WalletTrip).deliveredAtIso) -
      timeOf(isCharge(a) ? a.chargedAtIso : (a as WalletTrip).deliveredAtIso),
  );

export default function WalletScreen() {
  const router = useRouter();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [failed, setFailed] = useState(false);
  const [tab, setTab] = useState<Tab>('trips');
  const notificationCount = useNotificationStore((s) => s.notificationCount);

  const load = useCallback(async () => {
    try {
      const response = await WalletRepository.getWallet();
      if (isSuccess(response) && response.data) {
        setWallet(response.data);
        setFailed(false);
      } else {
        setFailed(true);
      }
    } catch (e) {
      if (__DEV__) console.log('getWallet failed:', e);
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    void load().finally(() => setLoading(false));
    void useNotificationStore.getState().getNotificationCount();
  }, [load]);

  const refresh = () => {
    setRefreshing(true);
    void load().finally(() => setRefreshing(false));
  };

  const summary = wallet?.summary;
  const rows: Row[] =
    tab === 'trips'
      ? tripsAndCharges(wallet)
      : tab === 'payments'
        ? (wallet?.payments ?? [])
        : (wallet?.charges ?? []);
  const balance = summary?.balance ?? 0;
  const owes = balance < 0;

  return (
    <View style={styles.screen}>
      <AppBar
        title={Strings.sideBarWallet}
        leading="menu"
        onLeadingPress={() => setDrawerOpen(true)}
        actions={
          <NotificationBell
            count={notificationCount}
            onPress={() => router.push('/notifications')}
          />
        }
      />

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={AppColors.primary} />
        </View>
      ) : failed && !wallet ? (
        <View style={styles.center}>
          <Text style={styles.empty}>{Strings.walletLoadFailed}</Text>
          <Pressable
            onPress={() => {
              setLoading(true);
              void load().finally(() => setLoading(false));
            }}
            style={styles.retry}
          >
            <Text style={styles.retryText}>{Strings.walletRetry}</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={rows}
          keyExtractor={(item, index) =>
            (isPayment(item) || isCharge(item) ? item.id : item.tripId) ?? String(index)
          }
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={refresh}
              colors={[AppColors.primary]}
            />
          }
          ListHeaderComponent={
            <>
              <View style={styles.card}>
                <Text style={styles.cardLabel}>
                  {owes ? Strings.walletOwe : Strings.walletBalance}
                </Text>
                <View style={owes ? styles.owePill : undefined}>
                  <Text style={[styles.cardBalance, owes && styles.cardBalanceOwe]}>
                    {formatRupees(balance)}
                  </Text>
                </View>
                {owes && <Text style={styles.oweHint}>{Strings.walletOweHint}</Text>}
                <View style={styles.cardRow}>
                  <Figure label={Strings.walletEarned} value={summary?.totalEarned ?? 0} />
                  <View style={styles.cardDivider} />
                  <Figure label={Strings.walletPaid} value={summary?.totalPaid ?? 0} />
                  <View style={styles.cardDivider} />
                  <Figure
                    label={Strings.walletCharges}
                    value={summary?.totalCharges ?? 0}
                    prefix={(summary?.totalCharges ?? 0) > 0 ? '-' : ''}
                  />
                </View>
                <Text style={styles.cardTrips}>
                  {`${Strings.walletTrips}: ${summary?.tripCount ?? 0}`}
                </Text>
              </View>

              <View style={styles.tabs}>
                <TabButton
                  title={Strings.walletTabTrips}
                  active={tab === 'trips'}
                  onPress={() => setTab('trips')}
                />
                <TabButton
                  title={Strings.walletTabPayments}
                  active={tab === 'payments'}
                  onPress={() => setTab('payments')}
                />
                <TabButton
                  title={Strings.walletTabCharges}
                  active={tab === 'charges'}
                  onPress={() => setTab('charges')}
                />
              </View>
            </>
          }
          ListEmptyComponent={
            <Text style={styles.emptyRow}>
              {tab === 'trips'
                ? Strings.walletNoTrips
                : tab === 'payments'
                  ? Strings.walletNoPayments
                  : Strings.walletNoCharges}
            </Text>
          }
          renderItem={({ item }) =>
            isCharge(item) ? (
              <ChargeRow
                charge={item}
                onPress={() => item.tripId && router.push(`/trip/${item.tripId}`)}
              />
            ) : isPayment(item) ? (
              <PaymentRow payment={item} />
            ) : (
              <TripRow trip={item} onPress={() => item.tripId && router.push(`/trip/${item.tripId}`)} />
            )
          }
        />
      )}

      <Sidebar visible={drawerOpen} onClose={() => setDrawerOpen(false)} />
    </View>
  );
}

function Figure({ label, value, prefix = '' }: { label: string; value: number; prefix?: string }) {
  return (
    <View style={styles.figure}>
      <Text style={styles.figureLabel} numberOfLines={1}>{label}</Text>
      <Text style={styles.figureValue} numberOfLines={1} adjustsFontSizeToFit>
        {`${prefix}${formatRupees(value)}`}
      </Text>
    </View>
  );
}

function TabButton({ title, active, onPress }: { title: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.tab, active && styles.tabActive]}>
      <Text style={[styles.tabText, active && styles.tabTextActive]}>{title}</Text>
    </Pressable>
  );
}

function TripRow({ trip, onPress }: { trip: WalletTrip; onPress: () => void }) {
  const route = [trip.pickup, trip.delivery].filter(Boolean).join(' → ');
  return (
    <Pressable onPress={onPress} style={styles.row}>
      <View style={styles.rowMain}>
        <Text style={styles.rowTitle}>
          {`${Strings.trip}: #${trip.driverTripNumber ?? ''}`}
          {trip.orderNumber ? `  ·  ${trip.orderNumber}` : ''}
        </Text>
        {route ? <Text style={styles.rowSub} numberOfLines={2}>{route}</Text> : null}
        {trip.deliveredAt ? <Text style={styles.rowDate}>{trip.deliveredAt}</Text> : null}
      </View>
      <Text style={styles.rowAmountIn}>{`+${formatRupees(trip.amount)}`}</Text>
    </Pressable>
  );
}

function PaymentRow({ payment }: { payment: WalletPayment }) {
  return (
    <View style={styles.row}>
      <View style={styles.rowMain}>
        <Text style={styles.rowTitle}>
          {payment.mode === 'upi' ? Strings.walletModeUpi : Strings.walletModeCash}
        </Text>
        {payment.note ? <Text style={styles.rowSub}>{payment.note}</Text> : null}
        {payment.paidAt ? <Text style={styles.rowDate}>{payment.paidAt}</Text> : null}
      </View>
      <Text style={styles.rowAmountPaid}>{formatRupees(payment.amount)}</Text>
    </View>
  );
}

/** A trip-cancel charge: minus, in red, with the trip it was for. */
function ChargeRow({ charge, onPress }: { charge: WalletCharge; onPress: () => void }) {
  const trip = [
    charge.driverTripNumber != null ? `${Strings.trip}: #${charge.driverTripNumber}` : '',
    charge.orderNumber ?? '',
  ]
    .filter(Boolean)
    .join('  ·  ');
  return (
    <Pressable onPress={onPress} disabled={!charge.tripId} style={styles.row}>
      <View style={styles.rowMain}>
        <Text style={styles.rowTitle}>{Strings.walletChargeTitle}</Text>
        {trip ? <Text style={styles.rowSub}>{trip}</Text> : null}
        {charge.cancelledBy === 'admin' ? (
          <Text style={styles.rowSub}>{Strings.walletChargeByOffice}</Text>
        ) : null}
        {charge.reason ? <Text style={styles.rowSub} numberOfLines={2}>{charge.reason}</Text> : null}
        {charge.chargedAt ? <Text style={styles.rowDate}>{charge.chargedAt}</Text> : null}
      </View>
      <Text style={styles.rowAmountOut}>{`-${formatRupees(charge.amount)}`}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: AppColors.white },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  empty: { ...Typography.body1.regular, color: TextShade.c700, textAlign: 'center' },
  retry: {
    marginTop: 16,
    paddingHorizontal: 24,
    height: 44,
    borderRadius: 10,
    justifyContent: 'center',
    backgroundColor: AppColors.primary,
  },
  retryText: { ...Typography.button2.extraBold, color: AppColors.white },
  listContent: { padding: 16, paddingBottom: 32 },
  card: {
    borderRadius: 16,
    padding: 20,
    backgroundColor: AppColors.primary,
  },
  cardLabel: { ...Typography.body2.regular, color: Primary.c200 },
  cardBalance: { ...Typography.h2.extraBold, color: AppColors.white, marginTop: 4 },
  // A minus balance on the blue card: white pill so the red reads clearly.
  owePill: {
    alignSelf: 'flex-start',
    marginTop: 6,
    paddingHorizontal: 12,
    paddingBottom: 2,
    borderRadius: 10,
    backgroundColor: AppColors.white,
  },
  cardBalanceOwe: { color: AppColors.error500 },
  oweHint: { ...Typography.caption.regular, color: Primary.c200, marginTop: 8 },
  cardRow: {
    flexDirection: 'row',
    marginTop: 18,
    paddingTop: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Primary.c700,
  },
  cardDivider: { width: StyleSheet.hairlineWidth, backgroundColor: Primary.c700, marginHorizontal: 12 },
  cardTrips: { ...Typography.caption.regular, color: Primary.c200, marginTop: 14 },
  figure: { flex: 1 },
  figureLabel: { ...Typography.caption.regular, color: Primary.c200 },
  figureValue: { ...Typography.subtitle1.extraBold, color: AppColors.white, marginTop: 2 },
  tabs: {
    flexDirection: 'row',
    marginTop: 20,
    marginBottom: 6,
    padding: 4,
    borderRadius: 12,
    backgroundColor: Primary.c100,
  },
  tab: { flex: 1, height: 40, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  tabActive: { backgroundColor: AppColors.white },
  tabText: { ...Typography.button2.extraBold, color: TextShade.c600 },
  tabTextActive: { color: AppColors.primary },
  emptyRow: { ...Typography.body2.regular, color: TextShade.c600, textAlign: 'center', marginTop: 32 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: TextShade.c300,
  },
  rowMain: { flex: 1, paddingRight: 12 },
  rowTitle: { ...Typography.subtitle2.extraBold, color: AppColors.text },
  rowSub: { ...Typography.body2.regular, color: TextShade.c700, marginTop: 3 },
  rowDate: { ...Typography.caption.regular, color: TextShade.c500, marginTop: 3 },
  rowAmountIn: { ...Typography.subtitle2.extraBold, color: AppColors.success500 },
  rowAmountOut: { ...Typography.subtitle2.extraBold, color: AppColors.error500 },
  rowAmountPaid: { ...Typography.subtitle2.extraBold, color: AppColors.primary },
});
