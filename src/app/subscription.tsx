/**
 * Sidebar > Subscription.
 *
 * A subscribed driver rings first on every new order out to the last ring
 * (Tempo App Setting, e.g. 50 km); other drivers ring a few minutes later
 * (bst-api driverSubscription.service.ts and dispatch.service.ts). The driver
 * picks how to pay here: from the wallet, or online on the app's own payment
 * screen (subscription-checkout.tsx: a row per UPI app that opens it with the
 * amount filled in; card / net banking via Cashfree). Or
 * they pay the office, who starts it from the admin panel.
 * A renewal while one runs is added to its end.
 */
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ActionConfirmDialog } from '@/components/action-confirm-dialog';
import { AppBar } from '@/components/app-bar';
import { TruckLoader } from '@/components/truck-loader';
import { PrimaryButton } from '@/core/constants/buttons';
import { AppColors, Primary, TextShade, tc } from '@/core/constants/colors';
import { Strings } from '@/core/constants/strings';
import { Typography } from '@/core/constants/typography';
import { SubscriptionRepository } from '@/core/services/subscription-repository';
import { hasNativeCheckout, openAutopayCheckout } from '@/features/subscription/native-checkout';
import { themed } from '@/core/theme/themed';
import { formatRupees } from '@/core/utils/number-format';
import { useWalletPushRefresh } from '@/features/notification/use-wallet-push-refresh';
import { isSuccess } from '@/types/api';
import type { SubscriptionStatus } from '@/types/subscription';

/** After a purchase: tell the driver autopay can take it from the bank next time. */
const withAutopayHint = (text: string, d: SubscriptionStatus): string =>
  d.autopay?.available && d.autopay.state === 'off'
    ? `${text} ${Strings.autopayAfterBuy.replace('{price}', formatRupees(d.autopay.amount || d.price))}`
    : text;

