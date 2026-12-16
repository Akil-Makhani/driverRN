/**
 * The driver's wallet: what each delivered tempo trip earned, what the office
 * has paid (cash or UPI, recorded in the admin panel), what it has charged
 * (a trip-cancel charge), what it gave back on a charge (a refund), and what
 * is still due.
 *
 * Tabs: All (every entry, newest first), Trips (delivered trips only),
 * Payments, Charges, Refunds.
 *
 * Nothing is worked out on the phone — the server sums trips, payments and
 * charges, so the driver and the admin always see the same numbers. A charge
 * bigger than the earnings takes the balance below zero: the card then says
 * the driver owes the office, in red, until their next trips pay it back.
 */
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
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
import { AppColors, Primary, TextShade, tc } from '@/core/constants/colors';
import { Strings } from '@/core/constants/strings';
import { payoutDayText } from '@/core/utils/weekday';
import { Typography } from '@/core/constants/typography';
import { WalletRepository } from '@/core/services/wallet-repository';
import { formatRupees } from '@/core/utils/number-format';
import { useNotificationStore } from '@/features/notification/notification-store';
import { isSuccess } from '@/types/api';
import type {
  Wallet,
  WalletCancelPay,
  WalletCharge,
  WalletPayment,
  WalletRefund,
  WalletSubscription,
  WalletTrip,
} from '@/types/wallet';
import { TruckLoader } from '@/components/truck-loader';
import { themed } from '@/core/theme/themed';
import { useWalletPushRefresh } from '@/features/notification/use-wallet-push-refresh';

type Tab = 'all' | 'trips' | 'payments' | 'charges' | 'refunds';

type Row =
  | { kind: 'trip'; key: string; at: number; trip: WalletTrip }
  | { kind: 'payment'; key: string; at: number; payment: WalletPayment }
  | { kind: 'charge'; key: string; at: number; charge: WalletCharge }
  | { kind: 'refund'; key: string; at: number; refund: WalletRefund }
  | { kind: 'cancelPay'; key: string; at: number; pay: WalletCancelPay }
  | { kind: 'subscription'; key: string; at: number; sub: WalletSubscription };

const timeOf = (iso?: string): number => {
  const t = iso ? Date.parse(iso) : NaN;
  return Number.isNaN(t) ? 0 : t;
};

const tripRows = (w: Wallet | null): Row[] =>
  (w?.trips ?? []).map((trip, i) => ({
    kind: 'trip',
    key: `trip-${trip.tripId ?? i}`,
    at: timeOf(trip.deliveredAtIso),
    trip,
  }));
const paymentRows = (w: Wallet | null): Row[] =>
  (w?.payments ?? []).map((payment, i) => ({
    kind: 'payment',
    key: `payment-${payment.id ?? i}`,
    at: timeOf(payment.paidAtIso),
    payment,
  }));
const chargeRows = (w: Wallet | null): Row[] =>
  (w?.charges ?? []).map((charge, i) => ({
    kind: 'charge',
    key: `charge-${charge.id ?? i}`,
    at: timeOf(charge.chargedAtIso),
    charge,
  }));
const refundRows = (w: Wallet | null): Row[] =>
  (w?.refunds ?? []).map((refund, i) => ({
    kind: 'refund',
    key: `refund-${refund.id ?? i}`,
    at: timeOf(refund.refundedAtIso),
    refund,
  }));

// Paid for a trip the customer cancelled: trip money, so it sits with Trips.
const cancelPayRows = (w: Wallet | null): Row[] =>
  (w?.cancelPay ?? []).map((pay, i) => ({
    kind: 'cancelPay',
    key: `cancelpay-${pay.id ?? i}`,
    at: timeOf(pay.creditedAtIso),
    pay,
  }));

// A subscription paid from the wallet: money out, like a payment.
const subscriptionRows = (w: Wallet | null): Row[] =>
  (w?.subscriptions ?? []).map((sub, i) => ({
    kind: 'subscription',
    key: `subscription-${sub.id ?? i}`,
    at: timeOf(sub.paidAtIso),
    sub,
  }));

