/**
 * The broadcast dispatch state machine.
 *
 * One order is offered to every on-duty driver at once and exactly one of them
 * gets it, so almost everything here is about a race the app cannot win by
 * being clever — only the server's atomic write decides. The rules that fall
 * out of that, and that the rest of this file exists to enforce:
 *
 *  1. An offer may arrive twice (socket *and* FCM). De-duplicate by id.
 *  2. Once accept is in flight, nothing but its own response may resolve that
 *     offer — a `job:taken` broadcast that races our own accept is very often
 *     the news that *we* won.
 *  3. The countdown is UI only. The server rejects a late accept regardless of
 *     what the phone's clock believed, so expiry here never has to be exact.
 *  4. Offers are shown one at a time. A driver choosing between two overlapping
 *     offers at a junction is a safety problem, not a feature.
 */
import { router } from 'expo-router';
import { AppState } from 'react-native';
import { create } from 'zustand';

import { JobRepository } from '@/core/services/job-repository';
import { NotificationManager } from '@/core/services/notification-manager';
import { useDashboardStore } from '@/features/dashboard/dashboard-store';
import { OfferVoice } from '@/core/services/offer-voice';
import { Siren } from '@/core/services/siren';
import { DispatchSocket, SocketEvent } from '@/core/realtime/socket';
import { isSuccess } from '@/types/api';
import {
  acceptSeconds,
  type JobOffer,
  type JobOutcome,
  parseJobOffer,
  remainingSeconds,
} from '@/types/job';

/** How long the "another driver took it" line stays up before clearing. */
const OUTCOME_BANNER_MS = 2600;

export interface JobOutcomeNotice {
  offer: JobOffer;
  outcome: JobOutcome;
  message?: string;
}

export interface OfferCheerState {
  kind: 'accepted' | 'rejected';
  offer: JobOffer;
}

interface JobState {
  /** Open offers, oldest first. Only `offers[0]` is ever on screen. */
  offers: JobOffer[];
  /**
   * Absolute epoch-ms deadline per offer id, fixed when the offer is enqueued.
   * Storing the deadline rather than a remaining-seconds countdown means the
   * clock stays correct across a re-render, a backgrounded app, or a dropped
   * interval tick — the UI can always recompute it from `Date.now()`.
   */
  deadlines: Record<string, number>;
  /** The offer whose accept is in flight. Blocks rules 2 and 4 above. */
  acceptingId: string | null;
  /**
   * Offers the driver has pushed aside by tapping outside the card.
   *
   * Deliberately NOT the same as declining. The offer stays live and keeps its
   * countdown; it simply stops taking over the screen and moves to a strip on
   * the dashboard, so a driver who is mid-conversation or mid-turn can come
   * back to it. Declining is a separate, explicit tap that tells the server.
   */
  minimisedIds: string[];
  /** The one-line result shown as an offer leaves the screen. */
  notice: JobOutcomeNotice | null;
  /**
   * The driver's own answer, cheered: a celebration after an accept that won,
   * a word of encouragement after a decline (see OfferCheer).
   */
  cheer: OfferCheerState | null;

  receive: (raw: unknown) => void;
  /** Re-decides whether the siren rings; for changes outside the store, like the app state. */
  refreshSiren: () => void;
  /** Pushes the card aside without answering it. */
  minimise: (jobId: string) => void;
  /** Brings a pushed-aside offer back to the front. */
  restore: (jobId: string) => void;
  /**
   * The notification's "Mute" button: silences the siren and the voice for
   * the offer ringing now. The offer stays open (dashboard strip, and the
   * notification without the button) for the driver to answer.
   */
  muteRinging: () => void;
  accept: (jobId: string) => Promise<void>;
  reject: (jobId: string) => Promise<void>;
  expire: (jobId: string) => void;
  /** Expires every offer whose time is up, minimised ones included. */
  expireDue: () => void;
  settle: (jobId: string, outcome: JobOutcome) => void;
  dismissNotice: () => void;
  dismissCheer: () => void;
  syncOpenJobs: () => Promise<void>;
  clearAll: () => void;
}

