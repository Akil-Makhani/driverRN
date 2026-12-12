/** Port of lib/repository/dashboard_repository.dart. */
import { ApiService } from '../api/api-service';
import { ApiUrls } from '../api/endpoints';
import { updateSessionDutyStatus } from '../session';
import type { CommonResponse } from '@/types/api';
import {
  type DutyStatusChangeResponse,
  parseDutyStatusChangeResponse,
} from '@/types/user';
import {
  type FileAttachmentModel,
  type PresignedUrlResponse,
  type ProductDifferenceRequest,
  type ProductResponse,
  type TripDetailsResponse,
  type TripIdModel,
  type TripListResponse,
  type TripCancelInfo,
  type TripLrLinks,
  fileAttachmentToJson,
  parsePresignedUrlResponse,
  parseTripCancelInfo,
  parseProductResponse,
  parseTripDetailsResponse,
  parseTripListResponse,
  parseTripLrLinks,
  productDifferenceRequestToJson,
} from '@/types/trip';

export const DashboardRepository = {
  async setDuty(dutyEnabled: boolean): Promise<DutyStatusChangeResponse> {
    const model = parseDutyStatusChangeResponse(
      await ApiService.put(ApiUrls.duty, { dutyStatus: dutyEnabled ? 'on' : 'off' }),
    );
    // Keep the session's dutyStatus in step so the app bar switch reflects the
    // server's answer rather than the optimistic tap.
    updateSessionDutyStatus(model.data?.dutyStatus);
    return model;
  },

  async getTrips(): Promise<TripListResponse> {
    return parseTripListResponse(await ApiService.get(ApiUrls.listTrips));
  },

  async getTripDetails(tripId: string): Promise<TripDetailsResponse> {
    return parseTripDetailsResponse(
      await ApiService.get(ApiUrls.tripDetails(tripId)),
    );
  },

  /**
   * Links to the trip's LR PDF. The server makes the PDF on first request when
   * the LR was issued without one, so this can take a moment the first time.
   * Throws the server's message (404) when no LR has been issued yet.
   */
  async getTripLr(tripId: string): Promise<TripLrLinks> {
    return parseTripLrLinks(await ApiService.get(ApiUrls.tripLr(tripId)));
  },

  /**
   * The road route from where the driver is to the trip's pickup (until In
   * Transit) or drop, for the line on the trip map. `polyline` is null when the
   * server only has a straight-line estimate.
   */
  async getTripRoute(
    tripId: string,
    lat: number,
    lng: number,
  ): Promise<{ to?: string; distanceKm?: number; durationMin?: number; polyline: string | null }> {
    const j: any = await ApiService.get(ApiUrls.tripRoute(tripId, lat, lng));
    const d = j?.data ?? {};
    return {
      to: typeof d.to === 'string' ? d.to : undefined,
      distanceKm: typeof d.distanceKm === 'number' ? d.distanceKm : undefined,
      durationMin: typeof d.durationMin === 'number' ? d.durationMin : undefined,
      polyline: typeof d.polyline === 'string' && d.polyline ? d.polyline : null,
    };
  },

  /**
   * Payment at the door: what the customer owes on this trip's order, or that
   * it is paid. Pass the QR's paymentId while it is on screen, so the server
   * asks Cashfree and the answer turns 'paid' the moment the customer pays.
   */
  async getTripPayment(tripId: string, paymentId?: string): Promise<TripPayment> {
    const j: any = await ApiService.get(ApiUrls.tripPayment(tripId, paymentId));
    return parseTripPayment(j?.data);
  },

  /** A fresh UPI QR for the whole order — paid to Tiles Drop, not the driver. */
  async createTripPaymentQr(tripId: string): Promise<TripPayment> {
    const j: any = await ApiService.post(ApiUrls.tripPaymentQr(tripId), {});
    return parseTripPayment(j?.data);
  },

  /**
   * Sends the order's QR and a pay link to the customer's WhatsApp. Throws the
   * server's sentence when it can't (e.g. "Already sent…").
   */
  async shareTripPaymentQr(tripId: string): Promise<TripPayment & { sentTo?: string; retryAfterSec?: number }> {
    const j: any = await ApiService.post(ApiUrls.tripPaymentShare(tripId), {});
    const sentTo = typeof j?.data?.sentTo === 'string' ? j.data.sentTo : undefined;
    const retryAfterSec = typeof j?.data?.retryAfterSec === 'number' ? j.data.retryAfterSec : undefined;
    return { ...parseTripPayment(j?.data), sentTo, retryAfterSec };
  },

  /** The cancel charge, read when the Cancel Trip popup opens. */
  async getCancelInfo(tripId: string): Promise<TripCancelInfo> {
    return parseTripCancelInfo(await ApiService.get(ApiUrls.tripCancelInfo(tripId)));
  },

  /**
   * Checks the customer's delivery code before Delivered is sent. Throws the
   * server's sentence ("Wrong delivery code…") when it is refused.
   */
  async checkDeliveryCode(tripId: string, deliveryCode: string): Promise<void> {
    await ApiService.post(ApiUrls.tripDeliveryCodeCheck(tripId), { deliveryCode });
  },

  /** `body` carries a step's own data, e.g. Delivered's `{ delivered: [...] }`. */
  async statusChanged(
    tripId: string,
    status: string,
    body?: Record<string, unknown>,
  ): Promise<TripDetailsResponse> {
    return parseTripDetailsResponse(
      await ApiService.patch(ApiUrls.tripStatus(tripId, status), body),
    );
  },

  async updateTrip(
    tripId: string,
    difference: ProductDifferenceRequest,
  ): Promise<TripDetailsResponse> {
    return parseTripDetailsResponse(
      await ApiService.patch(
        ApiUrls.tripDetails(tripId),
        productDifferenceRequestToJson(difference),
      ),
    );
  },

  async getProduct(): Promise<ProductResponse> {
    return parseProductResponse(await ApiService.get(ApiUrls.getProduct));
  },

  async deliverAll(model: TripIdModel): Promise<TripDetailsResponse> {
    return parseTripDetailsResponse(
      await ApiService.patch(
        ApiUrls.deliverAll,
        model.tripIds ? { tripIds: model.tripIds } : {},
      ),
    );
  },

  async uploadSignedUrl(args: {
    fileName: string;
    contentType: string;
    documentType: string;
    tripId: string;
  }): Promise<PresignedUrlResponse> {
    return parsePresignedUrlResponse(
      await ApiService.post(ApiUrls.uploadUrl, {
        fileName: args.fileName,
        contentType: args.contentType,
        documentType: args.documentType,
        resourceId: args.tripId,
      }),
    );
  },

  async removeFromS3(path: string): Promise<CommonResponse> {
    // The key goes in the query string, so it must be encoded — a raw "/" in
    // the path is fine but spaces and "+" in a filename are not.
    return await ApiService.delete(
      `${ApiUrls.deleteDocument}${encodeURIComponent(path)}`,
    );
  },

  async inTransit(
    tripId: string,
    status: string,
    files: FileAttachmentModel,
  ): Promise<TripDetailsResponse> {
    return parseTripDetailsResponse(
      await ApiService.patch(
        ApiUrls.tripStatus(tripId, status),
        fileAttachmentToJson(files),
      ),
    );
  },
} as const;

