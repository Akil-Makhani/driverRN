import { ApiService } from '../api/api-service';
import { ApiUrls } from '../api/endpoints';
import {
  type OnlineCheckout,
  parseSubscriptionResponse,
  type SubscriptionResponse,
} from '@/types/subscription';

/** Sidebar > Subscription. Errors throw with the server's sentence as the message. */
export const SubscriptionRepository = {
  async status(): Promise<SubscriptionResponse> {
    return parseSubscriptionResponse(await ApiService.get(ApiUrls.subscription));
  },
  /** Takes the price off the wallet and starts (or extends) the subscription. */
  async payFromWallet(): Promise<SubscriptionResponse> {
    return parseSubscriptionResponse(await ApiService.post(ApiUrls.subscriptionPayFromWallet, {}));
  },
  /** A Cashfree checkout for the price; the app opens checkoutUrl in the browser. */
  async payOnline(): Promise<OnlineCheckout> {
    const raw = await ApiService.post(ApiUrls.subscriptionPayOnline, {});
    const d = raw?.data;
    if (!d?.checkoutUrl || !d?.paymentId) throw new Error(raw?.message || 'Could not start the payment');
    return {
      paymentId: String(d.paymentId),
      checkoutUrl: String(d.checkoutUrl),
      amount: Number(d.amount) || 0,
      cashfreeOrderId: d.cashfreeOrderId ? String(d.cashfreeOrderId) : undefined,
      paymentSessionId: d.paymentSessionId ? String(d.paymentSessionId) : undefined,
      environment: d.environment === 'PRODUCTION' ? 'PRODUCTION' : 'SANDBOX',
    };
  },
  /**
   * Long poll while Cashfree's screen is up: 'paid' once the money is in
   * (after holdMs, so its success screen is seen), else 'waiting' after ~20 s.
   */
  async awaitOnline(paymentId: string, holdMs: number): Promise<'paid' | 'waiting'> {
    const raw = await ApiService.post(ApiUrls.subscriptionAwaitOnline(paymentId), { holdMs });
    return raw?.data?.status === 'paid' ? 'paid' : 'waiting';
  },
  /** A link per UPI app (gpay, phonepe, paytm, bhim, default) that opens it with the amount filled in. */
  async upiLinks(paymentId: string): Promise<Record<string, string>> {
    const raw = await ApiService.post(ApiUrls.subscriptionUpiLinks(paymentId), {});
    const links = raw?.data?.links;
    if (!links?.default) throw new Error(raw?.message || 'UPI is not available right now');
    return links;
  },
  /**
   * Subscribe: one UPI AutoPay mandate - approving it on Cashfree's screen
   * pays the first period, and it renews from the bank until cancelled.
   */
  async subscribe(): Promise<{
    subscriptionId: string;
    sessionId: string;
    environment: 'SANDBOX' | 'PRODUCTION';
    /** True: approving pays the first period now. False: nothing now, renews later. */
    chargesNow: boolean;
  }> {
    const raw = await ApiService.post(ApiUrls.subscriptionSubscribe, {});
    const d = raw?.data ?? {};
    if (!d.sessionId || !d.subscriptionId) throw new Error(raw?.message || 'Could not start the subscription');
    return {
      subscriptionId: String(d.subscriptionId),
      sessionId: String(d.sessionId),
      environment: d.environment === 'PRODUCTION' ? 'PRODUCTION' : 'SANDBOX',
      chargesNow: d.chargesNow === true,
    };
  },
  /** The app's own AutoPay screen: a link per UPI app (gpay, phonepe, paytm, bhim, amazonpay, default). */
  async mandateLinks(subscriptionId: string): Promise<Record<string, string>> {
    const raw = await ApiService.post(ApiUrls.subscriptionMandateLinks(subscriptionId), {});
    const links = raw?.data?.links;
    if (!links?.default) throw new Error(raw?.message || 'UPI is not available right now');
    return links;
  },
  /** Sends the AutoPay approval request to a UPI ID. */
  async mandateCollect(subscriptionId: string, upiId: string): Promise<void> {
    await ApiService.post(ApiUrls.subscriptionMandateCollect(subscriptionId), { upiId });
  },
  /** Long poll: 'on' once approved, 'pending' while the bank decides, else 'waiting'. */
  async mandateAwait(subscriptionId: string): Promise<'on' | 'pending' | 'waiting'> {
    const raw = await ApiService.post(ApiUrls.subscriptionMandateAwait(subscriptionId), {});
    const st = raw?.data?.status;
    return st === 'on' || st === 'pending' ? st : 'waiting';
  },
  /** Cancel subscription: no more bank debits; answers the new status. */
  async cancel(): Promise<SubscriptionResponse> {
    return parseSubscriptionResponse(await ApiService.post(ApiUrls.subscriptionCancel, {}));
  },
  /** Autopay on: the mandate to approve on Cashfree's screen, or alreadyOn. */
  async autopayOn(): Promise<{
    alreadyOn?: boolean;
    subscriptionId?: string;
    sessionId?: string;
    environment: 'SANDBOX' | 'PRODUCTION';
  }> {
    const raw = await ApiService.post(ApiUrls.subscriptionAutopayOn, {});
    const d = raw?.data ?? {};
    if (!d.alreadyOn && !d.sessionId) throw new Error(raw?.message || 'Could not start autopay');
    return {
      alreadyOn: d.alreadyOn === true,
      subscriptionId: d.subscriptionId ? String(d.subscriptionId) : undefined,
      sessionId: d.sessionId ? String(d.sessionId) : undefined,
      environment: d.environment === 'PRODUCTION' ? 'PRODUCTION' : 'SANDBOX',
    };
  },
  /** Autopay off: the mandate is cancelled; answers the new status. */
  async autopayOff(): Promise<SubscriptionResponse> {
    return parseSubscriptionResponse(await ApiService.post(ApiUrls.subscriptionAutopayOff, {}));
  },
  /** Back from the browser: asks the server (which asks Cashfree) and returns the status. */
  async verifyOnline(paymentId: string): Promise<SubscriptionResponse> {
    return parseSubscriptionResponse(await ApiService.post(ApiUrls.subscriptionVerifyOnline(paymentId), {}));
  },
};
