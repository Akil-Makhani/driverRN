/**
 * Sidebar > Subscription.
 *
 * A subscribed driver rings first on every new order out to the last ring
 * (Tempo App Setting, e.g. 50 km); other drivers ring a few minutes later
 * (bst-api driverSubscription.service.ts and dispatch.service.ts).
 *
 * Subscribing is one UPI AutoPay approval (bst-api driverAutopay.service.ts
 * subscribe): approving it in the driver's UPI app pays the first period, and
 * the same mandate takes the price from their bank every period after that -
 * autopay is on from the first day, with no switch to find. "Cancel
 * subscription" stops the bank debits; the period already paid runs to its
 * end, and "Subscribe again" starts a new mandate.
 *
 * The driver is told, in their language, what the Cancel button does and what
 * happens without it: before subscribing (a confirm with the three facts),
 * right after (a popup with the real dates), and always under the button.
 */
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ActionConfirmDialog } from '@/components/action-confirm-dialog';
import { AppBar } from '@/components/app-bar';
import { TruckLoader } from '@/components/truck-loader';
import { PrimaryButton } from '@/core/constants/buttons';
import { AppColors, Primary, TextShade, tc } from '@/core/constants/colors';
import { Strings } from '@/core/constants/strings';
import { Typography } from '@/core/constants/typography';
import { SubscriptionRepository } from '@/core/services/subscription-repository';
import { themed } from '@/core/theme/themed';
import { formatRupees } from '@/core/utils/number-format';
import { useLanguageStore } from '@/core/i18n/language';
import { useWalletPushRefresh } from '@/features/notification/use-wallet-push-refresh';
import { isSuccess } from '@/types/api';
import type { SubscriptionStatus } from '@/types/subscription';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** "15 Jan 2027" in the app's language - a date only: the minute means nothing to a driver. */
const dayLabel = (iso?: string): string => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const lang = useLanguageStore.getState().language;
  const locale = lang === 'hi' ? 'hi-IN' : lang === 'gu' ? 'gu-IN' : 'en-IN';
  try {
    return d.toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' });
  } catch {
    return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
  }
};

/** The last answer, so reopening the screen shows it at once while it refreshes. */
let lastStatus: SubscriptionStatus | null = null;

