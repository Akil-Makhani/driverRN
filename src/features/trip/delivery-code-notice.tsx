/**
 * The delivery code the office sent this driver (admin Delivery Codes →
 * "Send to driver"; bst-api deliveryCode.service#sendToDriver), shown as a
 * big, bright popup over whatever screen is open.
 *
 * The push (`data.type` 'delivery-code') carries the code in `data`. It opens
 * the popup when it lands with the app in front, and when the driver taps its
 * notification (app in the background or closed). The notification text has
 * the code too, for a driver who only glances at the shade.
 */
import messaging, { type FirebaseMessagingTypes } from '@react-native-firebase/messaging';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { requireOptionalNativeModule } from 'expo-modules-core';
import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { create } from 'zustand';

import {
  COPY_CODE_ACTION,
  DELIVERY_CODE_TYPE,
  ensureDeliveryCodeCategory,
} from '@/core/services/notification-manager';

import { ReceivedDeliveryCodes } from '@/core/storage/received-delivery-codes';
import { AppColors, Primary, TextShade } from '@/core/constants/colors';
import { Strings } from '@/core/constants/strings';
import { Typography } from '@/core/constants/typography';
import { themed } from '@/core/theme/themed';

const PUSH_TYPE = DELIVERY_CODE_TYPE;

/**
 * Puts the code on the clipboard (expo-clipboard, in builds from 2026-12-02
 * on). True when copied. An older build without the module copies nothing;
 * the share sheet it used to open instead was confusing.
 */
export async function copyDeliveryCode(code: string): Promise<boolean> {
  if (requireOptionalNativeModule('ExpoClipboard') == null) return false;
  const Clipboard = await import('expo-clipboard');
  await Clipboard.setStringAsync(code);
  return true;
}

interface CodeNotice {
  code: string;
  /** Already copied, from the notification's Copy code button. */
  copied?: boolean;
  orderNumber?: string;
  tripId?: string;
  driverTripNumber?: string;
}

export const useDeliveryCodeNotice = create<{
  notice: CodeNotice | null;
  show: (n: CodeNotice) => void;
  hide: () => void;
}>((set) => ({
  notice: null,
  show: (notice) => set({ notice }),
  hide: () => set({ notice: null }),
}));

/** The code notice in a push's data, or null for any other push. */
function noticeOf(data?: Record<string, unknown> | null): CodeNotice | null {
  if (!data || data.type !== PUSH_TYPE) return null;
  const code = String(data.deliveryCode ?? '').replace(/\D/g, '');
  if (code.length !== 6) return null;
  const text = (v: unknown) => (v == null || v === '' ? undefined : String(v));
  return {
    code,
    orderNumber: text(data.orderNumber),
    tripId: text(data.tripId),
    driverTripNumber: text(data.driverTripNumber),
  };
}

/**
 * Subscribes to the code pushes. Mounted once, at the root: the code has to
 * show whichever screen the driver is on.
 */
export function listenForDeliveryCodes(): () => void {
  const showFrom = (m?: FirebaseMessagingTypes.RemoteMessage | null) => {
    const notice = noticeOf(m?.data as Record<string, unknown> | undefined);
    if (notice) useDeliveryCodeNotice.getState().show(notice);
  };

  // In front: straight to the popup (the dashboard's listener also posts it
  // to the notification shade).
  const offMessage = messaging().onMessage(async (m) => showFrom(m));
  // Tapped from the shade while the app was in the background.
  const offOpened = messaging().onNotificationOpenedApp(showFrom);
  // Tapped while the app was closed.
  void messaging().getInitialNotification().then(showFrom);
  // The copy the app itself posted while in front, tapped later.
  // Also the "Copy code" button on it: copy straight away, then show the code.
  const onResponse = (r: Notifications.NotificationResponse) => {
    const notice = noticeOf(r.notification.request.content.data as Record<string, unknown>);
    if (!notice) return;
    const store = useDeliveryCodeNotice.getState();
    if (r.actionIdentifier === COPY_CODE_ACTION) {
      // Copied from the shade: the Delivered box fills itself too.
      ReceivedDeliveryCodes.remember(notice.tripId, notice.code);
      void copyDeliveryCode(notice.code).then((ok) => store.show({ ...notice, copied: ok }));
    } else {
      store.show(notice);
    }
    void Notifications.dismissNotificationAsync(r.notification.request.identifier).catch(() => {});
  };
  const response = Notifications.addNotificationResponseReceivedListener(onResponse);
  // The button pressed while the app was closed.
  const last = Notifications.getLastNotificationResponse();
  if (last) onResponse(last);
  void ensureDeliveryCodeCategory();

  return () => {
    offMessage();
    offOpened();
    response.remove();
  };
}