export default function SubscriptionScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [data, setData] = useState<SubscriptionStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [autopayOffOpen, setAutopayOffOpen] = useState(false);
  /** How the driver chose to pay. */
  const [method, setMethod] = useState<'wallet' | 'online' | null>(null);
  /** The online payment opened in the browser, checked when the app is back. */
  const openPayment = useRef<string | null>(null);
  /** Set by the pay page's "back to the app" link. */
  const { payment: returnedPayment } = useLocalSearchParams<{ payment?: string }>();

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
  }, []);

  useEffect(() => {
    void load().finally(() => setLoading(false));
  }, [load]);
  // The office starting it (or a wallet change) pushes; reload on it.
  useWalletPushRefresh(load);

  // Wallet when it has enough, else online.
  useEffect(() => {
    if (!data || method) return;
    if (data.canPayFromWallet) setMethod('wallet');
    else if (data.canPayOnline) setMethod('online');
  }, [data, method]);

  /** Asks the server whether the online payment went through, and says so. */
  const verify = useCallback(async (paymentId: string) => {
    setBusy(true);
    setError('');
    try {
      const response = await SubscriptionRepository.verifyOnline(paymentId);
      if (isSuccess(response) && response.data) {
        setData(response.data);
        if (response.data.payment === 'paid') {
          openPayment.current = null;
          setNotice(withAutopayHint(Strings.subscriptionStarted.replace('{date}', response.data.until ?? ''), response.data));
        } else if (response.data.payment === 'pending') {
          setError(Strings.subscriptionOnlinePending);
        } else {
          openPayment.current = null;
          setError(Strings.subscriptionOnlineNotPaid);
        }
      }
    } catch (e: any) {
      setError(e?.message || Strings.subscriptionLoadFailed);
    }
    setBusy(false);
  }, []);

  // Back from the browser by the page's link...
  useEffect(() => {
    if (returnedPayment) void verify(String(returnedPayment));
  }, [returnedPayment, verify]);
  // ...or back from the in-app payment screen (paid, or closed with Back).
  useFocusEffect(
    useCallback(() => {
      if (openPayment.current) void verify(openPayment.current);
    }, [verify]),
  );

  /** Online: our own payment screen (subscription-checkout.tsx), on a fresh Cashfree order. */
  const payOnline = async () => {
    setBusy(true);
    setError('');
    try {
      const checkout = await SubscriptionRepository.payOnline();
      openPayment.current = checkout.paymentId;
      router.push({
        pathname: '/subscription-checkout',
        params: {
          paymentId: checkout.paymentId,
          amount: String(checkout.amount),
          days: String(data?.days ?? 30),
          sessionId: checkout.paymentSessionId ?? '',
          orderId: checkout.cashfreeOrderId ?? '',
          env: checkout.environment,
          checkoutUrl: checkout.checkoutUrl,
        },
      });
    } catch (e: any) {
      setError(e?.message || Strings.subscriptionOnlineFailed);
    }
    setBusy(false);
  };

  /** Autopay on: approve the UPI AutoPay mandate on Cashfree's screen. */
  const autopayOn = async () => {
    setError('');
    if (!hasNativeCheckout()) {
      setError(Strings.autopayNeedsUpdate);
      return;
    }
    setBusy(true);
    try {
      const mandate = await SubscriptionRepository.autopayOn();
      if (!mandate.alreadyOn && mandate.sessionId && mandate.subscriptionId) {
        setBusy(false);
        await openAutopayCheckout({
          sessionId: mandate.sessionId,
          subscriptionId: mandate.subscriptionId,
          environment: mandate.environment,
        });
        setBusy(true);
      }
      // The server asks Cashfree; the bank's approval can take a moment.
      let latest: SubscriptionStatus | null = null;
      for (let attempt = 0; attempt < 4; attempt++) {
        if (attempt) await new Promise((r) => setTimeout(r, 2500));
        const r = await SubscriptionRepository.status();
        if (r.data) latest = r.data;
        if (latest?.autopay?.state === 'on') break;
      }
      if (latest) {
        setData(latest);
        const ap = latest.autopay;
        if (ap?.state === 'on') {
          setNotice(
            Strings.autopayTurnedOn
              .replace('{price}', formatRupees(ap.amount))
              .replace('{date}', ap.nextChargeAt ?? latest.until ?? ''),
          );
        } else if (ap?.state === 'pending') {
          setNotice(Strings.autopayPendingText);
        } else {
          setError(Strings.autopayNotApproved);
        }
      }
    } catch (e: any) {
      setError(e?.message || Strings.subscriptionLoadFailed);
    }
    setBusy(false);
  };

  const autopayOff = async () => {
    setAutopayOffOpen(false);
    setBusy(true);
    setError('');
    try {
      const r = await SubscriptionRepository.autopayOff();
      if (r.data) setData(r.data);
      setNotice(Strings.autopayTurnedOff);
    } catch (e: any) {
      setError(e?.message || Strings.subscriptionLoadFailed);
    }
    setBusy(false);
  };

  const onPay = () => {
    if (method === 'wallet') setConfirmOpen(true);
    else if (method === 'online') void payOnline();
  };

  const pay = async () => {
    setConfirmOpen(false);
    setBusy(true);
    setError('');
    try {
      const response = await SubscriptionRepository.payFromWallet();
      if (isSuccess(response) && response.data) {
        setData(response.data);
        setNotice(withAutopayHint(Strings.subscriptionStarted.replace('{date}', response.data.until ?? ''), response.data));
      } else {
        setError(response.message || Strings.subscriptionLoadFailed);
      }
    } catch (e: any) {
      setError(e?.message || Strings.subscriptionLoadFailed);
      void load();
    }
    setBusy(false);
  };

  const price = formatRupees(data?.price ?? 0);
  const days = String(data?.days ?? 30);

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
                      <Text style={styles.heroSub}>{Strings.subscriptionTill.replace('{date}', data.until)}</Text>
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

              {/* Autopay: the price from the bank every period, while subscribed. */}
              {data.autopay && (data.autopay.available || data.autopay.state !== 'off') && (data.active || data.autopay.state !== 'off') ? (
                <View style={[styles.card, data.autopay.state === 'on' && styles.autopayOn]}>
                  <View style={styles.autopayHead}>
                    <MaterialCommunityIcons name="autorenew" size={22} color={AppColors.primary} />
                    <Text style={[styles.sectionTitle, styles.autopayTitle]}>{Strings.autopayTitle}</Text>
                    <Switch
                      value={data.autopay.state !== 'off'}
                      disabled={busy}
                      onValueChange={(on) => (on ? void autopayOn() : setAutopayOffOpen(true))}
                      trackColor={{ true: AppColors.primary }}
                    />
                  </View>
                  <Text style={styles.hint}>
                    {(data.autopay.state === 'on'
                      ? Strings.autopayOnText
                      : data.autopay.state === 'pending'
                        ? Strings.autopayPendingText
                        : Strings.autopayOffText
                    )
                      .replace('{price}', formatRupees(data.autopay.amount))
                      .replace('{days}', String(data.autopay.days))
                      .replace('{date}', data.autopay.nextChargeAt ?? data.until ?? '')}
                  </Text>
                </View>
              ) : null}

              {/* What it gives. */}
              <View style={styles.card}>
                <Text style={styles.sectionTitle}>{Strings.subscriptionBenefitTitle}</Text>
                <Benefit icon="bell-ring-outline" text={Strings.subscriptionBenefit1.replace('{km}', String(data.firstRingKm))} />
                {/* Only what the driver gains: how the rings work for others is not theirs to weigh. */}
                <Benefit icon="trending-up" text={Strings.subscriptionBenefit2} />
              </View>

              {/* Pay. */}
              {data.onSale ? (
                <View style={styles.card}>
                  <Text style={styles.price}>
                    {Strings.subscriptionPrice.replace('{price}', price).replace('{days}', days)}
                  </Text>
                  {data.active ? (
                    <Text style={styles.hint}>{Strings.subscriptionExtendNote.replace('{days}', days)}</Text>
                  ) : null}

                  {/* Two ways to pay; the driver picks one. */}
                  <Text style={styles.chooseTitle}>{Strings.subscriptionChooseHow}</Text>
                  <PayOption
                    icon="wallet-outline"
                    title={Strings.subscriptionOptWallet}
                    sub={(data.canPayFromWallet ? Strings.subscriptionOptWalletSub : Strings.subscriptionOptWalletLow).replace(
                      '{price}',
                      price,
                    )}
                    selected={method === 'wallet'}
                    disabled={!data.canPayFromWallet}
                    onPress={() => setMethod('wallet')}
                  />
                  {data.canPayOnline ? (
                    <PayOption
                      icon="credit-card-outline"
                      title={Strings.subscriptionOptOnline}
                      sub={Strings.subscriptionOptOnlineSub}
                      selected={method === 'online'}
                      onPress={() => setMethod('online')}
                    />
                  ) : null}

                  <Pressable
                    disabled={!method || busy}
                    onPress={onPay}
                    style={[styles.payButton, (!method || busy) && styles.disabled]}
                  >
                    <Text style={styles.payText}>
                      {(data.active ? Strings.subscriptionExtendButton : Strings.subscriptionPayButton).replace(
                        '{price}',
                        price,
                      )}
                    </Text>
                  </Pressable>

                  {error ? <Text style={styles.warning}>{error}</Text> : null}

                  <View style={styles.office}>
                    <MaterialCommunityIcons name="office-building-outline" size={20} color={AppColors.primary} />
                    <Text style={styles.officeText}>{Strings.subscriptionPayOffice.replace('{price}', price)}</Text>
                  </View>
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

      <ActionConfirmDialog
        visible={autopayOffOpen}
        tone="danger"
        icon="autorenew-off"
        title={Strings.autopayTurnOffTitle}
        message={Strings.autopayTurnOffBody.replace('{date}', data?.until ?? '')}
        confirmLabel={Strings.autopayTurnOffYes}
        cancelLabel={Strings.autopayTurnOffNo}
        onConfirm={() => void autopayOff()}
        onCancel={() => setAutopayOffOpen(false)}
      />

      <ActionConfirmDialog
        visible={confirmOpen}
        tone="primary"
        icon="crown"
        title={Strings.subscriptionConfirmTitle.replace('{price}', price)}
        message={Strings.subscriptionConfirmBody.replace('{price}', price).replace('{days}', days)}
        confirmLabel={Strings.subscriptionConfirmYes}
        cancelLabel={Strings.subscriptionConfirmNo}
        onConfirm={() => void pay()}
        onCancel={() => setConfirmOpen(false)}
      />
    </View>
  );
}

