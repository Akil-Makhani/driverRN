/**
 * Subscription > Turn on AutoPay: the app's own screen for approving the UPI
 * AutoPay mandate, instead of Cashfree's subscription page.
 *
 * On top, plainly: what is taken now (the first period, or nothing when a paid
 * period still runs) and what is taken every period after. Then the UPI apps
 * on THIS phone with their own icons (modules/upi-apps): a tap asks the server
 * for the mandate link (bst-api driverAutopay.service.ts mandateLinks) and
 * opens it in that app, where the driver approves once with their UPI PIN.
 * Or their UPI ID gets the request. Meanwhile the screen waits on the server
 * (awaitMandate) and shows its own success, with what happens next and what
 * "Cancel subscription" does.
 *
 * AutoPay only works with UPI (RBI): card, net banking and wallet can pay one
 * period only, on the one-time payment screen (subscription-checkout.tsx).
 */
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, Image, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ActionConfirmDialog } from '@/components/action-confirm-dialog';
import { AppBar } from '@/components/app-bar';
import { TruckLoader } from '@/components/truck-loader';
import { PrimaryButton } from '@/core/constants/buttons';
import { AppColors, Primary, TextShade, tc } from '@/core/constants/colors';
import { Strings } from '@/core/constants/strings';
import { Typography } from '@/core/constants/typography';
import { useLanguageStore } from '@/core/i18n/language';
import { SubscriptionRepository } from '@/core/services/subscription-repository';
import { themed } from '@/core/theme/themed';
import { formatRupees } from '@/core/utils/number-format';
import { canListUpiApps, installedUpiApps, openInUpiApp } from '../../modules/upi-apps';

/** Which of the server's links belongs to an installed app. */
const LINK_KEY: Record<string, string> = {
  'com.google.android.apps.nbu.paisa.user': 'gpay',
  'com.phonepe.app': 'phonepe',
  'net.one97.paytm': 'paytm',
  'in.org.npci.upiapp': 'bhim',
  'in.amazon.mShop.android.shopping': 'amazonpay',
};

interface PayApp {
  id: string;
  name: string;
  image?: string;
  packageName?: string;
  linkKey: string;
  color?: string;
  icon?: keyof typeof MaterialCommunityIcons.glyphMap;
  letters?: string;
}

/** A build without modules/upi-apps cannot see the phone's apps: these instead. */
const FIXED_APPS = (): PayApp[] => [
  { id: 'gpay', linkKey: 'gpay', name: 'Google Pay', color: '#1A73E8', icon: 'google' },
  { id: 'phonepe', linkKey: 'phonepe', name: 'PhonePe', color: '#5F259F', letters: 'Pe' },
  { id: 'paytm', linkKey: 'paytm', name: 'Paytm', color: '#00BAF2', letters: 'P' },
  { id: 'bhim', linkKey: 'bhim', name: 'BHIM', color: '#F47920', letters: 'B' },
  { id: 'default', linkKey: 'default', name: Strings.payAnyUpi, color: AppColors.primary, icon: 'apps' },
];

/** "15 Jan 2027" in the app's language. */
const dayLabel = (iso?: string): string => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const lang = useLanguageStore.getState().language;
  try {
    return d.toLocaleDateString(lang === 'hi' ? 'hi-IN' : lang === 'gu' ? 'gu-IN' : 'en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
  }
};

type Phase =
  | { kind: 'choose' }
  | { kind: 'waiting'; app?: PayApp; link?: string }
  | { kind: 'on'; untilIso?: string; nextIso?: string };