export function DeliveryCodeNoticeHost() {
  const notice = useDeliveryCodeNotice((s) => s.notice);
  const hide = useDeliveryCodeNotice((s) => s.hide);
  const router = useRouter();
  const [copied, setCopied] = useState(false);

  useEffect(() => listenForDeliveryCodes(), []);
  // Each new code starts un-copied, unless the notification's button copied it.
  useEffect(() => setCopied(!!notice?.copied), [notice]);

  if (!notice) return null;

  // OK, Copy code and Open trip all mean "got it": the trip's Delivered sheet
  // then opens with this code already filled in.
  const keep = () => ReceivedDeliveryCodes.remember(notice.tripId, notice.code);
  const done = () => {
    keep();
    hide();
  };

  const meta = [
    notice.orderNumber ? `${Strings.codeNoticeOrder} ${notice.orderNumber}` : null,
    notice.driverTripNumber ? `${Strings.codeNoticeTrip} #${notice.driverTripNumber}` : null,
  ]
    .filter(Boolean)
    .join('  ·  ');

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={done}>
      <View style={styles.scrim}>
        <View style={styles.card}>
          <View style={styles.head}>
            <View style={styles.iconRing}>
              <MaterialCommunityIcons name="shield-key-outline" size={28} color={AppColors.primary} />
            </View>
            <Text style={styles.label}>{Strings.codeNoticeLabel}</Text>
            <Text style={styles.title}>{Strings.codeNoticeTitle}</Text>
            {meta ? <Text style={styles.meta}>{meta}</Text> : null}
          </View>

          <View style={styles.body}>
            <View
              style={styles.digits}
              accessible
              accessibilityLabel={`${Strings.codeNoticeTitle} ${notice.code.split('').join(' ')}`}
            >
              {notice.code.split('').map((d, i) => (
                <View key={i} style={styles.digit}>
                  <Text style={styles.digitText}>{d}</Text>
                </View>
              ))}
            </View>

            <Pressable
              style={[styles.copy, copied && styles.copyDone]}
              onPress={() => {
                keep();
                void copyDeliveryCode(notice.code).then((ok) => ok && setCopied(true));
              }}
            >
              <MaterialCommunityIcons
                name={copied ? 'check-circle' : 'content-copy'}
                size={18}
                color={copied ? AppColors.success500 : AppColors.primary}
              />
              <Text style={[styles.copyText, copied && styles.copyTextDone]}>
                {copied ? Strings.codeNoticeCopied : Strings.codeNoticeCopy}
              </Text>
            </Pressable>

            <Text style={styles.hint}>{Strings.codeNoticeHint}</Text>

            <View style={styles.actions}>
              {notice.tripId ? (
                <Pressable
                  style={[styles.button, styles.secondary]}
                  onPress={() => {
                    const id = notice.tripId;
                    done();
                    router.push(`/trip/${id}`);
                  }}
                >
                  <Text style={styles.secondaryText}>{Strings.codeNoticeOpenTrip}</Text>
                </Pressable>
              ) : null}
              <Pressable style={[styles.button, styles.primary]} onPress={done}>
                <Text style={styles.primaryText}>{Strings.codeNoticeOk}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = themed(() => ({
  scrim: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  card: {
    width: '100%',
    maxWidth: 420,
    borderRadius: 22,
    overflow: 'hidden',
    backgroundColor: AppColors.white,
  },
  head: {
    alignItems: 'center',
    paddingTop: 22,
    paddingBottom: 16,
    paddingHorizontal: 16,
    backgroundColor: Primary.c100,
    borderBottomWidth: 1,
    borderColor: Primary.c300,
  },
  iconRing: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: AppColors.white,
    borderWidth: 1.5,
    borderColor: Primary.c300,
  },
  label: {
    ...Typography.caption.extraBold,
    color: Primary.c700,
    letterSpacing: 1.4,
    marginTop: 10,
  },
  title: { ...Typography.h4.extraBold, color: AppColors.text, marginTop: 2 },
  meta: { ...Typography.body2.semiBold, color: TextShade.c700, marginTop: 4 },
  body: { paddingHorizontal: 16, paddingTop: 20, paddingBottom: 16 },
  digits: { flexDirection: 'row', justifyContent: 'center', gap: 8 },
  digit: {
    flex: 1,
    maxWidth: 50,
    aspectRatio: 0.82,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Primary.c100,
    borderWidth: 1.5,
    borderColor: AppColors.primary,
  },
  digitText: {
    ...Typography.h1.extraBold,
    fontSize: 32,
    lineHeight: 38,
    color: AppColors.primary,
  },
  copy: {
    flexDirection: 'row',
    alignSelf: 'center',
    alignItems: 'center',
    gap: 6,
    marginTop: 14,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Primary.c300,
    backgroundColor: AppColors.white,
  },
  copyDone: { borderColor: AppColors.success500, backgroundColor: AppColors.success50 },
  copyText: { ...Typography.button2.extraBold, color: AppColors.primary },
  copyTextDone: { color: AppColors.success500 },
  hint: {
    ...Typography.body2.semiBold,
    color: TextShade.c700,
    textAlign: 'center',
    marginTop: 16,
  },
  actions: { flexDirection: 'row', gap: 10, marginTop: 18 },
  button: { flex: 1, height: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  primary: { backgroundColor: AppColors.primary },
  primaryText: { ...Typography.button2.extraBold, color: AppColors.white },
  secondary: { backgroundColor: Primary.c100, borderWidth: 1, borderColor: Primary.c300 },
  secondaryText: { ...Typography.button2.extraBold, color: AppColors.primary },
}));
