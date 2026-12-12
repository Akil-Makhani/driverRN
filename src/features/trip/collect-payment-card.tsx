/**
 * Payment at the door, on a delivered single-pickup tempo trip.
 *
 * Delivered raises the order's invoice on its own, and the driver is standing
 * with the customer right then — so this card shows a UPI QR for the WHOLE
 * order (Cashfree, paid into Tiles Drop's account; none of it is the
 * driver's), watches for the payment, and turns green once it lands. The
 * customer gets their own "Payment successful" notification from the server.
 *
 * Renders nothing when there is nothing to collect here: a truck trip, an
 * order with several pickups (paid from the customer's app or website), a
 * cancelled trip, or a trip not delivered yet.
 *
 * Tempo App Setting decides two things, live: Pay Now off hides the card (and
 * it comes back within seconds when turned on again), and "add cancel
 * charges" puts the customer's unpaid cancel charges into the QR's amount,
 * listed under the delivered order's.
 */
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Image, Linking, Pressable, Text, View } from 'react-native';

import { AppException } from '@/core/api/errors';

import { AppColors, Primary, TextShade } from '@/core/constants/colors';
import { Strings } from '@/core/constants/strings';
import { Typography } from '@/core/constants/typography';
import { DashboardRepository, type TripPayment } from '@/core/services/dashboard-repository';
import { themed } from '@/core/theme/themed';
import { formatRupees } from '@/core/utils/number-format';

/** How often the server is asked whether the customer has paid. */
const POLL_MS = 3000;
/** Pay Now turned off in App Setting: how often to check it's back on. */
const OFF_POLL_MS = 3000;
/** A QR is a UPI attempt, and attempts lapse: a fresh one this often. */
const QR_REFRESH_MS = 5 * 60 * 1000;
/** Just delivered: how long to keep checking for the invoice. */
const INVOICE_WAIT_MS = 3 * 60 * 1000;

type CardState =
  | { kind: 'hidden' }
  /** Pay Now is off (App Setting): hidden, but watched so it can come back. */
  | { kind: 'off' }
  | { kind: 'loading' }
  | { kind: 'preparing' }
  | { kind: 'qr'; payment: TripPayment }
  | { kind: 'paid'; payment: TripPayment }
  | { kind: 'error' };

