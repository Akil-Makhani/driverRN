/**
 * The incoming-order alarm: a looping two-tone alert plus vibration.
 *
 * This covers the app-in-foreground case only, and that is deliberate. When the
 * app is backgrounded or killed there is no JS running to call `start()`, so the
 * alert has to come from the OS instead — which is why the `order_offers`
 * notification channel in `notification-manager.ts` is configured with the same
 * sound file and MAX importance. Between them the driver hears the same thing
 * whether the app was open or not:
 *
 *   foreground → this module
 *   background / killed → the FCM notification on the order_offers channel
 *
 * Both are stopped by the same `stop()` once the offer is answered, so a driver
 * who accepts from the notification does not walk around with a ringing phone.
 *
 * ── Why stop() throws the player away (2026-11-30) ──────────────────────────
 * expo-audio (57.0.x, Android) pauses every playing player itself when the app
 * goes to the background or loses audio focus, marks it `isPaused`, and PLAYS
 * IT AGAIN when the app comes back or focus returns. An explicit `pause()` does
 * not clear that mark. So: siren ringing → phone locked or a call/notification
 * takes focus → the order is taken or expires and we "stop" → the driver opens
 * the app → the native side resumes the siren on a dashboard with no order,
 * and our own `isPlaying` flag (already false) made every later stop() a
 * no-op. It rang until the app was killed.
 *
 * A released player is gone from the native module's list, so nothing can
 * resume it. Each stop() therefore pauses AND releases the player and warms a
 * fresh idle one for the next offer; and stop() never trusts a JS flag to
 * decide whether there is anything to silence.
 */
import {
  createAudioPlayer,
  setAudioModeAsync,
  type AudioPlayer,
} from 'expo-audio';
import { Vibration } from 'react-native';

const SIREN_SOURCE = require('../../../assets/sounds/new_order_siren.wav');

/**
 * Buzz, pause, repeat — deliberately in step with the audio's beep/gap so the
 * two read as one alert. The leading 0 means "start vibrating immediately".
 */
const VIBRATION_PATTERN = [0, 700, 500];

/**
 * While ringing, how often the alarm asks whether it should still be ringing.
 * Every way out of an offer already calls stop(); this is the net under them,
 * so a missed path costs at most a couple of seconds of siren, not minutes.
 */
const GUARD_INTERVAL_MS = 2000;

/**
 * The longest one ring may last, whatever else happens. The server's siren
 * time per driver is 5 minutes (SIREN_SECONDS in bst-api); past that the card
 * has stepped aside on its own, so anything still ringing is a bug.
 */
const MAX_RING_MS = 5 * 60 * 1000 + 15_000;

/**
 * How loud the siren plays under the spoken offer (pickup, drop, earning):
 * still there, so the driver knows it is an order, but low enough that the
 * voice is what they hear. Back to full when the voice is done.
 */
const DUCKED_VOLUME = 0.15;
const FULL_VOLUME = 1;

/**
 * Created ahead of time, then thrown away after every ring. Building a player
 * costs a native round trip and a file decode; paying that at the moment an
 * offer lands would delay the alert by exactly as long as the driver has to
 * react — so the next one is built as soon as the last is released.
 */
let player: AudioPlayer | null = null;
/** What the app last asked for. The native player's own state is not trusted. */
let wanted = false;
/**
 * Bumped by every start() and stop(). start() awaits the audio mode before it
 * plays; a stop() landing in that gap (an offer settled the instant it arrived,
 * the app going to the background) used to be overtaken by the play() that
 * followed it, leaving a siren nobody would stop.
 */
let generation = 0;
/**
 * Whether the current player has ever been told to play. Only such a player
 * can be revived by the native side, so only it needs replacing on stop();
 * the many stop() calls while nothing rang leave the idle player alone.
 */
let played = false;
/** Whether the voice is speaking over the siren right now. */
let ducked = false;
/**
 * Whether the clip repeats. The app's own ring loops until the offer is
 * answered; a ring started from a closed app (headless push handler) plays
 * the clip once, about 29 s, because nothing may be left to stop a loop.
 */
let loopWanted = true;
let guardTimer: ReturnType<typeof setInterval> | null = null;
let ringStartedAt = 0;
/** Told whenever the siren stops, so the spoken offer stops with it. */
let stopListener: (() => void) | null = null;
/**
 * Set while a closed-app ring (notification-manager) owns the siren. The job
 * store's guard does not know that offer yet — when the driver taps the
 * notification the app starts with an empty store, and the guard used to stop
 * the siren within two seconds of the tap.
 */
let externalHold = false;
/** Says whether an offer is still facing the driver. Set by the job store. */
let shouldRing: (() => boolean) | null = null;

function getPlayer(): AudioPlayer {
  if (!player) {
    player = createAudioPlayer(SIREN_SOURCE);
    player.loop = loopWanted;
    player.volume = ducked ? DUCKED_VOLUME : FULL_VOLUME;
  }
  return player;
}

/** Silences and frees the current player so the native side cannot revive it. */
function destroyPlayer(): void {
  const p = player;
  player = null;
  played = false;
  if (!p) return;
  try {
    p.pause();
  } catch (e) {
    if (__DEV__) console.log('siren pause failed:', e);
  }
  try {
    // Out of the module's list first (that list is what it resumes from),
    // then the ExoPlayer itself is released, which stops any sound for good.
    p.remove();
  } catch (e) {
    if (__DEV__) console.log('siren remove failed:', e);
  }
  try {
    p.release();
  } catch (e) {
    if (__DEV__) console.log('siren release failed:', e);
  }
}