/** Each tab's rows. All is every entry, newest first, like a bank statement. */
const rowsFor = (tab: Tab, w: Wallet | null): Row[] => {
  switch (tab) {
    case 'trips':
      return [...tripRows(w), ...cancelPayRows(w)].sort((a, b) => b.at - a.at);
    case 'payments':
      return paymentRows(w);
    case 'charges':
      return chargeRows(w);
    case 'refunds':
      return refundRows(w);
    default:
      return [
        ...tripRows(w),
        ...cancelPayRows(w),
        ...paymentRows(w),
        ...chargeRows(w),
        ...refundRows(w),
        ...subscriptionRows(w),
      ].sort(
        (a, b) => b.at - a.at,
      );
  }
};

const TABS: { key: Tab; title: () => string }[] = [
  { key: 'all', title: () => Strings.walletTabAll },
  { key: 'trips', title: () => Strings.walletTabTrips },
  { key: 'payments', title: () => Strings.walletTabPayments },
  { key: 'charges', title: () => Strings.walletTabCharges },
  { key: 'refunds', title: () => Strings.walletTabRefunds },
];

const EMPTY_TEXT: Record<Tab, () => string> = {
  all: () => Strings.walletNoEntries,
  trips: () => Strings.walletNoTrips,
  payments: () => Strings.walletNoPayments,
  charges: () => Strings.walletNoCharges,
  refunds: () => Strings.walletNoRefunds,
};

export default function WalletScreen() {
  const router = useRouter();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [failed, setFailed] = useState(false);
  const [tab, setTab] = useState<Tab>('all');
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
  // Paid / not approved / wallet pushes reload this screen as they arrive.
  useWalletPushRefresh(() => {
    void load();
    void useNotificationStore.getState().getNotificationCount();
  });

  const refresh = () => {
    setRefreshing(true);
    void load().finally(() => setRefreshing(false));
  };

  const summary = wallet?.summary;
  const rows = rowsFor(tab, wallet);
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
          <TruckLoader />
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
          keyExtractor={(item) => item.key}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              // The speedometer shows the refresh, not the round spinner.
              refreshing={false}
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
                  {(summary?.totalRefunds ?? 0) > 0 ? (
                    <>
                      <View style={styles.cardDivider} />
                      <Figure
                        label={Strings.walletRefunds}
                        value={summary?.totalRefunds ?? 0}
                        prefix="+"
                      />
                    </>
                  ) : null}
                </View>
                <Text style={styles.cardTrips}>
                  {`${Strings.walletTrips}: ${summary?.tripCount ?? 0}`}
                </Text>
                {/* Ask the office to pay out the balance (paid every Tuesday). */}
                <Pressable onPress={() => router.push('/withdraw')} style={styles.withdrawBtn}>
                  <MaterialCommunityIcons name="bank-transfer-out" size={20} color={AppColors.primary} />
                  <Text style={styles.withdrawText}>{Strings.withdrawButton}</Text>
                </Pressable>
                <Text style={styles.withdrawHint}>{payoutDayText(Strings.withdrawWalletHint, wallet?.payoutWeekday ?? 2)}</Text>
              </View>

              {/* All five tabs share the width; a long label shrinks to fit. */}
              <View style={styles.tabs}>
                {TABS.map((t) => (
                  <TabButton
                    key={t.key}
                    title={t.title()}
                    active={tab === t.key}
                    onPress={() => setTab(t.key)}
                  />
                ))}
              </View>
            </>
          }
          ListEmptyComponent={
            <Text style={styles.emptyRow}>{EMPTY_TEXT[tab]()}</Text>
          }
          renderItem={({ item }) => {
            const openTrip = (tripId?: string) => tripId && router.push(`/trip/${tripId}`);
            switch (item.kind) {
              case 'charge':
                return <ChargeRow charge={item.charge} onPress={() => openTrip(item.charge.tripId)} />;
              case 'refund':
                return <RefundRow refund={item.refund} onPress={() => openTrip(item.refund.tripId)} />;
              case 'payment':
                return <PaymentRow payment={item.payment} />;
              case 'cancelPay':
                return <CancelPayRow pay={item.pay} onPress={() => openTrip(item.pay.tripId)} />;
              case 'subscription':
                return <SubscriptionRow sub={item.sub} onPress={() => router.push('/subscription')} />;
              default:
                return <TripRow trip={item.trip} onPress={() => openTrip(item.trip.tripId)} />;
            }
          }}
        />
      )}

      {refreshing ? <TruckLoader fill veil /> : null}

      <Sidebar visible={drawerOpen} onClose={() => setDrawerOpen(false)} />
    </View>
  );
}

