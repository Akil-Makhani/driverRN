/**
 * Subscription > Online payment: the app's own payment screen.
 *
 * Not Cashfree's ready-made screen (TempoRN uses that): our own layout - the
 * amount on top, then the ways to pay as closed rows. UPI opens to the UPI
 * apps installed on THIS phone, each with its own icon (modules/upi-apps). A
 * tap asks the server for the payment link (bst-api driverSubscription
 * .service.ts upiLinks - Cashfree "Order Pay") and opens it in that app with
 * the amount filled in; the driver only enters their UPI PIN there. Meanwhile
 * this screen waits, asking the server (which asks Cashfree) until the money
 * is in, then shows its own success.
 *
 * Card, Net Banking and Wallet open Cashfree's secure screen for just that one
 * way (card numbers must only be typed into Cashfree's own screen), or its web
 * page on a build without the SDK. In sandbox the UPI links are Cashfree's
 * simulator pages, which open on the in-app web screen instead of a UPI app.
 */
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, BackHandler, Image, Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppBar } from '@/components/app-bar';
import { PrimaryButton } from '@/core/constants/buttons';
import { AppColors, Primary, TextShade, tc } from '@/core/constants/colors';
import { Strings } from '@/core/constants/strings';
import { Typography } from '@/core/constants/typography';
import { SubscriptionRepository } from '@/core/services/subscription-repository';
import { themed } from '@/core/theme/themed';
import { formatRupees } from '@/core/utils/number-format';
import { hasNativeCheckout, openNativeCheckout } from '@/features/subscription/native-checkout';
import { canListUpiApps, installedUpiApps, openInUpiApp } from '../../modules/upi-apps';

type AppKey = 'gpay' | 'phonepe' | 'paytm' | 'bhim' | 'default';

/** A UPI app to pay with: one installed on this phone, or (old builds) a fixed one. */
interface PayApp {
  id: string;
  name: () => string;
  /** The app's own icon from this phone (data URI). */
  image?: string;
  /** Installed app: the link is opened in exactly this app. */
  packageName?: string;
  /** Fixed list: which of the server's links to open. */
  linkKey?: AppKey;
  color?: string;
  icon?: keyof typeof MaterialCommunityIcons.glyphMap;
  letters?: string;
}

/** A build without modules/upi-apps cannot see the phone's apps: these instead. */
const FIXED_APPS: PayApp[] = [
  { id: 'gpay', linkKey: 'gpay', name: () => 'Google Pay', color: '#1A73E8', icon: 'google' },
  { id: 'phonepe', linkKey: 'phonepe', name: () => 'PhonePe', color: '#5F259F', letters: 'Pe' },
  { id: 'paytm', linkKey: 'paytm', name: () => 'Paytm', color: '#00BAF2', letters: 'P' },
  { id: 'bhim', linkKey: 'bhim', name: () => 'BHIM', color: '#F47920', letters: 'B' },
  { id: 'default', linkKey: 'default', name: () => Strings.payAnyUpi, color: AppColors.primary, icon: 'apps' },
];

type Method = 'CARD' | 'NB' | 'WALLET';
const METHODS: { mode: Method; title: () => string; hint: () => string; icon: keyof typeof MaterialCommunityIcons.glyphMap }[] = [
  { mode: 'CARD', title: () => Strings.payCard, hint: () => Strings.payCardHint, icon: 'credit-card-outline' },
  { mode: 'NB', title: () => Strings.payNetBanking, hint: () => Strings.payNetBankingHint, icon: 'bank-outline' },
  { mode: 'WALLET', title: () => Strings.payWallet, hint: () => Strings.payWalletHint, icon: 'wallet-outline' },
];

type Phase = { kind: 'choose' } | { kind: 'waiting'; app: PayApp; link: string } | { kind: 'paid'; until?: string };