let noticeTimer: ReturnType<typeof setTimeout> | null = null;
/** syncOpenJobs runs one at a time; see the poll in startJobListener. */
let syncInFlight = false;
/**
 * How often the held offers are re-checked against the server.
 *
 * `job:taken` and `job:cancelled` reach a phone by socket and by push, and on
 * a weak network both can be late or lost. A phone that missed them kept
 * ringing for an order another driver had already taken; when that driver
 * then cancelled and the order went out again as a new offer, the slow phone
 * went on showing the first one in front of it. Asking the server while an
 * offer is held clears both within a few seconds of any answer getting
 * through.
 */
const OFFER_RECHECK_MS = 5000;
/** Unsubscribers for the socket listeners; set by `startJobListener`. */
let unsubscribers: (() => void)[] = [];

export const useJobStore = create<JobState>((set, get) => {
  /**
   * The alarm follows the state rather than being switched on and off at each
   * call site — with offers arriving from three directions (socket, push,
   * resync) and leaving from five, hand-managing it would guarantee a stuck
   * siren eventually. It rings while an unanswered offer is on screen.
   */
  const shouldRing = (): boolean => {
    const { offers, acceptingId, minimisedIds, deadlines } = get();
    const now = Date.now();
    // Only an offer actually facing the driver rings. A minimised one has been
    // seen and pushed aside; carrying on ringing for it would be nagging, and
    // the driver would just turn the phone down and miss the next one too.
    // One past its deadline is over even if its expiry timer has not run yet.
    const facing = offers.some(
      (o) => !minimisedIds.includes(o.id) && (deadlines[o.id] ?? 0) > now,
    );
    // Rings in the background too. On duty the location service keeps this
    // process alive behind the lock screen and other apps, so the app plays
    // the siren and the voice itself, and swaps the push's own notification
    // (whose channel siren would play over ours) for one with a mute button.
    return facing && acceptingId === null;
  };

  /** The offer facing the driver, if any. */
  const facingOffer = (): JobOffer | undefined => {
    const { offers, minimisedIds } = get();
    return offers.find((o) => !minimisedIds.includes(o.id));
  };

  /** Which offer the app's own notification is showing, so it is posted once. */
  let liveNoticeFor: string | null = null;
  let pushedSweep: ReturnType<typeof setTimeout> | null = null;

  /** Out of the foreground: our notification up, the push's siren down. */
  const showLiveNotice = (offer: JobOffer): void => {
    if (liveNoticeFor !== offer.id) {
      liveNoticeFor = offer.id;
      const { pickup, drop } = OfferVoice.placeNames(offer);
      void NotificationManager.showLiveOffer({ id: offer.id, pickup, drop, payout: offer.payout });
    }
    void NotificationManager.dismissPushedOfferNotifications();
    // The push's notification can be posted a moment after the app hears of
    // the offer (socket first, or FCM shows it after handing it over); sweep
    // once more so its channel siren does not ring over ours.
    if (pushedSweep) clearTimeout(pushedSweep);
    pushedSweep = setTimeout(() => {
      pushedSweep = null;
      if (liveNoticeFor) void NotificationManager.dismissPushedOfferNotifications();
    }, 1500);
  };

  const hideLiveNotice = (): void => {
    if (pushedSweep) clearTimeout(pushedSweep);
    pushedSweep = null;
    if (liveNoticeFor === null) return;
    liveNoticeFor = null;
    void NotificationManager.hideLiveOffer();
  };

  const syncSiren = (): void => {
    const facing = facingOffer();
    if (shouldRing() && facing) {
      // Read the facing offer out over the lowered siren (pickup, drop,
      // earning, twice). Does nothing if it is already being or was read.
      // Before start(), so the siren starts low instead of dipping after a
      // few seconds at full volume.
      OfferVoice.announce(facing);
      void Siren.start();
      if (AppState.currentState === 'active') hideLiveNotice();
      else showLiveNotice(facing);
    } else {
      void Siren.stop();
      hideLiveNotice();
    }
  };

  // The siren re-checks this on its own every couple of seconds while it
  // rings, so a way out of an offer that forgot to call syncSiren cannot
  // leave the phone ringing for an order that is gone.
  Siren.setGuard(shouldRing);

  /** Removes an offer from the queue and forgets its deadline. */
  const drop = (jobId: string): void => {
    const { offers, deadlines, minimisedIds } = get();
    const { [jobId]: _removed, ...rest } = deadlines;
    set({
      offers: offers.filter((o) => o.id !== jobId),
      deadlines: rest,
      minimisedIds: minimisedIds.filter((id) => id !== jobId),
    });
  };

  /** Whether the driver has looked at this offer: facing them, or minimised. */
  const wasSeen = (jobId: string): boolean => {
    const { offers, minimisedIds } = get();
    return (
      minimisedIds.includes(jobId) ||
      offers.find((o) => !minimisedIds.includes(o.id))?.id === jobId
    );
  };

  const showNotice = (notice: JobOutcomeNotice): void => {
    if (noticeTimer) clearTimeout(noticeTimer);
    set({ notice });
    noticeTimer = setTimeout(() => {
      noticeTimer = null;
      set({ notice: null });
    }, OUTCOME_BANNER_MS);
  };

  return {
    offers: [],
    deadlines: {},
    acceptingId: null,
    minimisedIds: [],
    notice: null,
    cheer: null,

    receive(raw) {
      const offer = parseJobOffer(
        // FCM data payloads are string-valued, so an offer that came in over a
        // push arrives as JSON in a string field rather than as an object.
        typeof raw === 'string' ? safeParse(raw) : raw,
      );
      if (!offer.id) return;

      const { offers, deadlines, minimisedIds } = get();
      // Rule 1. Also covers the resync re-delivering what we already hold -
      // except a tempo order whose customer raised the fare: the server
      // offers it again at a higher pay, and that one replaces the card,
      // back in front and ringing.
      const held = offers.find((o) => o.id === offer.id);
      if (held && !((offer.payout ?? 0) > (held.payout ?? 0))) return;
      if (held && get().acceptingId === offer.id) return;

      const siren = remainingSeconds(offer);
      const open = acceptSeconds(offer);
      // Its time is already up: nothing to ring for or show.
      if (open <= 0) return;
      set({
        offers: held ? offers.map((o) => (o.id === offer.id ? offer : o)) : [...offers, offer],
        minimisedIds: held ? minimisedIds.filter((id) => id !== offer.id) : minimisedIds,
        deadlines: {
          ...deadlines,
          [offer.id]: Date.now() + open * 1000,
        },
      });
      syncSiren();

      // The overlay's countdown only expires the offer facing the driver. One
      // pushed aside to the dashboard strip has no countdown watching it, so
      // it sat there at 0s — and tapping it brought it back ringing for an
      // order nobody can take. The deadline is re-read when this fires, so a
      // raised-fare replacement's later deadline is not cut short by it.
      setTimeout(() => get().expireDue(), open * 1000);

      // A ring offer outlives its siren: the order is now ringing further out,
      // but this driver can still take it. Once their siren time is up the card
      // steps aside to the pending strip, silent, until the offer closes.
      if (open > siren) {
        setTimeout(() => {
          const { offers: now, acceptingId } = get();
          if (now.some((o) => o.id === offer.id) && acceptingId !== offer.id) {
            get().minimise(offer.id);
          }
        }, siren * 1000);
      }
    },

    refreshSiren: syncSiren,

    minimise(jobId) {
      const { minimisedIds } = get();
      if (minimisedIds.includes(jobId)) return;
      set({ minimisedIds: [...minimisedIds, jobId] });
      syncSiren();
    },

    muteRinging() {
      const facing = facingOffer();
      if (!facing) return;
      OfferVoice.markDone(facing);
      get().minimise(facing.id);
      if (AppState.currentState !== 'active') {
        const { pickup, drop } = OfferVoice.placeNames(facing);
        void NotificationManager.showLiveOffer(
          { id: facing.id, pickup, drop, payout: facing.payout },
          { muted: true },
        );
      }
    },

    restore(jobId) {
      // A tap that lands as the countdown hits zero must not bring back, and
      // ring for, an offer that is already over.
      if ((get().deadlines[jobId] ?? 0) <= Date.now()) {
        get().expire(jobId);
        return;
      }
      set({ minimisedIds: get().minimisedIds.filter((id) => id !== jobId) });
      syncSiren();
    },

    async accept(jobId) {
      // Guard re-entry: the accept button is big and drivers are in a hurry.
      if (get().acceptingId) return;
      set({ acceptingId: jobId });
      // Stop the noise the instant the driver responds, not when the server
      // answers — otherwise it keeps ringing through the whole round trip.
      void Siren.stop();

      const result = await JobRepository.accept(jobId);
      const offer = get().offers.find((o) => o.id === jobId);

      set({ acceptingId: null });
      drop(jobId);

      if (result.won) {
        // The trip list is the driver's home screen and it is now stale by one
        // trip. Refresh before navigating so returning from the detail screen
        // does not show a dashboard missing the job just won.
        void useDashboardStore.getState().getTrips();

        const tripId = result.tripId ?? offer?.tripId;
        if (tripId) router.push(`/trip/${tripId}`);
        if (offer) set({ cheer: { kind: 'accepted', offer } });
      } else if (offer) {
        showNotice({ offer, outcome: result.outcome, message: result.message });
      }

      syncSiren();
    },

    async reject(jobId) {
      const offer = get().offers.find((o) => o.id === jobId);
      drop(jobId);
      syncSiren();
      // Encouragement for the next one - unless another offer is already on
      // screen, which is the better answer to "what next".
      const { offers, minimisedIds } = get();
      if (offer && !offers.some((o) => !minimisedIds.includes(o.id))) {
        set({ cheer: { kind: 'rejected', offer } });
      }
      await JobRepository.reject(jobId);
    },

    expire(jobId) {
      const offer = get().offers.find((o) => o.id === jobId);
      // Rule 2: an accept in flight outranks the countdown. The tap landed in
      // time even if the response has not come back yet.
      if (!offer || get().acceptingId === jobId) return;
      // Only the offer the driver was looking at gets the "expired" line; one
      // that runs out on the dashboard strip just leaves it.
      const { offers, minimisedIds } = get();
      const wasOnScreen = offers.find((o) => !minimisedIds.includes(o.id))?.id === jobId;
      drop(jobId);
      if (wasOnScreen) showNotice({ offer, outcome: 'expired' });
      // Nothing left to ring for: take the offer notification out of the tray
      // too, so its siren cannot carry on behind a closed or locked app.
      if (get().offers.length === 0) void NotificationManager.dismissOfferNotifications();
      syncSiren();
    },

    expireDue() {
      const { offers, deadlines } = get();
      const now = Date.now();
      offers
        .filter((o) => (deadlines[o.id] ?? 0) <= now)
        .forEach((o) => get().expire(o.id));
    },

    settle(jobId, outcome) {
      // Rule 2 again, and the important case: the server broadcasts `job:taken`
      // to everyone including the winner, so acting on it here while our own
      // accept is still open would tell the driver who just *won* that they
      // lost. Let the HTTP response speak for that offer.
      if (get().acceptingId === jobId) return;

      // The tray notification rings on its own, and the app can be alive
      // behind a locked screen (the duty location service keeps the socket
      // up) without holding this offer in the store — so silence it before
      // the early return below. FCM-posted offers carry no job id the app can
      // read, so this clears every offer notification; a second order
      // overlapping this one is rare and still shows on the dashboard.
      void NotificationManager.dismissOfferNotifications();

      const offer = get().offers.find((o) => o.id === jobId);
      if (!offer) return;

      // Read before dropping. Afterwards this offer is by definition no longer
      // in the queue, so asking then would always answer "no".
      const seen = wasSeen(jobId);

      drop(jobId);
      // Tell the driver about an offer they have seen — on screen, or pushed
      // aside to the dashboard strip, where it used to vanish without a word
      // when an admin deleted the order. One still queued behind another
      // offer being claimed elsewhere is not news.
      if (seen) showNotice({ offer, outcome });
      syncSiren();
    },

    dismissNotice() {
      if (noticeTimer) clearTimeout(noticeTimer);
      noticeTimer = null;
      set({ notice: null });
    },

    dismissCheer() {
      set({ cheer: null });
    },

    async syncOpenJobs() {
      // On a slow network one request can outlast the poll interval.
      if (syncInFlight) return;
      syncInFlight = true;
      try {
        // Only offers already held when the request went out can be judged
        // stale by its answer; one that arrives meanwhile is newer than it.
        const heldBefore = get().offers.map((o) => o.id);
        const response = await JobRepository.getOpenJobs();
        if (!isSuccess(response)) return;

        // The server lists only offers still open to this driver. Anything we
        // hold that it left out was taken, cancelled or expired while the
        // socket was down or the app asleep — the news never reached us, so
        // the card would sit on the dashboard (and ring on open) for an order
        // nobody can take any more.
        const open = new Set((response.data ?? []).map((o) => o.id));
        const stale = heldBefore.filter((id) => !open.has(id) && id !== get().acceptingId);
        if (stale.length) {
          // The settle that should have explained this never arrived, so say
          // what is known: the order the driver was looking at is gone.
          const seenStale = stale
            .filter(wasSeen)
            .map((id) => get().offers.find((o) => o.id === id))
            .find((o): o is JobOffer => o != null);
          stale.forEach(drop);
          if (seenStale) showNotice({ offer: seenStale, outcome: 'unavailable' });
          void NotificationManager.dismissOfferNotifications();
          syncSiren();
        }

        // Fed through `receive` one by one so de-duplication, deadlines and the
        // siren all behave exactly as they do for a live offer.
        response.data?.forEach((offer) => get().receive(offer));
      } catch (e) {
        if (__DEV__) console.log('syncOpenJobs failed:', e);
      } finally {
        syncInFlight = false;
      }
    },

    clearAll() {
      if (noticeTimer) clearTimeout(noticeTimer);
      noticeTimer = null;
      set({ offers: [], deadlines: {}, acceptingId: null, minimisedIds: [], notice: null, cheer: null });
      void Siren.stop();
    },
  };
});