function Figure({ label, value, prefix = '' }: { label: string; value: number; prefix?: string }) {
  return (
    <View style={styles.figure}>
      <Text style={styles.figureLabel} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
        {label}
      </Text>
      <Text style={styles.figureValue} numberOfLines={1} adjustsFontSizeToFit>
        {`${prefix}${formatRupees(value)}`}
      </Text>
    </View>
  );
}

function TabButton({ title, active, onPress }: { title: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.tab, active && styles.tabActive]}>
      <Text
        style={[styles.tabText, active && styles.tabTextActive]}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.75}
      >
        {title}
      </Text>
    </Pressable>
  );
}

/** What each kind of entry looks like at a glance: icon and its colours. */
// Each kind has its own colour, so a refund never looks like a trip:
// trip green, payment blue, charge red, refund purple.
const ROW_ICONS = () => ({
  trip: { name: 'truck-check', color: AppColors.success500, bg: AppColors.success50 },
  cash: { name: 'hand-coin', color: AppColors.primary, bg: Primary.c100 },
  upi: { name: 'cellphone-check', color: AppColors.primary, bg: Primary.c100 },
  bank: { name: 'bank-transfer', color: AppColors.primary, bg: Primary.c100 },
  charge: { name: 'truck-remove', color: AppColors.error500, bg: tc('#FEF3F2') },
  refund: { name: 'cash-refund', color: '#7A5AF8', bg: tc('#F4F3FF') },
  cancelPay: { name: 'wallet-plus-outline', color: AppColors.success500, bg: AppColors.success50 },
  subscription: { name: 'crown-outline', color: '#B54708', bg: tc('#FFFAEB') },
} as const);

function RowIcon({ kind }: { kind: keyof ReturnType<typeof ROW_ICONS> }) {
  const icon = ROW_ICONS()[kind];
  return (
    <View style={[styles.rowIcon, { backgroundColor: icon.bg }]}>
      <MaterialCommunityIcons name={icon.name} size={22} color={icon.color} />
    </View>
  );
}

