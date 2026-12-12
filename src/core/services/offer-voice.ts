/**
 * Reads a ringing offer out loud: pickup, delivery and earning, in the
 * driver's language, twice. The siren keeps going underneath at a low volume
 * while the voice speaks, and comes back to full once it is done.
 *
 *   offer rings → siren low → voice ×2 → siren full (until answered)
 *
 * Works in the background too: on duty, the duty location service keeps the
 * app alive behind the lock screen or another app, and the job store rings
 * (siren + voice) from there. A closed app is woken by the push and rings
 * for one pass of the clip from the headless handler (notification-manager).
 * Either way the offer notification carries a "Mute" button that silences
 * siren and voice together.
 *
 * expo-speech is a native module. It is required lazily so a phone still on
 * an APK built before it was added just rings, without a voice, instead of
 * crashing at import.
 */
import type * as SpeechModule from 'expo-speech';

import { TABLES, useLanguageStore, type Language } from '@/core/i18n/language';
import { addressTitle } from '@/core/utils/maps';
import type { JobOffer } from '@/types/job';
import type { Address } from '@/types/trip';
import { Siren } from './siren';

/** How many times the whole message is read. */
const REPEATS = 2;
/** The pause between the two readings. */
const GAP_MS = 800;
/** A touch slower than normal: a noisy cab, and names the driver may not know. */
const RATE = 0.9;

/** The voice locale for each app language. */
const LOCALE: Record<Language, string> = { en: 'en-IN', hi: 'hi-IN', gu: 'gu-IN' };

let speech: typeof SpeechModule | null | undefined;
function getSpeech(): typeof SpeechModule | null {
  if (speech === undefined) {
    try {
      speech = require('expo-speech') as typeof SpeechModule;
    } catch (e) {
      if (__DEV__) console.log('offer voice unavailable (old APK?):', e);
      speech = null;
    }
  }
  return speech;
}

/** Language prefixes ("gu", "hi", "en") this phone has a TTS voice for. */
let installed: Promise<Set<string>> | null = null;
function installedLanguages(): Promise<Set<string>> {
  if (!installed) {
    installed = (async () => {
      const s = getSpeech();
      if (!s) return new Set<string>();
      try {
        const voices = await s.getAvailableVoicesAsync();
        return new Set(voices.map((v) => v.language.toLowerCase().split(/[-_]/)[0]));
      } catch {
        // Unknown: let the engine try the language it was asked for.
        return new Set<string>(['en', 'hi', 'gu']);
      }
    })();
  }
  return installed;
}

/**
 * The driver's language if the phone can speak it, else the nearest it can.
 * Many phones ship Hindi but not Gujarati; a Gujarati sentence handed to a
 * voice that cannot read the script is silence or noise, so it is the Hindi
 * sentence that gets read instead.
 */
async function voiceLanguage(): Promise<Language> {
  const wanted = useLanguageStore.getState().language;
  const have = await installedLanguages();
  if (have.size === 0 || have.has(wanted)) return wanted;
  if (wanted === 'gu' && have.has('hi')) return 'hi';
  return have.has('en') ? 'en' : wanted;
}

/** "Alvie Granito LLP, Morbi" — the name, plus the city when the name lacks it. */
function placeName(address?: Address | null): string {
  const title = addressTitle(address);
  const city = address?.city?.trim() ?? '';
  if (!title) return city;
  if (!city || title.toLowerCase().includes(city.toLowerCase())) return title;
  return `${title}, ${city}`;
}

function messageFor(offer: JobOffer, language: Language): string {
  const t = TABLES[language];
  let text = t.offerVoice
    .replace('{pickup}', placeName(offer.pickupAddress) || t.offerPickup)
    .replace('{drop}', placeName(offer.deliveryAddress) || t.offerDrop);
  if (offer.payout != null) {
    // Plain digits: the voice reads "700" as a number in every language, and
    // "₹" or a thousands comma would be read out or split the number.
    text += ` ${t.offerVoiceEarning.replace('{amount}', String(Math.round(offer.payout)))}`;
  }
  return text;
}

/** The offer being read now, as id + payout (a raised fare is news again). */
let currentKey: string | null = null;
/** Offers already read out in full; not repeated when the card comes back. */
const finished = new Set<string>();
/**
 * How many times each offer's reading has been started. A reading cut short
 * (the app going to the background on an old build, an offer list that
 * flickers) is started again once, not every time — on 2026-11-30 a flapping
 * list restarted it every 5 s and kept the siren low the whole time.
 */
const attempts = new Map<string, number>();
const MAX_ATTEMPTS = 2;
/** Bumped to cancel a reading in progress, including its pending repeat. */
let run = 0;
let gapTimer: ReturnType<typeof setTimeout> | null = null;

const keyOf = (offer: JobOffer) => `${offer.id}:${offer.payout ?? ''}`;

/** Callers waiting for the current reading to end (see whenIdle). */
let idleWaiters: (() => void)[] = [];
function notifyIdle(): void {
  const waiters = idleWaiters;
  idleWaiters = [];
  waiters.forEach((w) => w());
}

function halt(): void {
  run++;
  currentKey = null;
  notifyIdle();
  if (gapTimer) clearTimeout(gapTimer);
  gapTimer = null;
  try {
    void getSpeech()?.stop();
  } catch {
    // Nothing to stop.
  }
}