export default function SubscriptionScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [data, setDataState] = useState<SubscriptionStatus | null>(lastStatus);
  // The spinner only when there is nothing to show yet.
  const [loading, setLoading] = useState(lastStatus == null);
  const setData = useCallback((d: SubscriptionStatus | null) => {
    if (d) lastStatus = d;
    setDataState(d);
  }, []);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [cancelOpen, setCancelOpen] = useState(false);
  /** Before subscribing: how it works, and what Cancel does. */
  const [askOpen, setAskOpen] = useState(false);
  /** Just subscribed: the same, with the real dates. */
  const [onInfo, setOnInfo] = useState<{ until: string; next: string; price: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const response = await SubscriptionRepository.status();
      if (isSuccess(response) && response.data) {
        setData(response.data);
        setFailed(false);
      } else {
        setFailed(true);
      }
    } catch (e) {
      if (__DEV__) console.log('subscription status failed:', e);
      setFailed(true);
    }
  }, [setData]);

  useEffect(() => {
    void load().finally(() => setLoading(false));
  }, [load]);
  // A bank debit, a failed one, or the office starting it: a push; reload on it.
  useWalletPushRefresh(load);

  /** Subscribe: approve the UPI AutoPay mandate; the approval pays the first period. */
  const subscribe = async () => {
    setAskOpen(false);
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const mandate = await SubscriptionRepository.subscribe();
      // The app's own AutoPay screen (installed UPI apps, UPI ID), not
      // Cashfree's page. This screen reloads when it comes back.
      router.push({
        pathname: '/subscription-autopay',
        params: {
          subscriptionId: mandate.subscriptionId,
          chargesNow: mandate.chargesNow ? '1' : '0',
          amount: String(data?.price ?? 0),
          days: String(data?.days ?? 30),
          untilIso: data?.untilIso ?? '',
        },
      });
    } catch (e: any) {
      setError(e?.message || Strings.subscriptionLoadFailed);
    }
    setBusy(false);
  };

  // Back from the AutoPay or payment screen: show what is true now.
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  /** Cancel subscription: no more bank debits; the paid period runs to its end. */
  const cancel = async () => {
    setCancelOpen(false);
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const r = await SubscriptionRepository.cancel();
      if (r.data) {
        setData(r.data);
        setNotice(Strings.subCancelled.replace('{date}', dayLabel(r.data.untilIso)));
      }
    } catch (e: any) {
      setError(e?.message || Strings.subscriptionLoadFailed);
    }
    setBusy(false);
  };

  const price = formatRupees(data?.price ?? 0);
  const days = String(data?.days ?? 30);
  const autopay = data?.autopay;
  const renewing = autopay?.state === 'on';
  const pending = autopay?.state === 'pending';
  /** Paid till a date, but no longer renewing (cancelled, or bought before autopay). */
  const endsSoon = !!data?.active && !renewing && !pending;
  const untilDay = dayLabel(data?.untilIso);
  /** Where a new payment now would end: one period after the paid one. */
  const newEndDay = data?.untilIso
    ? dayLabel(new Date(new Date(data.untilIso).getTime() + (Number(data?.days) || 30) * 24 * 60 * 60 * 1000).toISOString())
    : '';
  const nextDay = dayLabel(autopay?.nextChargeAtIso ?? data?.untilIso);
  /** "₹200 a month" when the period is a month, else "₹200 for 7 days". */
  const monthly = Number(days) >= 28 && Number(days) <= 31;

  return (
    <View style={styles.screen}>
      <AppBar title={Strings.subscriptionTitle} leading="back" onLeadingPress={() => router.back()} />

      {loading ? (
        <View style={styles.center}>
          <TruckLoader />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}
          refreshControl={
            <RefreshControl refreshing={false} onRefresh={() => void load()} colors={[AppColors.primary]} />
          }
        >
          {failed && !data ? <Text style={styles.failed}>{Strings.subscriptionLoadFailed}</Text> : null}

          {notice ? (
            <Pressable onPress={() => setNotice('')} style={styles.notice}>
              <MaterialCommunityIcons name="check-circle-outline" size={20} color={AppColors.success500} />
              <Text style={styles.noticeText}>{notice}</Text>
            </Pressable>
          ) : null}

          {data ? (
            <>
              {/* On or off, and till when. */}
              <View style={[styles.hero, data.active ? styles.heroOn : styles.heroOff]}>
                <View style={styles.heroTop}>
                  <View style={styles.heroIcon}>
                    <MaterialCommunityIcons
                      name={data.active ? 'crown' : 'crown-outline'}
                      size={24}
                      color={data.active ? '#B54708' : TextShade.c600}
                    />
                  </View>
                  <View style={styles.heroText}>
                    <Text style={styles.heroTitle}>
                      {data.active ? Strings.subscriptionHeroActive : Strings.subscriptionHeroInactive}
                    </Text>
                    {data.active && data.until ? (
                      <Text style={styles.heroSub}>{Strings.easyTill.replace('{date}', dayLabel(data.untilIso))}</Text>
                    ) : null}
                  </View>
                  {data.active ? (
                    <View style={styles.daysPill}>
                      <Text style={styles.daysPillText}>
                        {Strings.subscriptionDaysLeft.replace('{n}', String(data.daysLeft))}
                      </Text>
                    </View>
                  ) : null}
                </View>
              </View>

              {/* What it gives: only the driver's gain. */}
              <View style={styles.card}>
                <Text style={styles.sectionTitle}>{Strings.subscriptionBenefitTitle}</Text>
                {/* No km here: the reach is the office's setting, not the driver's business. */}
                <Benefit icon="bell-ring-outline" text={Strings.subscriptionBenefit1} />
                <Benefit icon="trending-up" text={Strings.subscriptionBenefit2} />
              </View>

              {/* The plan, in one of four plain states: a big line saying what
                  happens, one short line, one button with words on it. */}
              {data.onSale || data.active ? (
                <View style={[styles.card, renewing && styles.cardRenewing, endsSoon && styles.cardStopping]}>
                  {renewing ? (
                    <>
                      <View style={styles.stateRow}>
                        <MaterialCommunityIcons name="autorenew" size={22} color={AppColors.success500} />
                        <Text style={styles.stateTitle}>{Strings.easyRenewTitle}</Text>
                      </View>
                      <Text style={styles.stateBig}>
                        {Strings.easyNextPay
                          .replace('{price}', formatRupees(autopay?.amount || data.price))
                          .replace('{date}', nextDay)}
                      </Text>
                      <Pressable
                        disabled={busy}
                        onPress={() => setCancelOpen(true)}
                        style={[styles.cancelButton, busy && styles.disabled]}
                      >
                        <Text style={styles.cancelText}>{Strings.subCancelButton}</Text>
                      </Pressable>
                      <Text style={styles.smallNote}>{Strings.easyIfCancel.replace('{date}', untilDay)}</Text>
                    </>
                  ) : pending ? (
                    <>
                      <View style={styles.stateRow}>
                        <MaterialCommunityIcons name="timer-sand" size={22} color="#B54708" />
                        <Text style={styles.stateTitle}>{Strings.easyPendingTitle}</Text>
                      </View>
                      <Text style={styles.hint}>{Strings.easyPendingLine}</Text>
                      <Pressable
                        disabled={busy}
                        onPress={() => setCancelOpen(true)}
                        style={[styles.cancelButton, busy && styles.disabled]}
                      >
                        <Text style={styles.cancelText}>{Strings.subCancelButton}</Text>
                      </Pressable>
                    </>
                  ) : endsSoon ? (
                    <>
                      <View style={styles.stateRow}>
                        <MaterialCommunityIcons name="calendar-remove" size={22} color={AppColors.error500} />
                        <Text style={styles.stateTitle}>{Strings.easyStopsTitle.replace('{date}', untilDay)}</Text>
                      </View>
                      <Text style={styles.hint}>{Strings.easyStopsLine}</Text>
                      {data.onSale ? (
                        <Pressable
                          disabled={busy}
                          onPress={() => setAskOpen(true)}
                          style={[styles.payButton, busy && styles.disabled]}
                        >
                          <Text style={styles.payText}>{Strings.subSubscribeAgain.replace('{price}', price)}</Text>
                        </Pressable>
                      ) : null}
                    </>
                  ) : (
                    <>
                      <Text style={styles.price}>
                        {monthly
                          ? Strings.easyBuyTitle.replace('{price}', price)
                          : Strings.subscriptionPrice.replace('{price}', price).replace('{days}', days)}
                      </Text>
                      <Text style={styles.hint}>{Strings.easyBuyLine}</Text>
                      {data.onSale ? (
                        <Pressable
                          disabled={busy}
                          onPress={() => setAskOpen(true)}
                          style={[styles.payButton, busy && styles.disabled]}
                        >
                          <Text style={styles.payText}>{Strings.easyBuyButton.replace('{price}', price)}</Text>
                        </Pressable>
                      ) : (
                        <Text style={styles.hint}>{Strings.subscriptionNotOnSale}</Text>
                      )}
                    </>
                  )}
                  {error ? <Text style={styles.warning}>{error}</Text> : null}
                </View>
              ) : (
                <View style={styles.card}>
                  <Text style={styles.hint}>{Strings.subscriptionNotOnSale}</Text>
                </View>
              )}

              {/* Past payments. */}
              {data.history.length ? (
                <View style={styles.card}>
                  <Text style={styles.sectionTitle}>{Strings.subscriptionHistory}</Text>
                  {data.history.map((h, i) => (
                    <View key={h.id ?? i} style={[styles.historyRow, i > 0 && styles.historyLine]}>
                      <View style={styles.historyMain}>
                        <Text style={styles.historyTitle}>
                          {h.paidFrom === 'wallet'
                            ? Strings.subscriptionPaidWallet
                            : h.paidFrom === 'autopay'
                              ? Strings.subscriptionPaidAutopay
                              : h.paidFrom === 'online'
                                ? Strings.subscriptionOptOnline
                                : Strings.subscriptionPaidOffice}
                        </Text>
                        <Text style={styles.historySub}>
                          {Strings.subscriptionPeriod.replace('{days}', String(h.days)).replace('{date}', h.endsAt ?? '')}
                        </Text>
                        {h.paidAt ? <Text style={styles.historyDate}>{h.paidAt}</Text> : null}
                      </View>
                      <Text style={styles.historyAmount}>{`₹${formatRupees(h.amount)}`}</Text>
                    </View>
                  ))}
                </View>
              ) : null}
            </>
          ) : null}
        </ScrollView>
      )}

      {busy ? <TruckLoader fill veil /> : null}

      {/* Before subscribing: what happens now, if kept, and if cancelled. */}
      <ActionConfirmDialog
        visible={askOpen}
        tone="primary"
        icon="crown"
        title={Strings.subAskTitle.replace('{price}', price)}
        message={Strings.subAskBody}
        details={
          endsSoon
            ? [
                // Still paid till a date: this payment adds a period after it.
                Strings.subAgainNow.replace('{price}', price).replace('{date}', newEndDay),
                Strings.subAgainKeep.replace('{date}', newEndDay).replace('{price}', price),
                Strings.subHowCancel.replace('{button}', Strings.subCancelButton),
              ]
            : [
                Strings.subHowNow.replace('{price}', price).replace('{days}', days),
                Strings.subHowKeep.replace(/\{price\}/g, price).replace('{days}', days),
                Strings.subHowCancel.replace('{button}', Strings.subCancelButton),
              ]
        }
        confirmLabel={Strings.subAskYes}
        cancelLabel={Strings.subAskNo}
        onConfirm={() => void subscribe()}
        onCancel={() => setAskOpen(false)}
      />

      {/* Just subscribed: the same, with the real dates. One button. */}
      <ActionConfirmDialog
        visible={onInfo != null}
        tone="success"
        icon="check-circle-outline"
        title={Strings.subOnTitle}
        message={Strings.subOnBody.replace('{date}', onInfo?.until ?? '')}
        details={
          onInfo
            ? [
                Strings.subIfKeep.replace('{date}', onInfo.next).replace('{price}', onInfo.price),
                Strings.subIfCancel.replace('{button}', Strings.subCancelButton).replace('{date}', onInfo.until),
              ]
            : undefined
        }
        cancelLabel={Strings.subGotIt}
        onCancel={() => setOnInfo(null)}
      />

      <ActionConfirmDialog
        visible={cancelOpen}
        tone="danger"
        icon="close-circle-outline"
        title={Strings.subCancelTitle}
        message={Strings.subCancelBody.replace('{date}', untilDay)}
        confirmLabel={Strings.subCancelYes}
        cancelLabel={Strings.subCancelNo}
        onConfirm={() => void cancel()}
        onCancel={() => setCancelOpen(false)}
      />
    </View>
  );
}