/**
 * Payment at the door, for a single-pickup tempo order (the server's
 * driverPaymentCollect.service.ts):
 * - unavailable: nothing to collect here (truck, several pickups, cancelled)
 * - not-ready: just delivered, the invoice is still being raised
 * - due: `amount` is owed; with a QR, `qrcode` and `paymentId`
 * - paid: done — online (`method`, `upiApp`) or otherwise
 */
export type TripPaymentStatus = 'unavailable' | 'not-ready' | 'due' | 'paid';

export interface TripPayment {
  status: TripPaymentStatus;
  reason?: string;
  /** Rupees. */
  amount?: number;
  orderNumber?: string;
  invoiceNumber?: string;
  method?: string;
  upiApp?: string;
  paidAt?: string;
  paymentId?: string;
  /** data:image/png;base64,… */
  qrcode?: string;
  /** Sandbox only: Cashfree's simulator, to make a test payment. */
  testPayUrl?: string;
  /**
   * The customer's unpaid cancel charges collected with this order (Tempo App
   * Setting on): amount = orderAmount + chargesTotal, each charge listed.
   * Rupees. Empty when there are none.
   */
  orderAmount?: number;
  charges: TripPaymentCharge[];
  chargesTotal?: number;
}

export interface TripPaymentCharge {
  orderNumber?: string;
  /** Rupees. */
  amount: number;
}

const PAYMENT_STATUSES: TripPaymentStatus[] = ['unavailable', 'not-ready', 'due', 'paid'];

function parseTripPayment(d: any): TripPayment {
  const str = (v: unknown) => (typeof v === 'string' && v ? v : undefined);
  const status = PAYMENT_STATUSES.includes(d?.status) ? (d.status as TripPaymentStatus) : 'unavailable';
  return {
    status,
    reason: str(d?.reason),
    amount: typeof d?.amount === 'number' ? d.amount : undefined,
    orderNumber: str(d?.orderNumber),
    invoiceNumber: str(d?.invoiceNumber),
    method: str(d?.method),
    upiApp: str(d?.upiApp),
    paidAt: str(d?.paidAt),
    paymentId: str(d?.paymentId),
    qrcode: str(d?.qrcode)?.startsWith('data:image/') ? d.qrcode : undefined,
    testPayUrl: str(d?.testPayUrl),
    orderAmount: typeof d?.orderAmount === 'number' ? d.orderAmount : undefined,
    charges: Array.isArray(d?.charges)
      ? d.charges
          .filter((c: any) => typeof c?.amount === 'number' && c.amount > 0)
          .map((c: any) => ({ orderNumber: str(c.orderNumber), amount: c.amount }))
      : [],
    chargesTotal: typeof d?.chargesTotal === 'number' ? d.chargesTotal : undefined,
  };
}
