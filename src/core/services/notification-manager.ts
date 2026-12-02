/**
 * Port of lib/utility/notification_manager.dart.
 *
 * Flutter combined firebase_messaging with flutter_local_notifications to
 * re-present foreground pushes. expo-notifications covers both here: FCM
 * delivers the message, and a notification handler decides how a foreground
 * one is shown, so there is no second plugin and no manual channel juggling
 * on the display path.
 *
 * `pendingNotification` replaces the Dart global of the same name: a push tap
 * that arrives before the tree can navigate is parked here and consumed by the
 * splash screen once routing is possible.
 */
import messaging, {
  type FirebaseMessagingTypes,
} from '@react-native-firebase/messaging';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import {
  OFFER_CHANNEL_ID,
  OFFER_LIVE_CHANNEL_ID,
  RETIRED_CHANNEL_IDS,
} from '@/core/constants/notification-channels';
import { Strings } from '@/core/constants/strings';
import { Preference } from '../storage/preference';
import { parseJobOffer } from '@/types/job';
import { announceTripCancel, OfferVoice } from './offer-voice';
import { Siren } from './siren';
import { UserRepository } from './user-repository';

/** Matches the AndroidManifest channel the Flutter app declared. */
const CHANNEL_ID = 'high_importance_channel';
const CHANNEL_NAME = 'High Importance Notifications';

/**
 * Broadcast order offers get their own channel, separate from trip updates.
 *
 * Two reasons it cannot share the existing one. It needs the siren as its
 * sound, and an Android channel's sound is fixed at creation — changing it on
 * an existing channel is ignored by the OS forever after. And a driver who
 * mutes trip-update pings must not thereby mute the offers that pay them;
 * per-channel control is the only way Android lets them have both.
 *
 * The sound name is the res/raw resource created by the expo-notifications
 * config plugin from assets/sounds/new_order_siren.wav — hence no extension
 * handling here, and hence a prebuild being required after adding it.
 *
 * That file runs the full length of an offer window on purpose: Android plays
 * a notification sound through exactly once, so its duration IS how long the
 * phone rings for a driver whose app is closed.
 *
 * Underscores, not hyphens: an Android resource name must match
 * [a-z0-9_] and prebuild refuses the whole build over a hyphen.
 */

const OFFER_CHANNEL_NAME = 'New Order Offers';
const OFFER_SOUND = 'new_order_siren.wav';

/**
 * The title every offer notification carries — bst-api's sendOfferPushes sends
 * exactly this, and the local fallback below defaults to it.
 *
 * It doubles as the only way to recognise an offer notification FCM posted
 * itself: expo-notifications sees those as foreign, with the title and body
 * but neither the push's data nor its channel. Change it on the server and
 * dismissOfferNotifications() stops finding them, which brings back two sirens
 * playing over each other.
 */
const OFFER_TITLE = 'New order available';

/**
 * Every title an offer notification can carry. The server writes the offer push
 * in the driver's chosen language (bst-api utils/driverPushText.ts OFFER_TITLE),
 * so all three must be recognised here or a Hindi or Gujarati driver's tray
 * notification would keep ringing under the in-app siren. Keep in step.
 */
const OFFER_TITLES = new Set<string>([OFFER_TITLE, 'नया ऑर्डर उपलब्ध है', 'નવો ઓર્ડર ઉપલબ્ધ છે']);


/**
 * The app's own offer notification (see showLiveOffer). One fixed id, so a
 * newer offer replaces it rather than stacking, and so the FCM-posted ones can
 * be cleared without touching it.
 */
const LIVE_OFFER_ID = 'live-offer';
const LIVE_OFFER_TYPE = 'job_offer_live';
/** Category carrying the "Mute voice" button, and that button's id. */
const LIVE_OFFER_CATEGORY = 'offer_live';
const MUTE_VOICE_ACTION = 'mute_voice';

/** `data.type` on a push, telling the app what the payload is. */
export const PushType = {
  jobOffer: 'job_offer',
  jobTaken: 'job_taken',
  jobCancelled: 'job_cancelled',
} as const;

/**
 * The office sent this driver an order's delivery code (admin Delivery Codes →
 * Send to driver). Posted by the app with a "Copy code" button; the root's
 * DeliveryCodeNoticeHost opens the big code popup.
 */