function Benefit({ icon, text }: { icon: keyof typeof MaterialCommunityIcons.glyphMap; text: string }) {
  return (
    <View style={styles.benefit}>
      <MaterialCommunityIcons name={icon} size={20} color={AppColors.primary} />
      <Text style={styles.benefitText}>{text}</Text>
    </View>
  );
}

const styles = themed(() => ({
  screen: { flex: 1, backgroundColor: AppColors.white },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  content: { padding: 16, gap: 14 },
  failed: { ...Typography.body2.regular, color: AppColors.error500, textAlign: 'center' },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 10,
    backgroundColor: AppColors.success50,
  },
  noticeText: { ...Typography.body2.semiBold, color: AppColors.success500, flex: 1 },
  hero: { borderRadius: 18, padding: 18, borderWidth: 1 },
  heroOn: { backgroundColor: tc('#FFFAEB'), borderColor: tc('#FEC84B') },
  heroOff: { backgroundColor: Primary.c100, borderColor: Primary.c200 },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  heroIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: AppColors.white,
  },
  heroText: { flex: 1 },
  heroTitle: { ...Typography.subtitle1.extraBold, color: AppColors.text },
  heroSub: { ...Typography.body2.semiBold, color: TextShade.c700, marginTop: 2 },
  daysPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, backgroundColor: tc('#FEF0C7') },
  daysPillText: { ...Typography.caption.bold, color: '#B54708' },
  card: { borderRadius: 14, padding: 16, borderWidth: 1, borderColor: Primary.c200, gap: 10 },
  cardRenewing: { borderColor: AppColors.success500, backgroundColor: AppColors.success50 },
  cardStopping: { borderColor: tc('#FDA29B'), backgroundColor: tc('#FEF3F2') },
  stateRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  stateTitle: { ...Typography.subtitle1.extraBold, color: AppColors.text, flex: 1 },
  stateBig: { ...Typography.h4.extraBold, color: AppColors.text },
  smallNote: { ...Typography.body2.regular, color: TextShade.c700, textAlign: 'center' },
  sectionTitle: { ...Typography.subtitle2.extraBold, color: AppColors.text },
  benefit: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  benefitText: { ...Typography.body2.semiBold, color: TextShade.c700, flex: 1 },
  planHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  price: { ...Typography.h4.extraBold, color: AppColors.text, flexShrink: 1 },
  renewPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: AppColors.white,
  },
  renewPillText: { ...Typography.caption.bold, color: AppColors.success500 },
  hint: { ...Typography.body2.regular, color: TextShade.c700 },
  payButton: { ...PrimaryButton.shape, marginTop: 4 },
  payText: { ...PrimaryButton.label },
  cancelButton: {
    height: 48,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: AppColors.error500,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
    backgroundColor: AppColors.white,
  },
  cancelText: { ...Typography.body1.bold, color: AppColors.error500 },
  disabled: { opacity: 0.4 },
  warning: { ...Typography.body2.semiBold, color: AppColors.error500 },
  historyRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8 },
  historyLine: { borderTopWidth: 1, borderTopColor: Primary.c200 },
  historyMain: { flex: 1, gap: 2 },
  historyTitle: { ...Typography.body1.bold, color: AppColors.text },
  historySub: { ...Typography.body2.regular, color: TextShade.c700 },
  historyDate: { ...Typography.caption.regular, color: TextShade.c600 },
  historyAmount: { ...Typography.body1.extraBold, color: AppColors.text },
}));