function stopGuard(): void {
  if (guardTimer) clearInterval(guardTimer);
  guardTimer = null;
}

function startGuard(): void {
  stopGuard();
  ringStartedAt = Date.now();
  guardTimer = setInterval(() => {
    const tooLong = Date.now() - ringStartedAt > MAX_RING_MS;
    let stillWanted = true;
    try {
      stillWanted = externalHold || (shouldRing ? shouldRing() : true);
    } catch {
      stillWanted = false;
    }
    if (tooLong || !stillWanted) {
      if (__DEV__) console.log(`siren guard stopped it (${tooLong ? 'too long' : 'no offer facing'})`);
      void Siren.stop();
    }
  }, GUARD_INTERVAL_MS);
}

export const Siren = {
  /**
   * Warms the player up. Called once the driver goes on duty, so the first
   * offer of the shift rings as fast as the tenth.
   */
  prepare(): void {
    try {
      getPlayer();
    } catch (e) {
      if (__DEV__) console.log('siren prepare failed:', e);
    }
  },

  /**
   * Tells the alarm how to check, on its own, that it should still be ringing
   * (see GUARD_INTERVAL_MS). The job store passes "an offer is facing the
   * driver and the app is in the foreground".
   */
  setGuard(check: (() => boolean) | null): void {
    shouldRing = check;
  },

  /**
   * Lowers the siren while the offer is read out, and raises it back after.
   * Remembered across start(), so a duck asked for before the player is
   * playing still applies when it does.
   */
  setDucked(value: boolean): void {
    ducked = value;
    try {
      if (player) player.volume = value ? DUCKED_VOLUME : FULL_VOLUME;
    } catch (e) {
      if (__DEV__) console.log('siren volume failed:', e);
    }
  },

  /** See `externalHold`. The 5-minute cap still applies while held. */
  setHold(value: boolean): void {
    externalHold = value;
  },

  /** Called on every stop()/release(); the offer voice uses it to fall silent too. */
  setStopListener(listener: (() => void) | null): void {
    stopListener = listener;
  },

  /**
   * Starts the alarm. Idempotent — a second offer does not double it up.
   *
   * `loop: false` is the closed-app ring (one pass of the clip). When the app
   * then opens and its own ring asks for a loop, the same sound carries on
   * looping instead of stopping and starting over — so tapping the
   * notification never silences the siren.
   */
  async start(opts: { loop?: boolean } = {}): Promise<void> {
    const loop = opts.loop ?? true;
    if (wanted) {
      if (loop && !loopWanted) {
        loopWanted = true;
        try {
          const p = getPlayer();
          p.loop = true;
          // The single pass may already have run out.
          if (!p.playing) {
            played = true;
            await p.seekTo(0);
            if (wanted) p.play();
          }
        } catch (e) {
          if (__DEV__) console.log('siren loop upgrade failed:', e);
        }
      }
      return;
    }
    wanted = true;
    loopWanted = loop;
    const mine = ++generation;
    startGuard();

    // Vibration is not a fallback for the audio, it is the other half of it:
    // in a loaded truck cab the phone is often heard through the seat, not the
    // ear. It runs even if the audio path below throws.
    Vibration.vibrate(VIBRATION_PATTERN, true);

    try {
      // An order alert is worth overriding the silent switch and interrupting
      // whatever the driver is listening to: a driver who misses it loses the
      // job. This is the one sound in the app that takes that liberty.
      await setAudioModeAsync({
        playsInSilentMode: true,
        interruptionMode: 'doNotMix',
        // It rings behind the lock screen and other apps too (on duty the app
        // stays alive there), so the native side must not pause it on its way
        // to the background. Stopping is the job store's call alone.
        shouldPlayInBackground: true,
      });
      // Stopped (or restarted) while the audio mode was being set.
      if (mine !== generation || !wanted) return;

      const p = getPlayer();
      p.loop = loopWanted;
      // Rewind explicitly. A player left parked at the end of the clip would
      // otherwise "play" silence until the loop wrapped.
      await p.seekTo(0);
      if (mine !== generation || !wanted) return;
      played = true;
      p.volume = ducked ? DUCKED_VOLUME : FULL_VOLUME;
      p.play();
    } catch (e) {
      if (__DEV__) console.log('siren start failed:', e);
    }
  },

  /**
   * Stops the alarm and hands audio focus back. Safe to call when idle, and
   * always does the work: it never asks a flag whether something is playing.
   */
  async stop(): Promise<void> {
    const wasWanted = wanted;
    wanted = false;
    ducked = false;
    generation++;
    stopGuard();
    Vibration.cancel();
    try {
      stopListener?.();
    } catch {
      // The voice failing to stop must not keep the siren going.
    }
    if (played) {
      destroyPlayer();
      // Ready for the next offer, idle — an idle player is never resumed.
      Siren.prepare();
    }

    if (!wasWanted) return;
    try {
      // Release the exclusive focus taken in start(), so the driver's music or
      // navigation voice resumes instead of staying ducked for the whole trip.
      await setAudioModeAsync({ interruptionMode: 'mixWithOthers' });
    } catch (e) {
      if (__DEV__) console.log('siren stop failed:', e);
    }
  },

  /** Frees the native player. Logout / duty off. */
  release(): void {
    wanted = false;
    ducked = false;
    generation++;
    stopGuard();
    Vibration.cancel();
    try {
      stopListener?.();
    } catch {
      // Ignored, as in stop().
    }
    destroyPlayer();
  },
} as const;
