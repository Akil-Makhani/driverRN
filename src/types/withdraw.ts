/**
 * GET /driver/withdrawals — the Withdraw screen: what can be withdrawn now,
 * where the money goes (UPI or bank), a waiting request, and past requests.
 *
 * The office pays every Tuesday (requests made up to Monday night); a request
 * moves pending -> paid (with the UTR) or rejected (with a reason), or the
 * driver cancels it while it waits. Worked out on the server, like the wallet.
 */
import { type Envelope, list, num, str } from './api';
import { formatTimestamp } from '@/core/utils/date-format';

export type PayoutMethod = 'upi' | 'bank';
/** partial = the office sent part of it; the rest is still to come. */
export type WithdrawStatus = 'pending' | 'partial' | 'paid' | 'rejected' | 'cancelled';

/** One payment the office made on a request (several when paid in parts). */
export interface WithdrawPayment {
  amount: number;
  utr?: string;
  paidAt?: string;
}

/**
 * The bank's answer when the account was saved (Cashfree check on the
 * server): verified = real account in this name; name_partial /
 * name_mismatch = real account, the bank has another name; unverified =
 * could not be checked (a wrong account is never saved).
 */
export type PayoutCheckStatus = 'verified' | 'name_partial' | 'name_mismatch' | 'invalid' | 'unverified';

export interface PayoutCheck {
  status: PayoutCheckStatus;
  /** The name the bank (or UPI app) has for the account. */
  nameAtBank?: string;
  bankName?: string;
}

export interface PayoutDetails {
  method: PayoutMethod;
  upiId?: string;
  accountName?: string;
  accountNumber?: string;
  ifsc?: string;
  bankName?: string;
  /** S3 key of the driver's UPI QR picture, and a link to show it. */
  qrKey?: string;
  qrUrl?: string;
  /** Read only: filled by the server. */
  verification?: PayoutCheck;
}

/** A delivered trip, for "withdraw by trip". */
export interface WithdrawTrip {
  tripId: string;
  driverTripNumber?: number;
  orderNumber?: string;
  deliveredAt?: string;
  amount: number;
  pickup?: string;
  delivery?: string;
  /** 'available' can be chosen; 'pending' / 'paid' are already in a withdrawal. */
  withdrawStatus: 'available' | 'pending' | 'paid';
  withdrawLabel?: string;
}

export interface WithdrawRequest {
  id: string;
  /** W-1001 */
  label: string;
  amount: number;
  /** 'trips': paid out for chosen trips (listed in `trips`). */
  kind: 'amount' | 'trips';
  trips: { tripId: string; driverTripNumber?: number; amount: number }[];
  status: WithdrawStatus;
  payTo?: PayoutDetails;
  requestedAt?: string;
  /** The Tuesday it is (or was) due, as an ISO time. */
  payoutDateIso?: string;
  paidAt?: string;
  /** What the office has sent so far (the sum of `payments`). */
  paidAmount?: number;
  /** Still to come while waiting / part paid; 0 otherwise. */
  remainingAmount: number;
  /** Part paid, and the rest closed by the office or cancelled by the driver. */
  restClosed: boolean;
  payments: WithdrawPayment[];
  utr?: string;
  rejectReason?: string;
}

export interface WithdrawOverview {
  /** The weekly payout day (App Setting), 0 = Sunday ... 6 = Saturday. */
  payoutWeekday: number;
  /** Bank account changes allowed after the first save (null = no limit), used, and left. */
  changeLimit: number | null;
  changesUsed: number;
  changesLeft: number | null;
  balance: number;
  available: number;
  minAmount: number;
  nextPayoutDateIso?: string;
  payoutDetails?: PayoutDetails;
  pending?: WithdrawRequest;
  history: WithdrawRequest[];
  trips: WithdrawTrip[];
}

export type WithdrawOverviewResponse = Envelope<WithdrawOverview>;

