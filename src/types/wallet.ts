/**
 * GET /driver/wallet — what each delivered tempo trip earned, what the office
 * has paid, and what it has charged. Earned is the payout the offer card
 * showed at accept; the office pays by cash or UPI outside the app and records
 * it in the admin panel. A charge is a trip-cancel charge: the Tempo App
 * Setting amount when the driver cancels an accepted trip, or what the office
 * chose when it cancelled for them.
 *
 * balance = earned - paid - charged, worked out on the server. It may be below
 * zero: the driver then owes the office, and their next trips pay it back.
 */
import { type Envelope, list, num, str } from './api';
import { formatTimestamp } from '@/core/utils/date-format';

export interface WalletSummary {
  tripCount: number;
  totalEarned: number;
  totalPaid: number;
  totalCharges: number;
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

export type PaymentMode = 'cash' | 'upi';

export interface WalletPayment {
  id?: string;
  amount: number;
  mode: PaymentMode;
  note?: string;
  paidAt?: string;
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

export interface Wallet {
  summary: WalletSummary;
  trips: WalletTrip[];
  payments: WalletPayment[];
  charges: WalletCharge[];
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
  mode: j?.mode === 'upi' ? 'upi' : 'cash',
  note: str(j?.note ?? undefined) || undefined,
  paidAt: formatTimestamp(j?.paidAt),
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
          balance: num(j.data.summary?.balance) ?? 0,
        },
        trips: list(j.data.trips, parseTrip),
        payments: list(j.data.payments, parsePayment),
        charges: list(j.data.charges, parseCharge),
      }
    : null,
});