/** Tolerates a non-JSON string rather than throwing inside a push handler. */
function safeParse(value: string): unknown {
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

/**
 * Binds the store to the socket. Called when the driver goes on duty and torn
 * down when they go off; the returned function unsubscribes.
 */
export function startJobListener(): () => void {
  stopJobListener();

  const store = useJobStore.getState();
  unsubscribers = [
    DispatchSocket.on(SocketEvent.jobNew, (payload) => store.receive(payload)),
    DispatchSocket.on(SocketEvent.jobTaken, (payload) => {
      const jobId = payload?.jobId ?? payload?._id;
      if (jobId) store.settle(String(jobId), 'taken');
    }),
    DispatchSocket.on(SocketEvent.jobCancelled, (payload) => {
      const jobId = payload?.jobId ?? payload?._id;
      if (jobId) store.settle(String(jobId), 'cancelled');
    }),
    // A reconnect means we were deaf for some interval, so re-ask what is open
    // rather than assuming nothing was missed.
    DispatchSocket.onConnectionChange((isConnected) => {
      if (isConnected) void useJobStore.getState().syncOpenJobs();
    }),
    onForegroundChange(),
    recheckWhileHolding(),
  ];

  return stopJobListener;
}

/**
 * Re-asks the server what is still open for as long as any offer is held,
 * so an offer settled while the news was lost does not linger. See
 * OFFER_RECHECK_MS.
 */
function recheckWhileHolding(): () => void {
  let timer: ReturnType<typeof setInterval> | null = null;
  const follow = (holding: boolean) => {
    if (holding && !timer) {
      timer = setInterval(() => void useJobStore.getState().syncOpenJobs(), OFFER_RECHECK_MS);
    } else if (!holding && timer) {
      clearInterval(timer);
      timer = null;
    }
  };
  follow(useJobStore.getState().offers.length > 0);
  const unsubscribe = useJobStore.subscribe((state) => follow(state.offers.length > 0));
  return () => {
    unsubscribe();
    follow(false);
  };
}

/**
 * Hands the alarm between the OS and the app as the app moves in and out of
 * the foreground, so exactly one of them rings at a time.
 */
function onForegroundChange(): () => void {
  const subscription = AppState.addEventListener('change', (state) => {
    // Silence the tray first. The in-app siren is the same sound, and starting
    // it on top of a notification still ringing is the doubling this prevents.
    if (state === 'active') void NotificationManager.dismissOfferNotifications();
    useJobStore.getState().refreshSiren();
  });
  return () => subscription.remove();
}

export function stopJobListener(): void {
  unsubscribers.forEach((off) => off());
  unsubscribers = [];
}