export const DELIVERY_CODE_TYPE = 'delivery-code';
export const DELIVERY_CODE_CATEGORY = 'delivery_code';
export const COPY_CODE_ACTION = 'copy_code';

/** The "Copy code" button's category, in the driver's language. Idempotent. */
export async function ensureDeliveryCodeCategory(): Promise<void> {
  await Notifications.setNotificationCategoryAsync(DELIVERY_CODE_CATEGORY, [
    {
      identifier: COPY_CODE_ACTION,
      buttonTitle: Strings.codeNoticeCopy,
      options: { opensAppToForeground: true },
    },
  ]).catch(() => {});
}

/**
 * Pushes this process already put in the tray. The dashboard and the dispatch
 * layer each register an FCM listener, and both used to post the same push -
 * two identical notifications for one message.
 */
const postedMessageIds = new Set<string>();
function firstPost(messageId?: string): boolean {
  if (!messageId) return true;
  if (postedMessageIds.has(messageId)) return false;
  postedMessageIds.add(messageId);
  if (postedMessageIds.size > 200) {
    const oldest = postedMessageIds.values().next().value;
    if (oldest) postedMessageIds.delete(oldest);
  }
  return true;
}

/** A trip the driver held was cancelled by the customer or the admin: read it out. */
const TRIP_CANCEL_TYPES = new Set<string>(['trip-cancelled-by-customer', 'trip-cancelled-by-admin']);

/** Push types the dispatch layer owns, rather than the generic trip-update path. */
const DISPATCH_TYPES = new Set<string>([
  PushType.jobOffer,
  PushType.jobTaken,
  PushType.jobCancelled,
]);

/** Dispatch pushes that arrive while the app is backgrounded; see register(). */
let backgroundDispatch: ((type: string, data: Record<string, any>) => void) | null = null;
/** The running app's "Mute" handler (job store); null in a closed app. */
let muteHandler: (() => void) | null = null;

/**
 * A ring started by the push handler in a closed app — no screen, no job
 * store, only this headless JS. It plays the siren clip once (~29 s) with the
 * offer read out over it, under the app's own notification with the Mute
 * button, and keeps the handler's promise open meanwhile so JS keeps running
 * to stop it (taken / cancelled / Mute). If the driver opens the app, the
 * app's own ring takes the same siren over and loops it (Siren.start).
 */
/** Shortest ring from a closed app, when there is no voice to wait for. */
const HEADLESS_RING_MIN_MS = 30_000;
/** The siren at full volume once the voice has finished. */
const HEADLESS_AFTER_VOICE_MS = 8_000;
/**
 * Never longer than this. The headless JS run is cut off at 60 s
 * (@react-native-firebase messaging_android_headless_task_timeout), and after
 * that no JS timer would fire to stop a looping siren.
 */
const HEADLESS_RING_MAX_MS = 50_000;
let headless: {
  jobId: string;
  offer: ReturnType<typeof parseJobOffer>;
  /** The offer as the push carried it, to hand to the app's job store. */
  rawJob: string;
  timers: ReturnType<typeof setTimeout>[];
  finish: () => void;
} | null = null;

function endHeadlessRing(opts: { mutedNotice?: boolean; dropNotice?: boolean } = {}): void {
  const ring = headless;
  if (!ring) return;
  headless = null;
  ring.timers.forEach(clearTimeout);
  Siren.setHold(false);
  // The app opened (on duty, its job store is registered) and owns the siren
  // and the screen now: leave both alone. Its siren guard stops the siren
  // within seconds if it has no offer to ring for.
  if (muteHandler) {
    ring.finish();
    return;
  }
  void Siren.stop();
  if (opts.dropNotice) {
    void NotificationManager.hideLiveOffer();
  } else if (opts.mutedNotice) {
    // The offer is still open for a while: keep it in the tray, without the
    // button, so a tap still opens it.
    const { pickup, drop } = OfferVoice.placeNames(ring.offer);
    void NotificationManager.showLiveOffer(
      { id: ring.jobId, pickup, drop, payout: ring.offer.payout },
      { muted: true },
    );
  }
  ring.finish();
}

let responseSub: { remove: () => void } | null = null;
/** One listener for the Mute button, for both the running and the closed app. */
function ensureMuteListener(): void {
  if (responseSub) return;
  responseSub = Notifications.addNotificationResponseReceivedListener((response) => {
    if (response.actionIdentifier !== MUTE_VOICE_ACTION) return;
    if (headless) {
      OfferVoice.markDone(headless.offer);
      endHeadlessRing({ mutedNotice: true });
    }
    muteHandler?.();
  });
}

