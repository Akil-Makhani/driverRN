/**
 * GET /driver/subscription — the driver's subscription (bst-api
 * driverSubscription.service.ts). A subscribed driver rings first on every
 * new order out to `firstRingKm`; everyone else rings `headStartMinutes`
 * later. Paid from the wallet here, or to the office, who starts it.
 */
import { type Envelope, list, num, str } from './api';
import { formatTimestamp } from '@/core/utils/date-format';

export interface SubscriptionPeriod {
  id?: string;
  amount: number;
  days: number;
  paidFrom: 'wallet' | 'office' | 'online' | 'autopay';
  startsAt?: string;
  endsAt?: string;
  paidAt?: string;
}

export interface SubscriptionStatus {
  active: boolean;
  /** "7:05 PM 3 Feb 2026" while active. */
  until?: string;
  /** The same moment as ISO, for a date-only label. */
  untilIso?: string;
  daysLeft: number;
  price: number;
  days: number;
  /** False when the office has set no price: no Pay button. */
  onSale: boolean;
  headStartMinutes: number;
  firstRingKm: number;
  /** What the wallet can pay with now (balance less an open withdrawal). */
  available: number;
  canPayFromWallet: boolean;
  /** Cashfree is set up: offer Online payment (UPI / card / net banking). */
  canPayOnline: boolean;
  /** Autopay: the price from the bank every period (UPI AutoPay). */
  autopay?: {
    state: 'off' | 'pending' | 'on';
    available: boolean;
    amount: number;
    days: number;
    /** "7:05 PM 3 Feb 2026": the next bank debit while on. */
    nextChargeAt?: string;
    nextChargeAtIso?: string;
    /** Set when the subscription was cancelled (no more bank debits). */
    cancelledAt?: string;
  };
  /** Only on the answer to a verify: what Cashfree said about that payment. */
  payment?: 'paid' | 'pending' | 'not-paid';
  history: SubscriptionPeriod[];
}

/** POST /driver/subscription/pay-online: the page to open in the browser. */
export interface OnlineCheckout {
  paymentId: string;
  checkoutUrl: string;
  amount: number;
  /** For Cashfree's SDK screen. */
  cashfreeOrderId?: string;
  paymentSessionId?: string;
  environment: 'SANDBOX' | 'PRODUCTION';
}

export type SubscriptionResponse = Envelope<SubscriptionStatus>;

const parsePeriod = (j: any): SubscriptionPeriod => ({
  id: str(j?._id),
  amount: num(j?.amount) ?? 0,
  days: num(j?.days) ?? 0,
  paidFrom:
    j?.paidFrom === 'wallet' || j?.paidFrom === 'online' || j?.paidFrom === 'autopay' ? j.paidFrom : 'office',
  startsAt: formatTimestamp(j?.startsAt),
  endsAt: formatTimestamp(j?.endsAt),
  paidAt: formatTimestamp(j?.createdAt),
});

export const parseSubscriptionResponse = (j: any): SubscriptionResponse => ({
  status: j?.status,
  message: j?.message,
  data: j?.data
    ? {
        active: j.data.active === true,
        until: formatTimestamp(j.data.until),
        untilIso: str(j.data.until ?? undefined) || undefined,
        daysLeft: num(j.data.daysLeft) ?? 0,
        price: num(j.data.price) ?? 0,
        days: num(j.data.days) ?? 30,
        onSale: j.data.onSale === true,
        headStartMinutes: num(j.data.headStartMinutes) ?? 1,
        firstRingKm: num(j.data.firstRingKm) ?? 50,
        available: num(j.data.available) ?? 0,
        canPayFromWallet: j.data.canPayFromWallet === true,
        canPayOnline: j.data.canPayOnline === true,
        ...(j.data.payment ? { payment: j.data.payment } : {}),
        ...(j.data.autopay
          ? {
              autopay: {
                state: j.data.autopay.state === 'on' ? 'on' : j.data.autopay.state === 'pending' ? 'pending' : 'off',
                available: j.data.autopay.available === true,
                amount: num(j.data.autopay.amount) ?? 0,
                days: num(j.data.autopay.days) ?? 30,
                nextChargeAt: formatTimestamp(j.data.autopay.nextChargeAt),
                nextChargeAtIso: str(j.data.autopay.nextChargeAt ?? undefined) || undefined,
                cancelledAt: formatTimestamp(j.data.autopay.cancelledAt),
              },
            }
          : {}),
        history: list(j.data.history, parsePeriod),
      }
    : null,
});
