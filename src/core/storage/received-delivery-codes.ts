import { createMMKV } from 'react-native-mmkv';
import { create } from 'zustand';

/**
 * Delivery codes the customer or the office sent this driver (the
 * `delivery-code` push), kept per trip once the driver taps OK / Copy code /
 * Open trip on the code popup. The Delivered sheet of that trip then opens
 * with the code already in its box, so the driver does not type it.
 *
 * Kept in MMKV so a code that came in earlier still fills the box after the
 * app was closed. Separate instance: logout wipes the main store, and the
 * codes belong to the trips, not the session. The server still checks the
 * code, so a stale one is only a wrong guess the driver can correct.
 */
const storage = createMMKV({ id: 'bst-driver-delivery-codes' });
const KEY = 'byTrip';
const MAX = 20;
const KEEP_MS = 3 * 24 * 60 * 60 * 1000;

type Entry = { code: string; at: number };

function readAll(): Record<string, Entry> {
  const s = storage.getString(KEY);
  if (s == null) return {};
  try {
    const all = JSON.parse(s);
    return all && typeof all === 'object' ? all : {};
  } catch {
    return {};
  }
}

/** Last code saved this session, so an open Delivered sheet fills at once. */
export const useReceivedDeliveryCode = create<{ last: (Entry & { tripId: string }) | null }>(() => ({
  last: null,
}));

export const ReceivedDeliveryCodes = {
  /** The code sent for this trip, if it is recent enough to still be useful. */
  forTrip(tripId: string): string | undefined {
    const e = readAll()[tripId];
    if (!e || !/^\d{6}$/.test(e.code) || Date.now() - e.at > KEEP_MS) return undefined;
    return e.code;
  },

  remember(tripId: string | undefined, code: string): void {
    if (!tripId || !/^\d{6}$/.test(code)) return;
    const now = Date.now();
    const kept = Object.entries(readAll())
      .filter(([id, e]) => id !== tripId && now - e.at <= KEEP_MS)
      .sort((a, b) => b[1].at - a[1].at)
      .slice(0, MAX - 1);
    storage.set(KEY, JSON.stringify(Object.fromEntries([[tripId, { code, at: now }], ...kept])));
    useReceivedDeliveryCode.setState({ last: { tripId, code, at: now } });
  },
};
