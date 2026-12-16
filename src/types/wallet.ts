/**
 * GET /driver/wallet — what each delivered tempo trip earned, what the office
 * has paid, and what it has charged. Earned is the payout the offer card
 * showed at accept; the office pays by cash or UPI outside the app and records
 * it in the admin panel. A charge is a trip-cancel charge: the Tempo App
 * Setting amount when the driver cancels an accepted trip, or what the office
 * chose when it cancelled for them.
 *
 * The office can give a charge back (a refund), in full or in parts.
 *
 * balance = earned - paid - charged + refunded, worked out on the server. It may be below
 * zero: the driver then owes the office, and their next trips pay it back.
 */
import { type Envelope, list, num, str } from './api';
import { formatTimestamp } from '@/core/utils/date-format';

export interface WalletSummary {
  tripCount: number;
  totalEarned: number;
  totalPaid: number;
  totalCharges: number;
  /** Charges the office gave back (Refund in the admin panel). */
  totalRefunds: number;
  balance: number;
}

export interface WalletTrip {
  tripId?: string;
  driverTripNumber?: number;
  orderNumber?: string;
  deliveredAt?: string;
  /** Raw timestamp, to put trips and charges in date order. */
  deliveredAtIso?: string;
  amount: number;
  pickup?: string;
  delivery?: string;
}

/** 'bank': a withdrawal paid to the driver's bank account. */
export type PaymentMode = 'cash' | 'upi' | 'bank';

export interface WalletPayment {
  id?: string;
  amount: number;
  mode: PaymentMode;
  note?: string;
  paidAt?: string;
  paidAtIso?: string;
}

export interface WalletCharge {
  id?: string;
  amount: number;
  /** 'driver': cancelled from the app; 'admin': the office cancelled it for them. */
  cancelledBy: 'driver' | 'admin';
  reason?: string;
  tripId?: string;
  driverTripNumber?: number;
  orderNumber?: string;
  chargedAt?: string;
  chargedAtIso?: string;
}

/**
 * Money the office gave back on a cancel charge. A charge can be refunded in
 * parts, so each refund is its own entry; the charge itself never changes.
 */
export interface WalletRefund {
  id?: string;
  amount: number;
  /** What the charge was, for "Charge was ₹500". */
  chargeAmount: number;
  reason?: string;
  tripId?: string;
  driverTripNumber?: number;
  orderNumber?: string;
  refundedAt?: string;
  refundedAtIso?: string;
}

/**
 * Paid for a trip the customer cancelled after this driver accepted it
 * (Tempo App Setting -> customerCancelDriverPay / ...VehicleThere).
 */
export interface WalletCancelPay {
  id?: string;
  amount: number;
  /** 'accepted' or 'vehicleThere': how far the driver had got. */
  stage: string;
  /** 'customer-cancel' or 'admin-cancel': who called the order off. */
  type: string;
  reason?: string;
  customerName?: string;
  tripId?: string;
  driverTripNumber?: number;
  orderNumber?: string;
  creditedAt?: string;
  creditedAtIso?: string;
}

/** A subscription paid from the wallet (sidebar > Subscription): a debit. */
export interface WalletSubscription {
  id?: string;
  amount: number;
  days: number;
  paidAt?: string;
  paidAtIso?: string;
}

export interface Wallet {
  summary: WalletSummary;
  trips: WalletTrip[];
  payments: WalletPayment[];
  charges: WalletCharge[];
  refunds: WalletRefund[];
  cancelPay: WalletCancelPay[];
  subscriptions: WalletSubscription[];
  /** The weekly withdraw payout day (App Setting), 0 = Sunday ... 6 = Saturday. */
  payoutWeekday: number;
}

export type WalletResponse = Envelope<Wallet>;

const parseTrip = (j: any): WalletTrip => ({
  tripId: str(j?.tripId),
  driverTripNumber: num(j?.driverTripNumber),
  orderNumber: str(j?.orderNumber ?? undefined),
  deliveredAt: formatTimestamp(j?.deliveredAt),
  deliveredAtIso: str(j?.deliveredAt ?? undefined),
  amount: num(j?.amount) ?? 0,
  pickup: str(j?.pickup) || undefined,
  delivery: str(j?.delivery) || undefined,
});