export const OfferVoice = {
  /** Looks the installed voices up ahead of the first offer. */
  prepare(): void {
    void installedLanguages();
  },

  /**
   * Reads this offer out, unless it is already being read or has been read
   * in full. Called every time the siren is (re)started for the offer facing
   * the driver.
   */
  announce(offer: JobOffer): void {
    const key = keyOf(offer);
    if (key === currentKey || finished.has(key)) return;
    if ((attempts.get(key) ?? 0) >= MAX_ATTEMPTS) return;
    const s = getSpeech();
    if (!s) return;
    attempts.set(key, (attempts.get(key) ?? 0) + 1);
    if (attempts.size > 50) attempts.delete(attempts.keys().next().value as string);

    halt();
    currentKey = key;
    const mine = run;
    Siren.setDucked(true);

    const done = () => {
      if (mine !== run) return;
      finished.add(key);
      if (finished.size > 50) finished.delete(finished.values().next().value as string);
      currentKey = null;
      Siren.setDucked(false);
      notifyIdle();
    };

    void (async () => {
      const language = await voiceLanguage();
      if (mine !== run) return;
      const text = messageFor(offer, language);
      if (__DEV__) console.log(`offer voice (${language}):`, text);

      const speakTimes = (left: number) => {
        if (mine !== run) return;
        s.speak(text, {
          language: LOCALE[language],
          rate: RATE,
          onDone: () => {
            if (mine !== run) return;
            if (left > 1) {
              gapTimer = setTimeout(() => speakTimes(left - 1), GAP_MS);
            } else {
              done();
            }
          },
          // An engine error must not leave the siren stuck at low volume.
          onError: () => done(),
        });
      };
      speakTimes(REPEATS);
    })();
  },

  /** The place names for the offer notification, the same ones the voice reads. */
  placeNames(offer: JobOffer): { pickup: string; drop: string } {
    return { pickup: placeName(offer.pickupAddress), drop: placeName(offer.deliveryAddress) };
  },

  /** Resolves once nothing is being read (at once if nothing is). */
  whenIdle(): Promise<void> {
    if (currentKey === null) return Promise.resolve();
    return new Promise((resolve) => idleWaiters.push(resolve));
  },

  /** Never read this offer again (the driver muted it). */
  markDone(offer: JobOffer): void {
    finished.add(keyOf(offer));
  },

  /** Stops speaking at once. The siren's own stop() calls this. */
  stop(): void {
    halt();
  },
} as const;

/** Trip ids whose cancel has been read out, so two listeners read it once. */
const cancelsRead = new Set<string>();
/** Longest a cancel announcement may keep a headless run waiting. */
const CANCEL_MAX_MS = 25_000;

/**
 * Reads out that a trip the driver held was cancelled - by the customer
 * (naming them) or by the admin - twice, in the driver's language.
 *
 * Driven by the 'trip-cancelled-by-customer' / 'trip-cancelled-by-admin'
 * pushes (notification-manager), so it works in the foreground, behind the
 * lock screen, and from a closed app's headless run. Resolves once it has
 * been read (or after CANCEL_MAX_MS), so a headless run can wait for it.
 */
export function announceTripCancel(data: Record<string, any>): Promise<void> {
  const tripId = String(data.tripId ?? '');
  const key = `${tripId}:${data.type ?? ''}`;
  if (!tripId || cancelsRead.has(key)) return Promise.resolve();
  cancelsRead.add(key);
  if (cancelsRead.size > 50) cancelsRead.delete(cancelsRead.values().next().value as string);
  const s = getSpeech();
  if (!s) return Promise.resolve();

  return new Promise<void>((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(cap);
      resolve();
    };
    const cap = setTimeout(finish, CANCEL_MAX_MS);

    void (async () => {
      const language = await voiceLanguage();
      const t = TABLES[language];
      const trip = String(data.driverTripNumber ?? '').trim();
      const name = String(data.customerName ?? '').trim();
      const byCustomer = data.type === 'trip-cancelled-by-customer' || data.cancelledBy === 'customer';
      const baseText = (
        byCustomer
          ? name
            ? t.tripCancelVoiceCustomer.replace('{name}', name)
            : t.tripCancelVoiceCustomerNoName
          : t.tripCancelVoiceAdmin
      ).replace('{trip}', trip);
      // Paid for the wasted trip: say how much went into the wallet instead
      // of "no charge".
      const paid = Number(data.paidOnCancel ?? 0);
      const paidLine = t.tripCancelVoicePaid.replace('{amount}', String(paid));
      const text =
        paid <= 0
          ? baseText
          : byCustomer
            ? // The customer's line ends "no charge to you": say the pay instead.
              `${baseText.replace(/[^.।]*[.।]\s*$/, '').trim()} ${paidLine}`
            : `${baseText} ${paidLine}`;
      if (__DEV__) console.log(`trip cancel voice (${language}):`, text);

      const speakTimes = (left: number) => {
        s.speak(text, {
          language: LOCALE[language],
          rate: RATE,
          onDone: () => {
            if (left > 1) setTimeout(() => speakTimes(left - 1), GAP_MS);
            else finish();
          },
          onError: () => finish(),
        });
      };
      speakTimes(REPEATS);
    })().catch(() => finish());
  });
}

// Whatever silences the siren — accept, reject, taken, expired, the guard —
// silences the voice in the same moment.
Siren.setStopListener(() => OfferVoice.stop());