function TripRow({ trip, onPress }: { trip: WalletTrip; onPress: () => void }) {
  const route = [trip.pickup, trip.delivery].filter(Boolean).join(' → ');
  return (
    <Pressable onPress={onPress} style={styles.row}>
      <RowIcon kind="trip" />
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
      <RowIcon kind={payment.mode} />
      <View style={styles.rowMain}>
        <Text style={styles.rowTitle}>
          {payment.mode === 'bank'
            ? Strings.walletModeBank
            : payment.mode === 'upi'
              ? Strings.walletModeUpi
              : Strings.walletModeCash}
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
      <RowIcon kind="charge" />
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

/** A subscription paid from the wallet: minus, opens the Subscription screen. */
function SubscriptionRow({ sub, onPress }: { sub: WalletSubscription; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={styles.row}>
      <RowIcon kind="subscription" />
      <View style={styles.rowMain}>
        <Text style={styles.rowTitle}>{Strings.walletSubscriptionTitle.replace('{days}', String(sub.days))}</Text>
        {sub.paidAt ? <Text style={styles.rowDate}>{sub.paidAt}</Text> : null}
      </View>
      <Text style={styles.rowAmountOut}>{`-${formatRupees(sub.amount)}`}</Text>
    </Pressable>
  );
}

/** A charge the office gave back: plus, in green, with the trip it was for. */
function RefundRow({ refund, onPress }: { refund: WalletRefund; onPress: () => void }) {
  const trip = [
    refund.driverTripNumber != null ? `${Strings.trip}: #${refund.driverTripNumber}` : '',
    refund.orderNumber ?? '',
  ]
    .filter(Boolean)
    .join('  ·  ');
  return (
    <Pressable onPress={onPress} disabled={!refund.tripId} style={styles.row}>
      <RowIcon kind="refund" />
      <View style={styles.rowMain}>
        <Text style={styles.rowTitle}>{Strings.walletRefundTitle}</Text>
        {trip ? <Text style={styles.rowSub}>{trip}</Text> : null}
        {refund.chargeAmount > 0 ? (
          <Text style={styles.rowSub}>
            {Strings.walletRefundOf.replace('{amount}', formatRupees(refund.chargeAmount))}
          </Text>
        ) : null}
        {refund.reason ? <Text style={styles.rowSub} numberOfLines={2}>{refund.reason}</Text> : null}
        {refund.refundedAt ? <Text style={styles.rowDate}>{refund.refundedAt}</Text> : null}
      </View>
      <Text style={styles.rowAmountIn}>{`+${formatRupees(refund.amount)}`}</Text>
    </Pressable>
  );
}

/** Paid for a trip whose order the customer or the office cancelled after the driver accepted: plus, in green. */
function CancelPayRow({ pay, onPress }: { pay: WalletCancelPay; onPress: () => void }) {
  const trip = [
    pay.driverTripNumber != null ? `${Strings.trip}: #${pay.driverTripNumber}` : '',
    pay.orderNumber ?? '',
  ]
    .filter(Boolean)
    .join('  ·  ');
  return (
    <Pressable onPress={onPress} disabled={!pay.tripId} style={styles.row}>
      <RowIcon kind="cancelPay" />
      <View style={styles.rowMain}>
        <Text style={styles.rowTitle}>
          {pay.type === 'admin-cancel' ? Strings.walletCancelPayAdminTitle : Strings.walletCancelPayTitle}
        </Text>
        {trip ? <Text style={styles.rowSub}>{trip}</Text> : null}
        <Text style={styles.rowSub}>
          {pay.stage === 'vehicleThere'
            ? Strings.walletCancelPayVehicleThere
            : Strings.walletCancelPayAccepted}
          {pay.customerName ? `  ·  ${pay.customerName}` : ''}
        </Text>
        {pay.reason ? <Text style={styles.rowSub} numberOfLines={2}>{pay.reason}</Text> : null}
        {pay.creditedAt ? <Text style={styles.rowDate}>{pay.creditedAt}</Text> : null}
      </View>
      <Text style={styles.rowAmountIn}>{`+${formatRupees(pay.amount)}`}</Text>
    </Pressable>
  );
}

const styles = themed(() => ({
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
  withdrawBtn: {
    marginTop: 16,
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 10,
    backgroundColor: AppColors.white,
  },
  withdrawText: { ...Typography.button2.extraBold, color: AppColors.primary },
  withdrawHint: { ...Typography.caption.regular, color: Primary.c200, marginTop: 6, textAlign: 'center' },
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
  tab: {
    flex: 1,
    height: 40,
    paddingHorizontal: 3,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabActive: { backgroundColor: AppColors.white },
  tabText: { ...Typography.button2.extraBold, fontSize: 13, letterSpacing: 0, color: TextShade.c600 },
  tabTextActive: { color: AppColors.primary },
  emptyRow: { ...Typography.body2.regular, color: TextShade.c600, textAlign: 'center', marginTop: 32 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: TextShade.c300,
  },
  rowIcon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  rowMain: { flex: 1, paddingRight: 12 },
  rowTitle: { ...Typography.subtitle2.extraBold, color: AppColors.text },
  rowSub: { ...Typography.body2.regular, color: TextShade.c700, marginTop: 3 },
  rowDate: { ...Typography.caption.regular, color: TextShade.c500, marginTop: 3 },
  rowAmountIn: { ...Typography.subtitle2.extraBold, color: AppColors.success500 },
  rowAmountOut: { ...Typography.subtitle2.extraBold, color: AppColors.error500 },
  rowAmountPaid: { ...Typography.subtitle2.extraBold, color: AppColors.primary },
}));