function parseOfferData(data: Record<string, any>) {
  if (typeof data.job !== 'string') return null;
  try {
    const offer = parseJobOffer(JSON.parse(data.job));
    return offer.id ? { ...offer, rawJob: data.job as string } : null;
  } catch {
    return null;
  }
}

/** A tapped push waiting for the router to be ready. Consume with `takePendingTrip`. */
let pendingTripId: string | null = null;

export function setPendingTrip(tripId: string | null): void {
  pendingTripId = tripId;
}

/** Returns the parked trip id and clears it, so it is only navigated to once. */
export function takePendingTrip(): string | null {
  const id = pendingTripId;
  pendingTripId = null;
  return id;
}

const tripIdOf = (m?: FirebaseMessagingTypes.RemoteMessage | null): string | null =>
  (m?.data?.tripId as string | undefined) ?? null;

// Foreground pushes are shown as banners, matching the Flutter behaviour of
// re-presenting them via flutter_local_notifications.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

export const NotificationManager = {
  /** A notice raised by the app itself, on the normal channel. */
  async notifyNow(title: string, body: string): Promise<void> {
    await NotificationManager.createChannel();
    await Notifications.scheduleNotificationAsync({
      content: { title, body },
      trigger: { channelId: CHANNEL_ID },
    });
  },

  /** Creates the Android channels. No-op elsewhere. */
  async createChannel(): Promise<void> {
    if (Platform.OS !== 'android') return;

    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: CHANNEL_NAME,
      description: 'High importance notifications for order updates',
      importance: Notifications.AndroidImportance.MAX,
      showBadge: true,
      enableVibrate: true,
    });

    // Drop superseded channels before creating the current one.
    for (const retired of RETIRED_CHANNEL_IDS) {
      try {
        await Notifications.deleteNotificationChannelAsync(retired);
      } catch {
        // Never created on this install, or already gone. Nothing to do.
      }
    }

    await Notifications.setNotificationChannelAsync(OFFER_CHANNEL_ID, {
      name: OFFER_CHANNEL_NAME,
      description: 'New orders offered to on-duty drivers',
      importance: Notifications.AndroidImportance.MAX,
      sound: OFFER_SOUND,
      showBadge: true,
      enableVibrate: true,
      // Matches the siren's beat, so a phone in a pocket buzzes in time with
      // the sound rather than against it.
      vibrationPattern: [0, 700, 500, 700, 500],
      // An offer expires in thirty seconds. Letting it wait behind Do Not
      // Disturb would mean the driver only ever sees expired work.
      bypassDnd: true,
      lockscreenVisibility:
        Notifications.AndroidNotificationVisibility.PUBLIC,
    });

    // The app's own offer notification: no sound of its own (the app plays
    // the siren and the voice), but heads-up and on the lock screen.
    await Notifications.setNotificationChannelAsync(OFFER_LIVE_CHANNEL_ID, {
      name: 'Live Order Offer',
      description: 'The order ringing right now, with a button to mute the voice',
      importance: Notifications.AndroidImportance.MAX,
      sound: null,
      enableVibrate: false,
      showBadge: true,
      bypassDnd: true,
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    });
    await NotificationManager.registerOfferActions();
  },

  /** See `headless` above. Resolves when that ring is over. */
  async ringHeadless(offer: NonNullable<ReturnType<typeof parseOfferData>>): Promise<void> {
    if (headless) {
      if (headless.jobId === offer.id) return;
      endHeadlessRing({ mutedNotice: true });
    }
    // First the push's own notification goes, and with it its full-volume
    // channel siren; then ours starts low under the voice.
    await NotificationManager.dismissPushedOfferNotifications();
    OfferVoice.announce(offer);
    // Loops so it is still there, at full volume, after the voice; ended by
    // the timers below, always within HEADLESS_RING_MAX_MS.
    Siren.setHold(true);
    void Siren.start({ loop: true });

    await NotificationManager.createChannel();
    ensureMuteListener();
    const { pickup, drop } = OfferVoice.placeNames(offer);
    await NotificationManager.showLiveOffer({ id: offer.id, pickup, drop, payout: offer.payout });

    const startedAt = Date.now();
    await new Promise<void>((resolve) => {
      const ring = {
        jobId: offer.id,
        offer,
        rawJob: offer.rawJob,
        finish: resolve,
        timers: [] as ReturnType<typeof setTimeout>[],
      };
      headless = ring;
      const end = () => {
        if (headless === ring) endHeadlessRing({ mutedNotice: true });
      };
      ring.timers.push(setTimeout(end, HEADLESS_RING_MAX_MS));
      // FCM may post its own notification just after handing this over.
      ring.timers.push(
        setTimeout(() => {
          if (headless === ring) void NotificationManager.dismissPushedOfferNotifications();
        }, 1500),
      );
      // Both readings in full, then a few seconds of full siren.
      void OfferVoice.whenIdle().then(() => {
        if (headless !== ring) return;
        const left = Math.max(
          HEADLESS_AFTER_VOICE_MS,
          HEADLESS_RING_MIN_MS - (Date.now() - startedAt),
        );
        ring.timers.push(setTimeout(end, left));
      });
    });
  },

  /** The "Mute" button, in the driver's current language. */
  async registerOfferActions(): Promise<void> {
    try {
      await Notifications.setNotificationCategoryAsync(LIVE_OFFER_CATEGORY, [
        {
          identifier: MUTE_VOICE_ACTION,
          // Android draws no icon on notification buttons, so the icon is
          // part of the label.
          buttonTitle: `🔇 ${Strings.offerMuteVoice}`,
          // Muting must not pull the driver out of whatever app they are in.
          options: { opensAppToForeground: false },
        },
      ]);
    } catch (e) {
      if (__DEV__) console.log('registerOfferActions failed:', e);
    }
  },

  /**
   * Shows the offer the app is ringing for while it is not in front: who,
   * where to, and the pay, with a "Mute voice" button (left out once muted).
   * Tapping it opens the app on the offer card.
   */
  async showLiveOffer(
    offer: { id: string; pickup: string; drop: string; payout?: number },
    opts: { muted?: boolean } = {},
  ): Promise<void> {
    try {
      // One line each, so the expanded notification reads like the offer
      // card: where from, where to, what it pays. Collapsed, the first line
      // (pickup) shows under the title, which already carries the pay.
      const pay = offer.payout != null ? `₹${Math.round(offer.payout)}` : '';
      const lines = [
        offer.pickup ? `📍 ${Strings.offerLivePickup}: ${offer.pickup}` : '',
        offer.drop ? `🏁 ${Strings.offerLiveDrop}: ${offer.drop}` : '',
        pay ? `💰 ${Strings.offerLiveEarning}: ${pay}` : '',
      ].filter(Boolean);
      await Notifications.scheduleNotificationAsync({
        identifier: LIVE_OFFER_ID,
        content: {
          title: pay ? `🚚 ${Strings.offerLiveTitle} · ${pay}` : `🚚 ${Strings.offerLiveTitle}`,
          body: lines.join('\n'),
          data: { type: LIVE_OFFER_TYPE, jobId: offer.id },
          priority: Notifications.AndroidNotificationPriority.MAX,
          sticky: true,
          ...(opts.muted ? {} : { categoryIdentifier: LIVE_OFFER_CATEGORY }),
        },
        trigger: { channelId: OFFER_LIVE_CHANNEL_ID },
      });
    } catch (e) {
      if (__DEV__) console.log('showLiveOffer failed:', e);
    }
  },

  /** Takes the app's own offer notification down. */
  async hideLiveOffer(): Promise<void> {
    try {
      await Notifications.dismissNotificationAsync(LIVE_OFFER_ID);
    } catch {
      // Not showing.
    }
  },

  /**
   * Clears the offer notifications FCM posted (and with them the channel's
   * siren), leaving the app's own one. Used once the app is ringing itself.
   */
  async dismissPushedOfferNotifications(): Promise<void> {
    try {
      const presented = await Notifications.getPresentedNotificationsAsync();
      const pushed = presented.filter(
        ({ request: { identifier, content } }) =>
          identifier !== LIVE_OFFER_ID &&
          content.data?.type !== LIVE_OFFER_TYPE &&
          (content.data?.type === PushType.jobOffer || OFFER_TITLES.has(content.title ?? '')),
      );
      await Promise.all(
        pushed.map((n) => Notifications.dismissNotificationAsync(n.request.identifier)),
      );
    } catch (e) {
      if (__DEV__) console.log('dismissPushedOfferNotifications failed:', e);
    }
  },

  /** Where an offer notification is posted. Shared with the background handler. */
  offerChannelId: OFFER_CHANNEL_ID,

  /**
   * Runs for a push that arrives while the app is backgrounded or killed.
   *
   * There is no UI and no store here — the JS context is headless and dies as
   * soon as this resolves. The only job is to make the phone ring, so that the
   * driver opens the app; the offer itself is then picked up by the resync on
   * foreground.
   *
   * The server should send a `notification` block for offers, in which case FCM
   * has already displayed it and this does nothing. The local fallback exists
   * for data-only sends, where nothing would otherwise be shown at all.
   */
  async handleBackgroundMessage(
    message: FirebaseMessagingTypes.RemoteMessage,
  ): Promise<void> {
    const data = (message.data ?? {}) as Record<string, any>;
    // Another driver took the order, or it was withdrawn. The offer
    // notification is still in the tray playing its ~29s siren, and nothing
    // else in a backgrounded app will stop it — so this is what silences the
    // phones that lost the race.
    if (data.type === PushType.jobTaken || data.type === PushType.jobCancelled) {
      if (headless && (!data.jobId || String(data.jobId) === headless.jobId)) {
        endHeadlessRing({ dropNotice: true });
      }
      await NotificationManager.dismissOfferNotifications();
      // A backgrounded app that is still alive (the duty location service
      // keeps it so) gets this here rather than in onMessage, and its job store
      // still holds the offer — opening the app showed the card and rang again
      // for an order that was gone. In a headless start nothing is registered.
      backgroundDispatch?.(data.type, data);
      return;
    }
    // The customer or the admin cancelled a trip this driver held. The push
    // carries its own notification; this reads it out loud, from the lock
    // screen or a closed app too, and holds a headless run open until done.
    // A delivery code from the office, data-only: post it with "Copy code".
    if (data.type === DELIVERY_CODE_TYPE) {
      if (!message.notification && (data.title || data.body)) {
        await NotificationManager.createChannel();
        await ensureDeliveryCodeCategory();
        await Notifications.scheduleNotificationAsync({
          content: {
            title: String(data.title ?? ''),
            body: String(data.body ?? ''),
            data,
            categoryIdentifier: DELIVERY_CODE_CATEGORY,
          },
          trigger: { channelId: CHANNEL_ID },
        }).catch(() => {});
      }
      return;
    }
    if (TRIP_CANCEL_TYPES.has(String(data.type))) {
      // A data-only push (current builds) has no notification of its own:
      // post it, on the high-importance channel, before speaking.
      if (!message.notification && (data.title || data.body)) {
        await NotificationManager.createChannel();
        await Notifications.scheduleNotificationAsync({
          content: { title: String(data.title ?? ''), body: String(data.body ?? ''), data },
          trigger: { channelId: CHANNEL_ID },
        }).catch(() => {});
      }
      await announceTripCancel(data);
      return;
    }
    if (data.type !== PushType.jobOffer) return;
    // On duty, the app is alive behind the lock screen or another app (the
    // duty location service keeps it so): hand the offer to the job store,
    // which rings with the siren and reads it out, and replaces this push's
    // notification with its own one that has the "Mute voice" button.
    if (backgroundDispatch) {
      backgroundDispatch(data.type, data);
      return;
    }
    // A push that was in flight at logout: nobody here can take the offer.
    if (!Preference.getAccessToken()) return;

    // The app is closed. The server only offers work to drivers on duty, so
    // this driver is on duty: ring from here, with the voice, and swap the
    // push's notification (whose channel siren would play over ours) for the
    // app's own one with the Mute button. Without the offer inline (too big
    // for the push) the push's own notification and siren stay as they are.
    const offer = parseOfferData(data);
    if (offer) {
      await NotificationManager.ringHeadless(offer);
      return;
    }
    if (message.notification) return;

    // The channel is normally created at first launch, but a push can arrive
    // in a process that has never run the app's startup path. Creating it is
    // idempotent, and posting to a missing channel is silently dropped.
    await NotificationManager.createChannel();

    await Notifications.scheduleNotificationAsync({
      content: {
        title: typeof data.title === 'string' ? data.title : OFFER_TITLE,
        body:
          typeof data.body === 'string'
            ? data.body
            : 'Open the app to accept it before another driver does.',
        data,
        sound: OFFER_SOUND,
        priority: Notifications.AndroidNotificationPriority.MAX,
      },
      // A bare channel trigger delivers immediately on that channel, which is
      // what carries the siren sound and the DND bypass.
      trigger: { channelId: OFFER_CHANNEL_ID },
    });
  },

  /**
   * Removes offer notifications from the tray, which also cuts off the siren
   * the OS is still playing for them.
   *
   * The OS rings for an offer while the app is in the background, and the
   * in-app siren takes over once it is in front. Without this, opening the app
   * mid-ring leaves the notification's 29-second siren running underneath the
   * in-app one — two copies of the alert, out of step with each other.
   */
  async dismissOfferNotifications(): Promise<void> {
    try {
      const presented = await Notifications.getPresentedNotificationsAsync();
      const offers = presented.filter(
        ({ request: { identifier, content } }) =>
          identifier === LIVE_OFFER_ID ||
          content.data?.type === LIVE_OFFER_TYPE ||
          content.data?.type === PushType.jobOffer ||
          OFFER_TITLES.has(content.title ?? ''),
      );
      await Promise.all(
        offers.map((n) => Notifications.dismissNotificationAsync(n.request.identifier)),
      );
    } catch (e) {
      if (__DEV__) console.log('dismissOfferNotifications failed:', e);
    }
  },

  /**
   * Retires this install's push token, on logout and delete-account. Firebase
   * hands out a fresh one at the next getToken(), which login sends up.
   */
  async forgetDevice(): Promise<void> {
    try {
      await messaging().deleteToken();
    } catch (e) {
      if (__DEV__) console.log('forgetDevice failed:', e);
    }
  },

  /**
   * Requests permission. Unlike the Dart version this does NOT bounce the
   * driver to system settings on refusal — being thrown out of the app at
   * first launch is hostile, and the app works without notifications.
   */
  async requestPermission(): Promise<boolean> {
    await NotificationManager.createChannel();

    // Android 13+ gates notifications behind the POST_NOTIFICATIONS runtime
    // permission. messaging().requestPermission() is Firebase's iOS API and
    // does not raise that dialog, so the prompt never appeared and the
    // permission stayed denied. expo-notifications asks the OS correctly on
    // both platforms.
    if (Platform.OS === 'android') {
      const existing = await Notifications.getPermissionsAsync();
      if (existing.granted) return true;
      if (!existing.canAskAgain) return false;
      const requested = await Notifications.requestPermissionsAsync();
      return requested.granted;
    }

    const status = await messaging().requestPermission();
    return (
      status === messaging.AuthorizationStatus.AUTHORIZED ||
      status === messaging.AuthorizationStatus.PROVISIONAL
    );
  },

  async getDeviceToken(): Promise<string> {
    try {
      return await messaging().getToken();
    } catch (e) {
      if (__DEV__) console.log('Error retrieving device token:', e);
      return '';
    }
  },

  /**
   * Wires the three delivery paths. Returns an unsubscribe for the two
   * listeners; the quit-state message is read once.
   *
   * @param onForeground fired for a push received while the app is open, so
   *   the dashboard can refetch (replaces dashboardRefreshNotifier).
   * @param onOpen fired when a push is tapped, with the trip id if it has one.
   * @param onDispatch fired for broadcast-dispatch pushes (offers and their
   *   outcomes), which bypass the generic path entirely — see below.
   *
   * Multiple callers may register; FCM supports several onMessage listeners,
   * so the dashboard and the dispatch layer each subscribe to what they need
   * instead of one of them routing for the other.
   */
  register(opts: {
    onForeground?: () => void;
    onOpen?: (tripId: string | null) => void;
    onDispatch?: (type: string, data: Record<string, any>) => void;
    /** The "Mute" button on the app's own offer notification. */
    onMute?: () => void;
  }): () => void {
    // FCM hands a backgrounded-but-alive app's pushes to the background
    // handler, not onMessage; route its dispatch outcomes here too.
    const onDispatch = opts.onDispatch;
    if (onDispatch) backgroundDispatch = onDispatch;
    // The driver opened the app (say, by tapping the notification) while a
    // closed-app ring was going: give its offer to the job store at once, so
    // the store owns the same siren and voice and they carry on without a
    // break, instead of waiting for the open-jobs request.
    if (onDispatch && headless) {
      const ring = headless;
      onDispatch(PushType.jobOffer, { type: PushType.jobOffer, job: ring.rawJob });
      Siren.setHold(false);
    }

    const unsubscribeMessage = messaging().onMessage(async (message) => {
      if (__DEV__) console.log('FCM foreground:', message.notification?.title);

      const data = (message.data ?? {}) as Record<string, any>;
      const type = typeof data.type === 'string' ? data.type : undefined;

      if (type && DISPATCH_TYPES.has(type)) {
        // Deliberately no banner and no trip refetch. The overlay is already
        // taking the whole screen and the siren is already playing, so a
        // notification here would only stack a second sound on top of it.
        opts.onDispatch?.(type, data);
        return;
      }

      if (type && TRIP_CANCEL_TYPES.has(type)) void announceTripCancel(data);

      opts.onForeground?.();
      // FCM does not raise a system notification for a foreground message, so
      // present one locally to match the Flutter app.
      // A data-only push (a trip cancel) carries its text in `data`.
      const title = message.notification?.title ?? (typeof data.title === 'string' ? data.title : undefined);
      const body = message.notification?.body ?? (typeof data.body === 'string' ? data.body : undefined);
      if ((title || body) && firstPost(message.messageId)) {
        const isCode = type === DELIVERY_CODE_TYPE;
        if (isCode) await ensureDeliveryCodeCategory();
        await Notifications.scheduleNotificationAsync({
          content: {
            title: title ?? '',
            body: body ?? '',
            data: message.data ?? {},
            ...(isCode ? { categoryIdentifier: DELIVERY_CODE_CATEGORY } : {}),
          },
          trigger: null,
        });
      }
    });

    ensureMuteListener();
    if (opts.onMute) muteHandler = opts.onMute;

    const unsubscribeOpened = messaging().onNotificationOpenedApp((message) => {
      opts.onOpen?.(tripIdOf(message));
    });

    // Cold start from a tapped push.
    void messaging()
      .getInitialNotification()
      .then((message) => {
        if (message) setPendingTrip(tripIdOf(message));
      });

    // FCM rotates tokens on its own — a reinstall, cleared app data, a restore
    // onto a new phone. This used to only log, which meant the server kept
    // pushing to a dead token and the driver silently stopped getting offers.
    const unsubscribeRefresh = messaging().onTokenRefresh(() => {
      if (__DEV__) console.log('FCM token refreshed; re-registering');
      void UserRepository.registerFcmToken();
    });

    return () => {
      if (onDispatch && backgroundDispatch === onDispatch) backgroundDispatch = null;
      unsubscribeMessage();
      unsubscribeOpened();
      unsubscribeRefresh();
      if (opts.onMute && muteHandler === opts.onMute) muteHandler = null;
    };
  },
} as const;