export default function SubscriptionCheckoutScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{
    paymentId: string;
    amount?: string;
    days?: string;
    sessionId?: string;
    orderId?: string;
    env?: string;
    checkoutUrl?: string;
  }>();
  const paymentId = String(params.paymentId ?? '');
  const price = formatRupees(Number(params.amount) || 0);
  const days = String(params.days ?? '30');

  const [phase, setPhase] = useState<Phase>({ kind: 'choose' });
  const [opening, setOpening] = useState<string | null>(null);
  /** UPI's list is shut until the driver opens it. */
  const [upiOpen, setUpiOpen] = useState(false);
  /** The UPI apps on this phone, looked up once. */
  const [apps] = useState<PayApp[] | null>(() =>
    canListUpiApps()
      ? installedUpiApps().map((a) => ({
          id: a.packageName,
          name: () => a.name,
          image: a.icon || undefined,
          packageName: a.packageName,
        }))
      : null,
  );
  const upiApps = apps ?? FIXED_APPS;
  const [error, setError] = useState('');
  const alive = useRef(true);
  useEffect(() => () => {
    alive.current = false;
  }, []);

  /** Once the server says paid: our own success screen. */
  const markPaid = useCallback(async () => {
    const r = await SubscriptionRepository.verifyOnline(paymentId).catch(() => null);
    if (!alive.current) return;
    setPhase({ kind: 'paid', until: r?.data?.until });
  }, [paymentId]);

  // While waiting: ask the server (which asks Cashfree) until the money is in.
  useEffect(() => {
    if (phase.kind !== 'waiting') return;
    let stop = false;
    void (async () => {
      let failures = 0;
      while (!stop && alive.current && failures < 5) {
        try {
          const status = await SubscriptionRepository.awaitOnline(paymentId, 0);
          failures = 0;
          if (status === 'paid' && !stop) {
            await markPaid();
            return;
          }
        } catch {
          failures++;
          await new Promise((r) => setTimeout(r, 2000));
        }
      }
    })();
    // Back from the UPI app: check at once rather than on the next round.
    const sub = AppState.addEventListener('change', (next) => {
      if (next !== 'active') return;
      void SubscriptionRepository.verifyOnline(paymentId)
        .then((r) => {
          if (!stop && r.data?.payment === 'paid') {
            stop = true;
            setPhase({ kind: 'paid', until: r.data.until });
          }
        })
        .catch(() => undefined);
    });
    return () => {
      stop = true;
      sub.remove();
    };
  }, [phase.kind, paymentId, markPaid]);

  // Android back: from waiting, back to the choice; from success, done.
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

  const openLink = async (app: PayApp, link: string) => {
    if (link.startsWith('http')) {
      // Sandbox: Cashfree's simulator page, on the in-app web screen.
      router.push({ pathname: '/subscription-pay', params: { url: link, id: paymentId } });
      setPhase({ kind: 'waiting', app, link });
      return;
    }
    if (app.packageName) {
      // The phone's own app: the link opens in exactly that one.
      if (openInUpiApp(link, app.packageName)) setPhase({ kind: 'waiting', app, link });
      else setError(Strings.payAppMissing.replace('{app}', app.name()));
      return;
    }
    try {
      await Linking.openURL(link);
      setPhase({ kind: 'waiting', app, link });
    } catch {
      setError(Strings.payAppMissing.replace('{app}', app.name()));
    }
  };

  const payWith = async (app: PayApp) => {
    setError('');
    setOpening(app.id);
    try {
      const links = await SubscriptionRepository.upiLinks(paymentId);
      const link = (app.linkKey && links[app.linkKey]) || links.default;
      if (!link) throw new Error(Strings.payUpiFailed);
      await openLink(app, link);
    } catch (e: any) {
      setError(e?.message || Strings.payUpiFailed);
    }
    setOpening(null);
  };

  /** Card, net banking or wallet: Cashfree's secure screen for just that one (or its web page). */
  const payMethod = async (mode: Method) => {
    setError('');
    if (!hasNativeCheckout() || !params.sessionId || !params.orderId) {
      router.push({ pathname: '/subscription-pay', params: { url: String(params.checkoutUrl ?? ''), id: paymentId } });
      return;
    }
    setOpening(mode);
    const screen = openNativeCheckout({
      cashfreeOrderId: String(params.orderId),
      paymentSessionId: String(params.sessionId),
      environment: params.env === 'PRODUCTION' ? 'PRODUCTION' : 'SANDBOX',
      modes: [mode],
    });
    setOpening(null);
    let open = true;
    void (async () => {
      while (open) {
        const status = await SubscriptionRepository.awaitOnline(paymentId, 3000).catch(() => 'waiting' as const);
        if (open && status === 'paid') {
          screen.closeWithPayment();
          return;
        }
      }
    })();
    const outcome = await screen.result;
    open = false;
    for (let attempt = 0; attempt < (outcome.kind === 'verify' ? 4 : 1); attempt++) {
      if (attempt) await new Promise((r) => setTimeout(r, 2500));
      const r = await SubscriptionRepository.verifyOnline(paymentId).catch(() => null);
      if (r?.data?.payment === 'paid') {
        setPhase({ kind: 'paid', until: r.data.until });
        return;
      }
    }
  };

  // ── Success ──
  if (phase.kind === 'paid') {
    return (
      <View style={[styles.screen, styles.center, { paddingBottom: insets.bottom + 24 }]}>
        <View style={styles.successRing}>
          <View style={styles.successDot}>
            <MaterialCommunityIcons name="check" size={54} color={AppColors.white} />
          </View>
        </View>
        <Text style={styles.successTitle}>{Strings.paySuccessTitle}</Text>
        <Text style={styles.successAmount}>{`₹${price}`}</Text>
        <Text style={styles.successBody}>{Strings.paySuccessBody.replace('{date}', phase.until ?? '')}</Text>
        <Pressable onPress={() => router.back()} style={[styles.button, styles.successButton]}>
          <Text style={styles.buttonText}>{Strings.payDone}</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <AppBar
        title={Strings.payTitle}
        leading="back"
        onLeadingPress={() => (phase.kind === 'waiting' ? setPhase({ kind: 'choose' }) : router.back())}
      />
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}>
        {/* What is being paid for. */}
        <View style={styles.summary}>
          <View style={styles.summaryTop}>
            <View style={styles.summaryIcon}>
              <MaterialCommunityIcons name="crown" size={22} color="#FDB022" />
            </View>
            <View style={styles.summaryText}>
              <Text style={styles.summaryFor}>{Strings.payFor}</Text>
              <Text style={styles.summaryDays}>{Strings.payDays.replace('{days}', days)}</Text>
            </View>
          </View>
          <Text style={styles.summaryAmount}>{`₹${price}`}</Text>
          <View style={styles.secureRow}>
            <MaterialCommunityIcons name="shield-lock-outline" size={16} color={Primary.c200} />
            <Text style={styles.secureText}>{Strings.paySecure}</Text>
          </View>
        </View>

        {phase.kind === 'waiting' ? (
          // ── Waiting for the UPI app ──
          <View style={styles.waitCard}>
            <AppIcon app={phase.app} size={64} />
            <ActivityIndicator color={AppColors.primary} style={styles.waitSpinner} />
            <Text style={styles.waitTitle}>{Strings.payWaitingTitle.replace('{app}', phase.app.name())}</Text>
            <Text style={styles.waitBody}>{Strings.payWaitingBody}</Text>
            <Pressable onPress={() => void openLink(phase.app, phase.link)} style={styles.button}>
              <Text style={styles.buttonText}>
                {Strings.payOpenAgain.replace('{app}', phase.app.name().toUpperCase())}
              </Text>
            </Pressable>
            <Pressable onPress={() => setPhase({ kind: 'choose' })} style={styles.linkButton}>
              <Text style={styles.linkText}>{Strings.payChooseOther}</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{Strings.payMethodsTitle}</Text>
            <View style={styles.list}>
              {/* ── UPI: shut until opened, then the phone's own UPI apps ── */}
              <Pressable
                onPress={() => setUpiOpen((v) => !v)}
                style={({ pressed }) => [styles.methodRow, pressed && styles.pressed]}
              >
                <View style={[styles.appBadge, styles.methodBadge]}>
                  <Text style={styles.upiMark}>UPI</Text>
                </View>
                <View style={styles.methodText}>
                  <Text style={styles.appName}>{Strings.payUpi}</Text>
                  <Text style={styles.methodHint}>{Strings.payUpiHint}</Text>
                </View>
                <MaterialCommunityIcons name={upiOpen ? 'chevron-up' : 'chevron-down'} size={24} color={TextShade.c600} />
              </Pressable>
              {upiOpen ? (
                <View style={styles.upiApps}>
                  <Text style={styles.upiSub}>{Strings.payUpiSub.replace('{price}', price)}</Text>
                  {upiApps.length === 0 ? <Text style={styles.upiSub}>{Strings.payNoUpiApps}</Text> : null}
                  {upiApps.map((app) => (
                    <Pressable
                      key={app.id}
                      disabled={opening != null}
                      onPress={() => void payWith(app)}
                      style={({ pressed }) => [styles.appRow, pressed && styles.pressed]}
                    >
                      <AppIcon app={app} size={40} />
                      <Text style={styles.appName}>{app.name()}</Text>
                      {opening === app.id ? (
                        <ActivityIndicator color={AppColors.primary} />
                      ) : (
                        <MaterialCommunityIcons name="chevron-right" size={22} color={TextShade.c500} />
                      )}
                    </Pressable>
                  ))}
                </View>
              ) : null}

              {/* ── Card, Net Banking, Wallet ── */}
              {METHODS.map((m) => (
                <Pressable
                  key={m.mode}
                  disabled={opening != null}
                  onPress={() => void payMethod(m.mode)}
                  style={({ pressed }) => [styles.methodRow, styles.rowLine, pressed && styles.pressed]}
                >
                  <View style={[styles.appBadge, styles.methodBadge]}>
                    <MaterialCommunityIcons name={m.icon} size={22} color={AppColors.primary} />
                  </View>
                  <View style={styles.methodText}>
                    <Text style={styles.appName}>{m.title()}</Text>
                    <Text style={styles.methodHint}>{m.hint()}</Text>
                  </View>
                  {opening === m.mode ? (
                    <ActivityIndicator color={AppColors.primary} />
                  ) : (
                    <MaterialCommunityIcons name="chevron-right" size={22} color={TextShade.c500} />
                  )}
                </Pressable>
              ))}
            </View>
            {error ? <Text style={styles.error}>{error}</Text> : null}
          </View>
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
        <Text style={[styles.badgeLetters, { fontSize: size * 0.4 }]}>{app.letters ?? app.name().slice(0, 1)}</Text>
      )}
    </View>
  );
}