function PayOption({
  icon,
  title,
  sub,
  selected,
  disabled = false,
  onPress,
}: {
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  title: string;
  sub: string;
  selected: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      disabled={disabled}
      onPress={onPress}
      style={[styles.option, selected && styles.optionOn, disabled && styles.disabled]}
    >
      <MaterialCommunityIcons name={icon} size={24} color={AppColors.primary} />
      <View style={styles.optionMain}>
        <Text style={styles.optionTitle}>{title}</Text>
        <Text style={styles.optionSub}>{sub}</Text>
      </View>
      <MaterialCommunityIcons
        name={selected ? 'radiobox-marked' : 'radiobox-blank'}
        size={22}
        color={selected ? AppColors.primary : TextShade.c500}
      />
    </Pressable>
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
  sectionTitle: { ...Typography.subtitle2.extraBold, color: AppColors.text },
  benefit: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  benefitText: { ...Typography.body2.semiBold, color: TextShade.c700, flex: 1 },
  price: { ...Typography.h4.extraBold, color: AppColors.text },
  autopayOn: { borderColor: AppColors.success500, backgroundColor: AppColors.success50 },
  autopayHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  autopayTitle: { flex: 1 },
  chooseTitle: { ...Typography.body1.bold, color: AppColors.text, marginTop: 4 },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: Primary.c200,
  },
  optionOn: { borderColor: AppColors.primary, backgroundColor: Primary.c100 },
  optionMain: { flex: 1 },
  optionTitle: { ...Typography.body1.bold, color: AppColors.text },
  optionSub: { ...Typography.body2.regular, color: TextShade.c700 },
  hint: { ...Typography.body2.regular, color: TextShade.c700 },
  payButton: { ...PrimaryButton.shape, marginTop: 4 },
  payText: { ...PrimaryButton.label },
  disabled: { opacity: 0.4 },
  warning: { ...Typography.body2.semiBold, color: AppColors.error500 },
  office: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    padding: 12,
    borderRadius: 10,
    backgroundColor: Primary.c100,
  },
  officeText: { ...Typography.body2.semiBold, color: AppColors.text, flex: 1 },
  historyRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8 },
  historyLine: { borderTopWidth: 1, borderTopColor: Primary.c200 },
  historyMain: { flex: 1, gap: 2 },
  historyTitle: { ...Typography.body1.bold, color: AppColors.text },
  historySub: { ...Typography.body2.regular, color: TextShade.c700 },
  historyDate: { ...Typography.caption.regular, color: TextShade.c600 },
  historyAmount: { ...Typography.body1.extraBold, color: AppColors.text },
}));