export function CollectPaymentCard({
  tripId,
  delivered,
  onStateChange,
}: {
  tripId: string;
  /** The trip is Delivered: before that there is never anything to collect. */
  delivered: boolean;
  /** Lets the screen know whether the card is showing (e.g. to stay on it). */
  onStateChange?: (showing: boolean) => void;
}) {
  const [view, setView] = useState<CardState>({ kind: delivered ? 'loading' : 'hidden' });
  const [refreshing, setRefreshing] = useState(false);
  const [sharing, setSharing] = useState(false);
  /**
   * The last WhatsApp: to whom ("98•••••210") and when. Shown as a receipt
   * under the button; null until one has gone.
   */
  const [sent, setSent] = useState<{ to: string; at: Date } | null>(null);
  /** Seconds before it may be sent again (the server allows one per 45s). */
  const [cooldown, setCooldown] = useState(0);
  /** Why the last send failed, in the card rather than a popup. */
  const [shareError, setShareError] = useState<string | null>(null);
  const paymentId = useRef<string | undefined>(undefined);
  /**
   * The cancel charges in the QR on screen, to spot App Setting (or a refund)
   * changing them. Charges, not the total: the QR's order part is the Zoho
   * invoice's balance, which may differ by a rupee from the order's own.
   */
  const qrCharges = useRef<number | undefined>(undefined);
  const alive = useRef(true);
  const startedAt = useRef(Date.now());

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const show = useCallback((next: CardState) => {
    if (alive.current) setView(next);
  }, []);

  /** A fresh QR, or where the order is at when there's nothing to pay. */
  const loadQr = useCallback(async () => {
    try {
      const p = await DashboardRepository.createTripPaymentQr(tripId);
      if (p.status === 'due' && p.qrcode) {
        paymentId.current = p.paymentId;
        qrCharges.current = p.chargesTotal ?? 0;
        show({ kind: 'qr', payment: p });
      } else if (p.status === 'paid') {
        show({ kind: 'paid', payment: p });
      } else if (p.status === 'not-ready') {
        show({ kind: 'preparing' });
      } else {
        show({ kind: p.reason === 'pay-now-off' ? 'off' : 'hidden' });
      }
    } catch (e) {
      if (__DEV__) console.log('createTripPaymentQr failed:', e);
      show({ kind: 'error' });
    }
  }, [tripId, show]);

  // First look: anything to collect on this trip at all?
  useEffect(() => {
    if (!delivered) {
      show({ kind: 'hidden' });
      return;
    }
    startedAt.current = Date.now();
    void (async () => {
      try {
        const p = await DashboardRepository.getTripPayment(tripId);
        if (p.status === 'due') await loadQr();
        else if (p.status === 'paid') show({ kind: 'paid', payment: p });
        else if (p.status === 'not-ready') show({ kind: 'preparing' });
        else show({ kind: p.reason === 'pay-now-off' ? 'off' : 'hidden' });
      } catch (e) {
        if (__DEV__) console.log('getTripPayment failed:', e);
        show({ kind: 'hidden' });
      }
    })();
  }, [tripId, delivered, loadQr, show]);

  useEffect(() => {
    onStateChange?.(view.kind !== 'hidden' && view.kind !== 'loading' && view.kind !== 'off');
  }, [view.kind, onStateChange]);

  // While the QR is up: has the customer paid? (Paused in the background.)
  useEffect(() => {
    if (view.kind !== 'qr') return;
    let stopped = false;
    const tick = async () => {
      if (stopped || AppState.currentState !== 'active') return;
      try {
        const p = await DashboardRepository.getTripPayment(tripId, paymentId.current);
        if (stopped) return;
        if (p.status === 'paid') show({ kind: 'paid', payment: p });
        else if (p.status !== 'due') show({ kind: p.reason === 'pay-now-off' ? 'off' : 'hidden' });
        // The cancel charges moved (App Setting ticked / unticked, or one
        // refunded): the QR on screen is for the old total - make a new one.
        else if (qrCharges.current != null && (p.chargesTotal ?? 0) !== qrCharges.current) {
          qrCharges.current = p.chargesTotal ?? 0;
          void loadQr();
        }
      } catch {
        // A missed poll is fine: the next one asks again.
      }
    };
    const poll = setInterval(() => void tick(), POLL_MS);
    const refresh = setInterval(() => void loadQr(), QR_REFRESH_MS);
    return () => {
      stopped = true;
      clearInterval(poll);
      clearInterval(refresh);
    };
  }, [view.kind, tripId, loadQr, show]);

  // Pay Now off in App Setting: watch for it being turned back on.
  useEffect(() => {
    if (view.kind !== 'off') return;
    let stopped = false;
    const timer = setInterval(async () => {
      if (stopped || AppState.currentState !== 'active') return;
      try {
        const p = await DashboardRepository.getTripPayment(tripId);
        if (stopped || p.reason === 'pay-now-off') return;
        if (p.status === 'due') await loadQr();
        else if (p.status === 'paid') show({ kind: 'paid', payment: p });
        else if (p.status === 'not-ready') show({ kind: 'preparing' });
        else show({ kind: 'hidden' });
      } catch {
        // Ask again next time.
      }
    }, OFF_POLL_MS);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [view.kind, tripId, loadQr, show]);

  // Just delivered: the invoice is being raised; check again until it is.
  useEffect(() => {
    if (view.kind !== 'preparing') return;
    const timer = setInterval(() => {
      if (Date.now() - startedAt.current > INVOICE_WAIT_MS) {
        clearInterval(timer);
        show({ kind: 'error' });
        return;
      }
      void loadQr();
    }, 5000);
    return () => clearInterval(timer);
  }, [view.kind, loadQr, show]);

  /**
   * Sends the QR and a pay link to the customer's own WhatsApp (the server
   * knows the number). The new QR it makes replaces the one on screen, so the
   * one being watched for payment is always the latest.
   */
  const share = async () => {
    if (sharing || cooldown > 0) return;
    setSharing(true);
    setShareError(null);
    try {
      const p = await DashboardRepository.shareTripPaymentQr(tripId);
      if (p.status === 'paid') {
        show({ kind: 'paid', payment: p });
      } else if (p.status === 'due' && p.qrcode) {
        paymentId.current = p.paymentId;
        qrCharges.current = p.chargesTotal ?? 0;
        show({ kind: 'qr', payment: p });
        if (alive.current) {
          setSent({ to: p.sentTo ?? '', at: new Date() });
          setCooldown(p.retryAfterSec ?? 45);
        }
      }
    } catch (e) {
      if (!alive.current) return;
      // Sent a moment ago (from here, or before the screen was reopened): not
      // a failure — show it as sent, with the countdown to the next one.
      const data = e instanceof AppException ? (e.data as any) : undefined;
      if (data?.code === 'ALREADY_SENT') {
        setSent((prev) => prev ?? { to: typeof data.sentTo === 'string' ? data.sentTo : '', at: new Date() });
        setCooldown(Number(data.retryAfterSec) || 30);
        return;
      }
      // The server's own sentence, without the client's "Invalid Request: " tag.
      setShareError(e instanceof Error ? e.message.replace(/^Invalid Request: /, '') : Strings.collectPayShareFailed);
    } finally {
      if (alive.current) setSharing(false);
    }
  };

  // The "send again in 0:38" countdown.
  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const refresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    startedAt.current = Date.now();
    await loadQr();
    if (alive.current) setRefreshing(false);
  };

  // Nothing until the server has said there's something to collect: most
  // trips have nothing, and a card that flashed up and vanished would worry.
  if (view.kind === 'hidden' || view.kind === 'loading' || view.kind === 'off') return null;

  if (view.kind === 'paid') {
    const p = view.payment;
    const via = [p.method ? p.method.replace(/_/g, ' ').toUpperCase() : '', p.upiApp]
      .filter(Boolean)
      .join(' · ');
    return (
      <View style={[styles.card, styles.paidCard]}>
        <View style={styles.paidIcon}>
          <MaterialCommunityIcons name="check-bold" size={28} color={AppColors.white} />
        </View>
        <View style={styles.paidBody}>
          <Text style={styles.paidTitle}>{Strings.collectPayPaidTitle}</Text>
          {p.amount != null ? (
            <Text style={styles.paidAmount}>{`${Strings.rupeesSign}${formatRupees(p.amount)}`}</Text>
          ) : null}
          {p.chargesTotal ? (
            <Text style={styles.paidText}>
              {Strings.collectPayChargesPaid.replace('{amount}', `${Strings.rupeesSign}${formatRupees(p.chargesTotal)}`)}
            </Text>
          ) : null}
          <Text style={styles.paidText}>
            {[via, p.orderNumber ? Strings.collectPayOrder.replace('{order}', p.orderNumber) : '']
              .filter(Boolean)
              .join('  ·  ')}
          </Text>
          <Text style={styles.paidText}>{Strings.collectPayPaidBody}</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <View style={styles.headIcon}>
          <MaterialCommunityIcons name="qrcode-scan" size={20} color={AppColors.white} />
        </View>
        <View style={styles.headText}>
          <Text style={styles.title}>{Strings.collectPayTitle}</Text>
          <Text style={styles.subtitle}>{Strings.collectPaySubtitle}</Text>
        </View>
      </View>

      {view.kind === 'preparing' ? (
        <View style={styles.waitBox}>
          <ActivityIndicator color={AppColors.primary} />
          <Text style={styles.waitTitle}>{Strings.collectPayPreparing}</Text>
          <Text style={styles.waitText}>{Strings.collectPayPreparingBody}</Text>
        </View>
      ) : null}

      {view.kind === 'error' ? (
        <View style={styles.waitBox}>
          <MaterialCommunityIcons name="alert-circle-outline" size={26} color={AppColors.error500} />
          <Text style={styles.waitTitle}>{Strings.collectPayError}</Text>
          <Pressable style={styles.retry} onPress={() => void refresh()} accessibilityRole="button">
            <Text style={styles.retryText}>{Strings.collectPayRetry}</Text>
          </Pressable>
        </View>
      ) : null}

      {view.kind === 'qr' ? (
        <>
          {view.payment.amount != null ? (
            <Text style={styles.amount}>{`${Strings.rupeesSign}${formatRupees(view.payment.amount)}`}</Text>
          ) : null}
          {view.payment.orderNumber && !view.payment.charges.length ? (
            <Text style={styles.orderLine}>
              {Strings.collectPayOrder.replace('{order}', view.payment.orderNumber)}
            </Text>
          ) : null}
          {view.payment.charges.length ? <ChargesBreakdown payment={view.payment} /> : null}

          {/* Always on white, in dark mode too: a scanner needs the contrast. */}
          <View style={qrFrame}>
            <Image
              source={{ uri: view.payment.qrcode }}
              style={qrImage}
              resizeMode="contain"
              accessibilityLabel={Strings.collectPayScan}
            />
          </View>

          <Text style={styles.scan}>{Strings.collectPayScan}</Text>

          {cooldown > 0 && !sharing ? (
            // Just sent: the button says so, and when it can go again.
            <View style={styles.shareDone} accessibilityRole="text">
              <MaterialCommunityIcons name="check-circle" size={20} color="#128C4A" />
              <Text style={styles.shareDoneText}>{Strings.collectPaySentShort}</Text>
              <View style={styles.countdown}>
                <MaterialCommunityIcons name="timer-sand" size={14} color="#128C4A" />
                <Text style={styles.countdownText}>
                  {Strings.collectPayResendIn.replace('{time}', clock(cooldown))}
                </Text>
              </View>
            </View>
          ) : (
            <Pressable
              style={({ pressed }) => [styles.shareBtn, (pressed || sharing) && styles.shareBtnPressed]}
              onPress={() => void share()}
              disabled={sharing}
              accessibilityRole="button"
            >
              {sharing ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <MaterialCommunityIcons name="whatsapp" size={22} color="#FFFFFF" />
              )}
              <Text style={styles.shareText}>
                {sharing ? Strings.collectPaySharing : sent ? Strings.collectPayShareAgain : Strings.collectPayShare}
              </Text>
            </Pressable>
          )}

          {sent ? (
            <View style={styles.sent}>
              <View style={styles.sentIcon}>
                <MaterialCommunityIcons name="whatsapp" size={20} color="#FFFFFF" />
              </View>
              <View style={styles.sentBody}>
                <View style={styles.sentHead}>
                  <Text style={styles.sentTitle}>{Strings.collectPaySentTitle}</Text>
                  <Text style={styles.sentTime}>{timeOf(sent.at)}</Text>
                </View>
                <Text style={styles.sentText}>{Strings.collectPaySentBody.replace('{to}', sent.to || '—')}</Text>
                <View style={styles.sentChecks}>
                  <Text style={styles.sentCheck}>✓ QR</Text>
                  <Text style={styles.sentCheck}>✓ {Strings.collectPayLinkLabel}</Text>
                  <Text style={styles.sentCheck}>✓ {Strings.rupeesSign}{formatRupees(view.payment.amount ?? 0)}</Text>
                </View>
              </View>
            </View>
          ) : null}

          {shareError ? (
            <View style={styles.shareError}>
              <MaterialCommunityIcons name="alert-circle" size={20} color={AppColors.error500} />
              <View style={styles.sentBody}>
                <Text style={styles.shareErrorTitle}>{Strings.collectPayShareFailed}</Text>
                <Text style={styles.shareErrorText}>{shareError}</Text>
              </View>
              <Pressable onPress={() => setShareError(null)} hitSlop={10} accessibilityRole="button">
                <MaterialCommunityIcons name="close" size={18} color={TextShade.c700} />
              </Pressable>
            </View>
          ) : null}

          <View style={styles.waiting}>
            <ActivityIndicator size="small" color={AppColors.primary} />
            <Text style={styles.waitingText}>{Strings.collectPayWaiting}</Text>
          </View>

          <View style={styles.actions}>
            <Pressable
              style={styles.linkBtn}
              onPress={() => void refresh()}
              disabled={refreshing}
              accessibilityRole="button"
            >
              <MaterialCommunityIcons name="refresh" size={18} color={AppColors.primary} />
              <Text style={styles.linkText}>{Strings.collectPayRefresh}</Text>
            </Pressable>
            {view.payment.testPayUrl ? (
              <Pressable
                style={styles.linkBtn}
                onPress={() => void Linking.openURL(view.payment.testPayUrl!)}
                accessibilityRole="button"
              >
                <MaterialCommunityIcons name="flask-outline" size={18} color={AppColors.primary} />
                <Text style={styles.linkText}>{Strings.collectPayTest}</Text>
              </Pressable>
            ) : null}
          </View>

          <View style={styles.note}>
            <MaterialCommunityIcons name="information-outline" size={16} color={TextShade.c700} />
            <Text style={styles.noteText}>{Strings.collectPayNotYours}</Text>
          </View>
        </>
      ) : null}
    </View>
  );
}