const styles = themed(() => ({
  screen: { flex: 1, backgroundColor: tc('#F4F7F9') },
  center: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28 },
  content: { padding: 16, gap: 16 },
  summary: { borderRadius: 20, padding: 20, backgroundColor: AppColors.primary },
  summaryTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  summaryIcon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  summaryText: { flex: 1 },
  summaryFor: { ...Typography.body1.bold, color: AppColors.white },
  summaryDays: { ...Typography.body2.regular, color: Primary.c200, marginTop: 2 },
  summaryAmount: { ...Typography.h1.extraBold, color: AppColors.white, marginTop: 16 },
  secureRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 },
  secureText: { ...Typography.caption.semiBold, color: Primary.c200 },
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
  methodRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 16 },
  rowLine: { borderTopWidth: 1, borderTopColor: Primary.c100 },
  methodBadge: { backgroundColor: Primary.c100 },
  methodText: { flex: 1 },
  methodHint: { ...Typography.body2.regular, color: TextShade.c600, marginTop: 1 },
  upiMark: { color: AppColors.primary, fontWeight: '900', fontSize: 13, fontStyle: 'italic' },
  upiApps: { backgroundColor: tc('#F8FAFB'), paddingBottom: 6, borderTopWidth: 1, borderTopColor: Primary.c100 },
  upiSub: { ...Typography.body2.regular, color: TextShade.c700, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 4 },
  appRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 10 },
  badgeBox: { alignItems: 'center', justifyContent: 'center' },
  pressed: { backgroundColor: Primary.c100 },
  appBadge: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  badgeLetters: { color: AppColors.white, fontWeight: '800' },
  appName: { ...Typography.body1.bold, color: AppColors.text, flex: 1 },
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
  waitSpinner: { marginTop: 4 },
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
  successTitle: { ...Typography.h3.extraBold, color: AppColors.text, marginTop: 22 },
  successAmount: { ...Typography.h2.extraBold, color: AppColors.success500, marginTop: 6 },
  successBody: { ...Typography.body1.regular, color: TextShade.c700, textAlign: 'center', marginTop: 10 },
  successButton: { marginTop: 28 },
}));