export default function SubscriptionAutopayScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{
    subscriptionId: string;
    chargesNow?: string;
    amount?: string;
    days?: string;
    untilIso?: string;
  }>();
  const subscriptionId = String(params.subscriptionId ?? '');
  const chargesNow = params.chargesNow === '1';
  const price = formatRupees(Number(params.amount) || 0);
  const days = String(params.days ?? '30');

  const [phase, setPhase] = useState<Phase>({ kind: 'choose' });
  const [opening, setOpening] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [upiId, setUpiId] = useState('');
  const [sent, setSent] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  /** Sandbox: the simulator page is open on top; close it once approved. */
  const webOpen = useRef(false);
  const alive = useRef(true);
  useEffect(
    () => () => {
      alive.current = false;
    },
    [],
  );

  const [apps] = useState<PayApp[]>(() =>
    canListUpiApps()
      ? installedUpiApps().map((a) => ({
          id: a.packageName,
          name: a.name,
          image: a.icon || undefined,
          packageName: a.packageName,
          linkKey: LINK_KEY[a.packageName] ?? 'default',
        }))
      : FIXED_APPS(),
  );

  /** Approved: our own success, with the dates the driver needs. */
  const showOn = useCallback(async () => {
    const r = await SubscriptionRepository.status().catch(() => null);
    if (!alive.current) return;
    if (webOpen.current) {
      webOpen.current = false;
      router.back();
    }
    setPhase({ kind: 'on', untilIso: r?.data?.untilIso, nextIso: r?.data?.autopay?.nextChargeAtIso ?? r?.data?.untilIso });
  }, [router]);

  // While waiting: ask the server (which asks Cashfree) until it is approved.
  useEffect(() => {
    if (phase.kind !== 'waiting') return;
    let stop = false;
    void (async () => {
      let failures = 0;
      while (!stop && alive.current && failures < 5) {
        try {
          const st = await SubscriptionRepository.mandateAwait(subscriptionId);
          failures = 0;
          if (!stop && st === 'on') {
            await showOn();
            return;
          }
        } catch {
          failures++;
          await new Promise((r) => setTimeout(r, 2000));
        }
      }
    })();
    return () => {
      stop = true;
    };
  }, [phase.kind, subscriptionId, showOn]);

  // Android back: from waiting, back to the choice.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (phase.kind === 'waiting') {
        setPhase({ kind: 'choose' });
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [phase.kind]);

  const openLink = (app: PayApp, link: string) => {
    if (link.startsWith('http')) {
      // Sandbox: Cashfree's simulator page, on the in-app web screen.
      webOpen.current = true;
      router.push({ pathname: '/subscription-pay', params: { url: link } });
      setPhase({ kind: 'waiting', app, link });
      return;
    }
    if (openInUpiApp(link, app.packageName ?? '')) setPhase({ kind: 'waiting', app, link });
    else setError(Strings.payAppMissing.replace('{app}', app.name));
  };

  const approveWith = async (app: PayApp) => {
    setError('');
    setOpening(app.id);
    try {
      const links = await SubscriptionRepository.mandateLinks(subscriptionId);
      openLink(app, links[app.linkKey] || links.default);
    } catch (e: any) {
      setError(e?.message || Strings.payUpiFailed);
    }
    setOpening(null);
  };

  const sendRequest = async () => {
    setError('');
    setOpening('upi-id');
    try {
      await SubscriptionRepository.mandateCollect(subscriptionId, upiId.trim());
      setSent(true);
      setPhase({ kind: 'waiting' });
    } catch (e: any) {
      setError(e?.message || Strings.payUpiFailed);
    }
    setOpening(null);
  };

  /** Card, net banking, wallet: one period only, on the one-time payment screen. */
  const payWithoutAutopay = async () => {
    setError('');
    setOpening('once');
    try {
      const checkout = await SubscriptionRepository.payOnline();
      router.replace({
        pathname: '/subscription-checkout',
        params: {
          paymentId: checkout.paymentId,
          amount: String(checkout.amount),
          days,
          sessionId: checkout.paymentSessionId ?? '',
          orderId: checkout.cashfreeOrderId ?? '',
          env: checkout.environment,
          checkoutUrl: checkout.checkoutUrl,
        },
      });
    } catch (e: any) {
      setError(e?.message || Strings.subscriptionOnlineFailed);
    }
    setOpening(null);
  };

  /** Cancel from the done screen: no more bank debits; back to Subscription, which shows it. */
  const cancelNow = async () => {
    setCancelOpen(false);
    setCancelling(true);
    try {
      await SubscriptionRepository.cancel();
      router.back();
    } catch (e: any) {
      setError(e?.message || Strings.subscriptionLoadFailed);
    }
    setCancelling(false);
  };

  // ── Done: what the driver has, and the choice for next month ──
  if (phase.kind === 'on') {
    const until = dayLabel(phase.untilIso);
    const next = dayLabel(phase.nextIso);
    // The period the next bank debit pays for: from that day, one period on.
    const nextEndIso = phase.nextIso
      ? new Date(new Date(phase.nextIso).getTime() + (Number(days) || 30) * 24 * 60 * 60 * 1000).toISOString()
      : undefined;
    return (
      <View style={styles.screen}>
        <AppBar title={Strings.subscriptionTitle} leading="back" onLeadingPress={() => router.back()} />
        <ScrollView contentContainerStyle={[styles.doneContent, { paddingBottom: insets.bottom + 24 }]}>
          <View style={styles.successRing}>
            <View style={styles.successDot}>
              <MaterialCommunityIcons name="check" size={54} color={AppColors.white} />
            </View>
          </View>
          <Text style={styles.successTitle}>{Strings.doneTitle}</Text>

          {/* What they have now, and what the next debit buys. */}
          <View style={styles.doneCard}>
            <View style={styles.doneRow}>
              <MaterialCommunityIcons name="crown" size={20} color="#B54708" />
              <Text style={styles.doneBig}>{Strings.donePaidTill.replace('{date}', until)}</Text>
            </View>
            {next ? (
              <View style={styles.doneRow}>
                <MaterialCommunityIcons name="autorenew" size={20} color={AppColors.success500} />
                <Text style={styles.doneText}>
                  {Strings.doneNext
                    .replace('{date}', next)
                    .replace('{price}', price)
                    .replace('{end}', dayLabel(nextEndIso))}
                </Text>
              </View>
            ) : null}
          </View>

          <Text style={styles.doneAsk}>{Strings.doneAsk.replace('{button}', Strings.subCancelButton)}</Text>

          <Pressable onPress={() => router.back()} style={[styles.button, styles.doneOk]}>
            <Text style={styles.buttonText}>{Strings.doneOk}</Text>
          </Pressable>
          <Pressable disabled={cancelling} onPress={() => setCancelOpen(true)} style={styles.doneCancel}>
            <Text style={styles.doneCancelText}>{Strings.subCancelButton}</Text>
          </Pressable>
          {error ? <Text style={styles.error}>{error}</Text> : null}
        </ScrollView>

        {cancelling ? <TruckLoader fill veil /> : null}
        <ActionConfirmDialog
          visible={cancelOpen}
          tone="danger"
          icon="close-circle-outline"
          title={Strings.subCancelTitle}
          message={Strings.subCancelBody.replace('{date}', until)}
          confirmLabel={Strings.subCancelYes}
          cancelLabel={Strings.subCancelNo}
          onConfirm={() => void cancelNow()}
          onCancel={() => setCancelOpen(false)}
        />
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <AppBar
        title={Strings.apTitle}
        leading="back"
        onLeadingPress={() => (phase.kind === 'waiting' ? setPhase({ kind: 'choose' }) : router.back())}
      />
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]} keyboardShouldPersistTaps="handled">
        {/* What is taken now, and every period after. */}
        <View style={styles.summary}>
          <View style={styles.summaryTop}>
            <View style={styles.summaryIcon}>
              <MaterialCommunityIcons name="autorenew" size={22} color="#FDB022" />
            </View>
            <Text style={styles.summaryFor}>{Strings.payFor}</Text>
          </View>
          <Text style={styles.summaryNow}>{chargesNow ? Strings.apNowPay.replace('{price}', price) : Strings.apNowNothing}</Text>
          <Text style={styles.summaryEvery}>{Strings.apEvery.replace('{price}', price).replace('{days}', days)}</Text>
          {!chargesNow && params.untilIso ? (
            <Text style={styles.summaryEvery}>{Strings.apFirstOn.replace('{date}', dayLabel(String(params.untilIso)))}</Text>
          ) : null}
        </View>

        {phase.kind === 'waiting' ? (
          // ── Waiting for the approval ──
          <View style={styles.waitCard}>
            {phase.app ? <AppIcon app={phase.app} size={64} /> : <MaterialCommunityIcons name="cellphone-check" size={56} color={AppColors.primary} />}
            <ActivityIndicator color={AppColors.primary} />
            <Text style={styles.waitTitle}>
              {phase.app ? Strings.apWaitingTitle.replace('{app}', phase.app.name) : Strings.apRequestSent}
            </Text>
            <Text style={styles.waitBody}>{Strings.apWaitingBody}</Text>
            {phase.app && phase.link ? (
              <Pressable onPress={() => openLink(phase.app!, phase.link!)} style={styles.button}>
                <Text style={styles.buttonText}>{Strings.payOpenAgain.replace('{app}', phase.app.name.toUpperCase())}</Text>
              </Pressable>
            ) : null}
            <Pressable onPress={() => setPhase({ kind: 'choose' })} style={styles.linkButton}>
              <Text style={styles.linkText}>{Strings.payChooseOther}</Text>
            </Pressable>
          </View>
        ) : (
          <>
            {/* ── UPI apps on this phone ── */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>{Strings.apChooseApp}</Text>
              <Text style={styles.sectionSub}>{Strings.apChooseSub}</Text>
              <View style={styles.list}>
                {apps.length === 0 ? <Text style={styles.listNote}>{Strings.apNoApps}</Text> : null}
                {apps.map((app, i) => (
                  <Pressable
                    key={app.id}
                    disabled={opening != null}
                    onPress={() => void approveWith(app)}
                    style={({ pressed }) => [styles.appRow, i > 0 && styles.rowLine, pressed && styles.pressed]}
                  >
                    <AppIcon app={app} size={40} />
                    <Text style={styles.appName}>{app.name}</Text>
                    {opening === app.id ? (
                      <ActivityIndicator color={AppColors.primary} />
                    ) : (
                      <MaterialCommunityIcons name="chevron-right" size={22} color={TextShade.c500} />
                    )}
                  </Pressable>
                ))}
              </View>
            </View>

            {/* ── UPI ID ── */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>{Strings.apUpiId}</Text>
              <View style={styles.upiRow}>
                <TextInput
                  style={styles.upiInput}
                  value={upiId}
                  onChangeText={setUpiId}
                  placeholder={Strings.apUpiIdHint}
                  placeholderTextColor={TextShade.c500}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="email-address"
                />
                <Pressable
                  disabled={opening != null || !upiId.includes('@')}
                  onPress={() => void sendRequest()}
                  style={[styles.sendButton, (opening != null || !upiId.includes('@')) && styles.disabled]}
                >
                  {opening === 'upi-id' ? (
                    <ActivityIndicator color={AppColors.white} />
                  ) : (
                    <Text style={styles.sendText}>{Strings.apSendRequest}</Text>
                  )}
                </Pressable>
              </View>
              {sent ? <Text style={styles.sectionSub}>{Strings.apRequestSent}</Text> : null}
            </View>

            {error ? <Text style={styles.error}>{error}</Text> : null}

            {/* ── Without AutoPay: card, net banking, wallet (this period only) ── */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>{Strings.apNoAutopayTitle}</Text>
              <Pressable
                disabled={opening != null}
                onPress={() => void payWithoutAutopay()}
                style={({ pressed }) => [styles.list, styles.appRow, pressed && styles.pressed]}
              >
                <View style={[styles.badge, styles.onceBadge]}>
                  <MaterialCommunityIcons name="credit-card-outline" size={20} color={AppColors.primary} />
                </View>
                <View style={styles.onceText}>
                  <Text style={styles.appName}>{Strings.apNoAutopayRow}</Text>
                  <Text style={styles.onceSub}>{Strings.apNoAutopaySub}</Text>
                </View>
                {opening === 'once' ? (
                  <ActivityIndicator color={AppColors.primary} />
                ) : (
                  <MaterialCommunityIcons name="chevron-right" size={22} color={TextShade.c500} />
                )}
              </Pressable>
            </View>
          </>
        )}

        <View style={styles.footer}>
          <MaterialCommunityIcons name="shield-check" size={16} color={AppColors.success500} />
          <Text style={styles.footerText}>{Strings.payFooter}</Text>
        </View>
      </ScrollView>
    </View>
  );
}

/** The app's own icon from the phone, else a badge in its colour. */
function AppIcon({ app, size }: { app: PayApp; size: number }) {
  if (app.image) {
    return <Image source={{ uri: app.image }} style={{ width: size, height: size, borderRadius: size * 0.25 }} />;
  }
  const box = { width: size, height: size, borderRadius: size * 0.28, backgroundColor: app.color ?? AppColors.primary };
  return (
    <View style={[styles.badgeBox, box]}>
      {app.icon ? (
        <MaterialCommunityIcons name={app.icon} size={size * 0.5} color={AppColors.white} />
      ) : (
        <Text style={[styles.badgeLetters, { fontSize: size * 0.4 }]}>{app.letters ?? app.name.slice(0, 1)}</Text>
      )}
    </View>
  );
}

const styles = themed(() => ({
  screen: { flex: 1, backgroundColor: tc('#F4F7F9') },
  center: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28 },
  content: { padding: 16, gap: 16 },
  summary: { borderRadius: 20, padding: 20, backgroundColor: AppColors.primary, gap: 4 },
  summaryTop: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 10 },
  summaryIcon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  summaryFor: { ...Typography.body1.bold, color: AppColors.white, flex: 1 },
  summaryNow: { ...Typography.h2.extraBold, color: AppColors.white },
  summaryEvery: { ...Typography.body1.semiBold, color: Primary.c200 },
  section: { gap: 8 },
  sectionTitle: { ...Typography.subtitle2.extraBold, color: AppColors.text },
  sectionSub: { ...Typography.body2.regular, color: TextShade.c700 },
  list: {
    borderRadius: 16,
    backgroundColor: AppColors.white,
    borderWidth: 1,
    borderColor: Primary.c200,
    overflow: 'hidden',
  },
  listNote: { ...Typography.body2.regular, color: TextShade.c700, padding: 16 },
  appRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 12 },
  rowLine: { borderTopWidth: 1, borderTopColor: Primary.c100 },
  pressed: { backgroundColor: Primary.c100 },
  appName: { ...Typography.body1.bold, color: AppColors.text, flex: 1 },
  badge: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  onceBadge: { backgroundColor: Primary.c100 },
  onceText: { flex: 1 },
  onceSub: { ...Typography.body2.regular, color: TextShade.c600, marginTop: 1 },
  badgeBox: { alignItems: 'center', justifyContent: 'center' },
  badgeLetters: { color: AppColors.white, fontWeight: '800' },
  upiRow: { flexDirection: 'row', gap: 10 },
  upiInput: {
    flex: 1,
    height: 50,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Primary.c300,
    backgroundColor: AppColors.white,
    ...Typography.body1.medium,
    color: AppColors.text,
  },
  sendButton: {
    height: 50,
    paddingHorizontal: 16,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: AppColors.primary,
  },
  sendText: { ...Typography.body2.extraBold, color: AppColors.white },
  disabled: { opacity: 0.4 },
  error: { ...Typography.body2.semiBold, color: AppColors.error500, textAlign: 'center' },
  waitCard: {
    borderRadius: 20,
    padding: 22,
    alignItems: 'center',
    backgroundColor: AppColors.white,
    borderWidth: 1,
    borderColor: Primary.c200,
    gap: 10,
  },
  waitTitle: { ...Typography.subtitle1.extraBold, color: AppColors.text, textAlign: 'center' },
  waitBody: { ...Typography.body2.regular, color: TextShade.c700, textAlign: 'center' },
  button: { ...PrimaryButton.shape, alignSelf: 'stretch', marginTop: 8 },
  buttonText: { ...PrimaryButton.label },
  linkButton: { paddingVertical: 10 },
  linkText: { ...Typography.body1.bold, color: AppColors.primary },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 4 },
  footerText: { ...Typography.caption.semiBold, color: TextShade.c600 },
  successRing: {
    width: 128,
    height: 128,
    borderRadius: 64,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: AppColors.success50,
  },
  successDot: {
    width: 92,
    height: 92,
    borderRadius: 46,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: AppColors.success500,
  },
  successTitle: { ...Typography.h3.extraBold, color: AppColors.text, marginTop: 22, textAlign: 'center' },
  doneContent: { padding: 24, alignItems: 'center' },
  doneCard: {
    alignSelf: 'stretch',
    marginTop: 18,
    padding: 16,
    gap: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: tc('#FEC84B'),
    backgroundColor: tc('#FFFAEB'),
  },
  doneRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  doneBig: { ...Typography.subtitle1.extraBold, color: AppColors.text, flex: 1 },
  doneText: { ...Typography.body1.semiBold, color: TextShade.c700, flex: 1 },
  doneAsk: { ...Typography.body1.semiBold, color: AppColors.text, textAlign: 'center', marginTop: 18 },
  doneOk: { marginTop: 18 },
  doneCancel: {
    alignSelf: 'stretch',
    height: 48,
    marginTop: 12,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: AppColors.error500,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: AppColors.white,
  },
  doneCancelText: { ...Typography.body1.bold, color: AppColors.error500 },
}));
