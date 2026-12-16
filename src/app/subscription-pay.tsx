/**
 * Subscription > Online payment, inside the app.
 *
 * Loads our checkout page (bst-api driverSubscription.service.ts
 * checkoutPage), which opens Cashfree's own payment screen: UPI apps, UPI ID,
 * QR, card, net banking. Links a WebView cannot open itself - a UPI app
 * (upi://, intent://, phonepe://...) - go to the phone. While the screen is
 * open the server is asked every few seconds whether Cashfree has the money;
 * once it has, the subscription is on and the screen closes. Back closes it
 * too: the Subscription screen checks the payment again when it shows.
 */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Linking, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';

import { AppBar } from '@/components/app-bar';
import { AppColors } from '@/core/constants/colors';
import { Strings } from '@/core/constants/strings';
import { SubscriptionRepository } from '@/core/services/subscription-repository';
import { themed } from '@/core/theme/themed';

/** How often the server is asked whether the payment went through. */
const POLL_MS = 4000;
/** Where our pages send the driver back to the app. */
const APP_SCHEME = 'tilesdropsaathi://';

/**
 * Android's intent://...#Intent;scheme=upi;package=...;end as the plain
 * scheme://... link a UPI app opens from.
 */
const fromIntent = (url: string): string | null => {
  const m = /^intent:\/\/([^#]*)#Intent;(.*)end/.exec(url);
  if (!m) return null;
  const scheme = /(?:^|;)scheme=([^;]+)/.exec(m[2])?.[1];
  return scheme ? `${scheme}://${m[1]}` : null;
};

export default function SubscriptionPayScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { url, id } = useLocalSearchParams<{ url?: string; id?: string }>();
  const [loading, setLoading] = useState(true);
  const closed = useRef(false);

  const close = () => {
    if (closed.current) return;
    closed.current = true;
    router.back();
  };

  // Paid (in the page, or in a UPI app): the server knows within seconds.
  useEffect(() => {
    if (!id) return;
    const timer = setInterval(() => {
      void SubscriptionRepository.verifyOnline(String(id))
        .then((r) => {
          if (r.data?.payment === 'paid') close();
        })
        .catch(() => undefined);
    }, POLL_MS);
    return () => clearInterval(timer);
    // close only reads refs and the router.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const openOutside = (link: string) => {
    const target = link.startsWith('intent://') ? fromIntent(link) : link;
    if (!target) return;
    Linking.openURL(target).catch(() => Alert.alert(Strings.subscriptionOptOnline, Strings.subscriptionNoUpiApp));
  };

  return (
    <View style={[styles.screen, { paddingBottom: insets.bottom }]}>
      <AppBar title={Strings.subscriptionOptOnline} leading="back" onLeadingPress={close} />
      {url ? (
        <WebView
          source={{ uri: String(url) }}
          style={styles.web}
          originWhitelist={['*']}
          javaScriptEnabled
          domStorageEnabled
          // Cashfree's popups load here, not in a second window nobody sees.
          setSupportMultipleWindows={false}
          onLoadEnd={() => setLoading(false)}
          onShouldStartLoadWithRequest={(request) => {
            const link = request.url;
            if (link.startsWith(APP_SCHEME)) {
              // Our page's "Back to the app": done here.
              close();
              return false;
            }
            if (link.startsWith('http://') || link.startsWith('https://') || link.startsWith('about:')) return true;
            // upi://, intent://, phonepe://, tez://, paytmmp://...: a UPI app.
            openOutside(link);
            return false;
          }}
        />
      ) : null}
      {loading ? (
        <View style={styles.loading} pointerEvents="none">
          <ActivityIndicator size="large" color={AppColors.primary} />
        </View>
      ) : null}
    </View>
  );
}

const styles = themed(() => ({
  screen: { flex: 1, backgroundColor: AppColors.white },
  web: { flex: 1 },
  loading: {
    position: 'absolute',
    top: 100,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
}));