export const parsePayoutDetails = (j: any): PayoutDetails | undefined =>
  j && (j.method === 'upi' || j.method === 'bank')
    ? {
        method: j.method,
        upiId: str(j.upiId ?? undefined) || undefined,
        accountName: str(j.accountName ?? undefined) || undefined,
        accountNumber: str(j.accountNumber ?? undefined) || undefined,
        ifsc: str(j.ifsc ?? undefined) || undefined,
        bankName: str(j.bankName ?? undefined) || undefined,
        qrKey: str(j.qrKey ?? undefined) || undefined,
        qrUrl: str(j.qrUrl ?? undefined) || undefined,
        verification: parseCheck(j.verification),
      }
    : undefined;

const CHECKS: PayoutCheckStatus[] = ['verified', 'name_partial', 'name_mismatch', 'invalid', 'unverified'];

const parseCheck = (j: any): PayoutCheck | undefined =>
  j && CHECKS.includes(j.status)
    ? {
        status: j.status,
        nameAtBank: str(j.nameAtBank ?? undefined) || undefined,
        bankName: str(j.bankName ?? undefined) || undefined,
      }
    : undefined;

const parseTrip = (j: any): WithdrawTrip => ({
  tripId: str(j?.tripId) ?? '',
  driverTripNumber: num(j?.driverTripNumber ?? undefined),
  orderNumber: str(j?.orderNumber ?? undefined) || undefined,
  deliveredAt: formatTimestamp(j?.deliveredAt),
  amount: num(j?.amount) ?? 0,
  pickup: str(j?.pickup ?? undefined) || undefined,
  delivery: str(j?.delivery ?? undefined) || undefined,
  withdrawStatus: j?.withdrawStatus === 'pending' || j?.withdrawStatus === 'paid' ? j.withdrawStatus : 'available',
  withdrawLabel: str(j?.withdrawLabel ?? undefined) || undefined,
});

const STATUSES: WithdrawStatus[] = ['pending', 'partial', 'paid', 'rejected', 'cancelled'];

export const parseWithdrawRequest = (j: any): WithdrawRequest => ({
  id: str(j?._id) ?? '',
  label: str(j?.label) ?? '',
  amount: num(j?.amount) ?? 0,
  kind: j?.kind === 'trips' ? 'trips' : 'amount',
  trips: list(j?.trips, (t: any) => ({
    tripId: str(t?.tripId) ?? '',
    driverTripNumber: num(t?.driverTripNumber ?? undefined),
    amount: num(t?.amount) ?? 0,
  })),
  status: STATUSES.includes(j?.status) ? j.status : 'pending',
  payTo: parsePayoutDetails(j?.payTo),
  requestedAt: formatTimestamp(j?.requestedAt),
  payoutDateIso: str(j?.payoutDate ?? undefined),
  paidAt: formatTimestamp(j?.paidAt),
  utr: str(j?.utr ?? undefined) || undefined,
  paidAmount: num(j?.paidAmount ?? undefined),
  remainingAmount: num(j?.remainingAmount ?? undefined) ?? 0,
  restClosed: j?.restClosed === true,
  payments: list(j?.payments, (p: any) => ({
    amount: num(p?.amount) ?? 0,
    utr: str(p?.utr ?? undefined) || undefined,
    paidAt: formatTimestamp(p?.paidAt),
  })),
  rejectReason: str(j?.rejectReason ?? undefined) || undefined,
});

export const parseWithdrawOverview = (j: any): WithdrawOverviewResponse => ({
  status: j?.status,
  message: j?.message,
  data: j?.data
    ? {
        payoutWeekday: Number.isInteger(j.data.payoutWeekday) ? j.data.payoutWeekday : 2,
        changeLimit: j.data.changeLimit == null ? null : (num(j.data.changeLimit) ?? null),
        changesUsed: num(j.data.changesUsed) ?? 0,
        changesLeft: j.data.changesLeft == null ? null : (num(j.data.changesLeft) ?? null),
        balance: num(j.data.balance) ?? 0,
        available: num(j.data.available) ?? 0,
        minAmount: num(j.data.minAmount) ?? 100,
        nextPayoutDateIso: str(j.data.nextPayoutDate ?? undefined),
        payoutDetails: parsePayoutDetails(j.data.payoutDetails),
        pending: j.data.pending ? parseWithdrawRequest(j.data.pending) : undefined,
        history: list(j.data.history, parseWithdrawRequest),
        trips: list(j.data.trips, parseTrip),
      }
    : null,
});
