import { ApiService } from '../api/api-service';
import { ApiUrls } from '../api/endpoints';
import {
  type PayoutDetails,
  parseWithdrawOverview,
  type WithdrawOverviewResponse,
} from '@/types/withdraw';

/** Wallet > Withdraw. Errors throw with the server's sentence as the message. */
export const WithdrawRepository = {
  async overview(): Promise<WithdrawOverviewResponse> {
    return parseWithdrawOverview(await ApiService.get(ApiUrls.withdrawals));
  },
  async savePayoutDetails(details: PayoutDetails) {
    // qrUrl and the bank check are only for showing; the server takes the key
    // and checks the account itself.
    const { qrUrl: _url, verification: _check, ...body } = details;
    return ApiService.put(ApiUrls.withdrawPayoutDetails, body);
  },
  /** Uploads the driver's UPI QR picture to S3 and returns its key. */
  async uploadQr(uri: string, contentType: string): Promise<string> {
    const raw = await ApiService.post(ApiUrls.withdrawQrUploadUrl, { contentType });
    const uploadUrl: string | undefined = raw?.data?.uploadUrl;
    const fileKey: string | undefined = raw?.data?.fileKey;
    if (!uploadUrl || !fileKey) throw new Error('No upload URL returned');
    const blob = await (await fetch(uri)).blob();
    const s3 = await fetch(uploadUrl, { method: 'PUT', headers: { 'Content-Type': contentType }, body: blob });
    if (!s3.ok) throw new Error('Upload failed');
    return fileKey;
  },
  /** Any amount (e.g. ₹300 of ₹1,000), or chosen trips (their earnings). */
  async request(amount: number, tripIds?: string[]) {
    return ApiService.post(ApiUrls.withdrawals, tripIds?.length ? { tripIds } : { amount });
  },
  async cancel(id: string) {
    return ApiService.post(ApiUrls.withdrawCancel(id), {});
  },
};