/**
 * Delivered order + each unpaid cancel charge = the QR's total, so the driver
 * can tell the customer exactly what they are paying for.
 */
function ChargesBreakdown({ payment }: { payment: TripPayment }) {
  const rs = (n: number) => `${Strings.rupeesSign}${formatRupees(n)}`;
  return (
    <View style={styles.bill}>
      <View style={styles.billRow}>
        <View style={styles.billLabel}>
          <Text style={styles.billTitle}>{Strings.collectPayThisOrder}</Text>
          {payment.orderNumber ? <Text style={styles.billSub}>{payment.orderNumber}</Text> : null}
        </View>
        <Text style={styles.billAmount}>{rs(payment.orderAmount ?? 0)}</Text>
      </View>
      {payment.charges.map((c, i) => (
        <View key={`${c.orderNumber ?? ''}-${i}`} style={styles.billRow}>
          <View style={styles.billLabel}>
            <View style={styles.chargeHead}>
              <MaterialCommunityIcons name="close-circle-outline" size={14} color="#B54708" />
              <Text style={[styles.billTitle, styles.chargeText]}>{Strings.collectPayCancelCharge}</Text>
            </View>
            {c.orderNumber ? (
              <Text style={styles.billSub}>{Strings.collectPayCancelledOrder.replace('{order}', c.orderNumber)}</Text>
            ) : null}
          </View>
          <Text style={[styles.billAmount, styles.chargeText]}>+ {rs(c.amount)}</Text>
        </View>
      ))}
      <View style={styles.billDivider} />
      <View style={styles.billRow}>
        <Text style={styles.billTotal}>{Strings.collectPayTotal}</Text>
        <Text style={[styles.billTotal, styles.billTotalAmount]}>{rs(payment.amount ?? 0)}</Text>
      </View>
      <Text style={styles.billNote}>{Strings.collectPayChargesNote}</Text>
    </View>
  );
}