/**
 * Listens for the admin decision on a pending registration.
 *
 * Separate from register() above because that one is wired up by the
 * dashboard, and a driver waiting on approval never reaches the dashboard —
 * they are sitting on the waiting screen, or on login. The root layout
 * subscribes to this instead, so the decision lands whatever is on screen.
 *
 * Only the running app is covered here. A decision that arrives while the app
 * is closed needs no listener: the splash screen asks the server for the
 * current status on every launch, and the waiting screen asks again each time
 * the app returns to the front — both reach the same answer.
 */
export function onRegistrationDecision(
  handler: (status: string, reason?: string) => void,
): () => void {
  const isDecision = (m?: FirebaseMessagingTypes.RemoteMessage | null): boolean =>
    m?.data?.type === 'driver-registration';

  const read = (m: FirebaseMessagingTypes.RemoteMessage): void => {
    const reason = m.data?.rejectionReason;
    handler(String(m.data?.status ?? ''), reason ? String(reason) : undefined);
  };

  const unsubscribeMessage = messaging().onMessage(async (m) => {
    if (isDecision(m)) read(m);
  });
  const unsubscribeOpened = messaging().onNotificationOpenedApp((m) => {
    if (isDecision(m)) read(m);
  });

  return () => {
    unsubscribeMessage();
    unsubscribeOpened();
  };
}