const parsePayment = (j: any): WalletPayment => ({
  id: str(j?._id),
  amount: num(j?.amount) ?? 0,
  mode: j?.mode === 'upi' || j?.mode === 'bank' ? j.mode : 'cash',
  note: str(j?.note ?? undefined) || undefined,
  paidAt: formatTimestamp(j?.paidAt),
  paidAtIso: str(j?.paidAt ?? undefined),
});

const parseCharge = (j: any): WalletCharge => ({
  id: str(j?._id),
  amount: num(j?.amount) ?? 0,
  cancelledBy: j?.cancelledBy === 'driver' ? 'driver' : 'admin',
  reason: str(j?.reason ?? undefined) || undefined,
  tripId: str(j?.tripId ?? undefined) || undefined,
  driverTripNumber: num(j?.driverTripNumber ?? undefined),
  orderNumber: str(j?.orderNumber ?? undefined) || undefined,
  chargedAt: formatTimestamp(j?.chargedAt),
  chargedAtIso: str(j?.chargedAt ?? undefined),
});

const parseRefund = (j: any): WalletRefund => ({
  id: str(j?._id),
  amount: num(j?.amount) ?? 0,
  chargeAmount: num(j?.chargeAmount) ?? 0,
  reason: str(j?.reason ?? undefined) || undefined,
  tripId: str(j?.tripId ?? undefined) || undefined,
  driverTripNumber: num(j?.driverTripNumber ?? undefined),
  orderNumber: str(j?.orderNumber ?? undefined) || undefined,
  refundedAt: formatTimestamp(j?.refundedAt),
  refundedAtIso: str(j?.refundedAt ?? undefined),
});

const parseCancelPay = (j: any): WalletCancelPay => ({
  id: str(j?._id),
  amount: num(j?.amount) ?? 0,
  stage: j?.stage === 'vehicleThere' ? 'vehicleThere' : 'accepted',
  type: j?.type === 'admin-cancel' ? 'admin-cancel' : 'customer-cancel',
  reason: str(j?.reason ?? undefined) || undefined,
  customerName: str(j?.customerName ?? undefined) || undefined,
  tripId: str(j?.tripId ?? undefined) || undefined,
  driverTripNumber: num(j?.driverTripNumber ?? undefined),
  orderNumber: str(j?.orderNumber ?? undefined) || undefined,
  creditedAt: formatTimestamp(j?.creditedAt),
  creditedAtIso: str(j?.creditedAt ?? undefined),
});

const parseSubscription = (j: any): WalletSubscription => ({
  id: str(j?._id),
  amount: num(j?.amount) ?? 0,
  days: num(j?.days) ?? 0,
  paidAt: formatTimestamp(j?.paidAt),
  paidAtIso: str(j?.paidAt ?? undefined),
});

export const parseWalletResponse = (j: any): WalletResponse => ({
  status: j?.status,
  message: j?.message,
  data: j?.data
    ? {
        summary: {
          tripCount: num(j.data.summary?.tripCount) ?? 0,
          totalEarned: num(j.data.summary?.totalEarned) ?? 0,
          totalPaid: num(j.data.summary?.totalPaid) ?? 0,
          totalCharges: num(j.data.summary?.totalCharges) ?? 0,
          totalRefunds: num(j.data.summary?.totalRefunds) ?? 0,
          balance: num(j.data.summary?.balance) ?? 0,
        },
        trips: list(j.data.trips, parseTrip),
        payments: list(j.data.payments, parsePayment),
        charges: list(j.data.charges, parseCharge),
        refunds: list(j.data.refunds, parseRefund),
        cancelPay: list(j.data.cancelPay, parseCancelPay),
        subscriptions: list(j.data.subscriptions, parseSubscription),
        payoutWeekday: Number.isInteger(j.data.payoutWeekday) ? j.data.payoutWeekday : 2,
      }
    : null,
});