/** 38 → "0:38". */
function clock(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** "3:43 pm". */
function timeOf(date: Date): string {
  const h = date.getHours();
  return `${h % 12 || 12}:${String(date.getMinutes()).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}

// Outside themed(): white stays white in dark mode, for the scanner.
const qrFrame = {
  alignSelf: 'center' as const,
  marginTop: 14,
  padding: 12,
  borderRadius: 16,
  backgroundColor: '#FFFFFF',
  borderWidth: 1,
  borderColor: '#D9E3E7',
};
const qrImage = { width: 240, height: 240 };

const styles = themed(() => ({
  card: {
    marginHorizontal: 16,
    marginTop: 12,
    padding: 16,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: Primary.c300,
    backgroundColor: AppColors.white,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  headIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: AppColors.primary,
  },
  headText: { flex: 1 },
  title: { ...Typography.subtitle1.extraBold, color: AppColors.text },
  subtitle: { ...Typography.body2.regular, color: TextShade.c700 },
  amount: {
    ...Typography.h2.extraBold,
    color: AppColors.primary,
    textAlign: 'center',
    marginTop: 14,
  },
  orderLine: { ...Typography.body2.semiBold, color: TextShade.c700, textAlign: 'center' },
  bill: {
    marginTop: 12,
    padding: 12,
    borderRadius: 12,
    backgroundColor: Primary.c100,
    gap: 8,
  },
  billRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  billLabel: { flex: 1, gap: 1 },
  billTitle: { ...Typography.body2.bold, color: AppColors.text },
  billSub: { ...Typography.caption.regular, color: TextShade.c700 },
  billAmount: { ...Typography.body2.extraBold, color: AppColors.text },
  chargeHead: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  chargeText: { color: '#B54708' },
  billDivider: { height: 1, backgroundColor: Primary.c300 },
  billTotal: { ...Typography.subtitle2.extraBold, color: AppColors.text },
  billTotalAmount: { color: AppColors.primary },
  billNote: { ...Typography.caption.regular, color: TextShade.c700 },
  scan: {
    ...Typography.body2.semiBold,
    color: AppColors.text,
    textAlign: 'center',
    marginTop: 12,
    paddingHorizontal: 8,
  },
  waiting: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: Primary.c100,
  },
  waitingText: { ...Typography.body2.semiBold, color: AppColors.primary },
  // WhatsApp's own green, so the driver knows at a glance where it goes.
  shareBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 14,
    minHeight: 48,
    borderRadius: 12,
    backgroundColor: '#25D366',
  },
  shareBtnPressed: { opacity: 0.8 },
  shareText: { ...Typography.button1.extraBold, color: '#FFFFFF' },
  shareDone: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 14,
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#25D366',
    backgroundColor: '#E9FBF0',
  },
  shareDoneText: { ...Typography.button1.extraBold, color: '#128C4A', flex: 1 },
  countdown: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
  },
  countdownText: { ...Typography.caption.bold, color: '#128C4A' },
  sent: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 10,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: AppColors.success300,
    backgroundColor: AppColors.success50,
  },
  sentIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#25D366',
  },
  sentBody: { flex: 1, gap: 2 },
  sentHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  sentTitle: { ...Typography.body2.extraBold, color: AppColors.success500 },
  sentTime: { ...Typography.caption.semiBold, color: '#067647' },
  sentText: { ...Typography.caption.regular, color: '#067647' },
  sentChecks: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  sentCheck: {
    ...Typography.caption.bold,
    color: '#067647',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: '#D1FADF',
    overflow: 'hidden',
  },
  shareError: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginTop: 10,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#FDA29B',
    backgroundColor: '#FEF3F2',
  },
  shareErrorTitle: { ...Typography.body2.extraBold, color: AppColors.error500 },
  shareErrorText: { ...Typography.caption.regular, color: AppColors.error600 },
  actions: { flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', gap: 18, marginTop: 10 },
  linkBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6 },
  linkText: { ...Typography.button2.bold, color: AppColors.primary },
  note: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 10,
    padding: 10,
    borderRadius: 10,
    backgroundColor: '#FFF8EB',
  },
  noteText: { ...Typography.caption.semiBold, color: TextShade.c800, flex: 1 },
  waitBox: { alignItems: 'center', gap: 6, paddingVertical: 18 },
  waitTitle: { ...Typography.subtitle2.bold, color: AppColors.text, textAlign: 'center' },
  waitText: { ...Typography.body2.regular, color: TextShade.c700, textAlign: 'center' },
  retry: {
    marginTop: 6,
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: AppColors.primary,
  },
  retryText: { ...Typography.button2.bold, color: AppColors.white },
  paidCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderColor: AppColors.success300,
    backgroundColor: AppColors.success50,
  },
  paidIcon: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: AppColors.success500,
  },
  paidBody: { flex: 1, gap: 2 },
  paidTitle: { ...Typography.subtitle1.extraBold, color: AppColors.success500 },
  paidAmount: { ...Typography.h4.extraBold, color: '#067647' },
  paidText: { ...Typography.body2.regular, color: '#067647' },
}));
