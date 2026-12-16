import { Linking, NativeModules } from 'react-native';

import { AppColors, TextShade } from '@/core/constants/colors';

/**
 * Cashfree's own payment screen (react-native-cashfree-pg-sdk), in the app's
 * colours - ported from TempoRN's features/payment/logic/native-checkout.ts.
 * The UPI apps installed on the phone (GPay, PhonePe, Paytm...) come first:
 * tapping one opens it with the amount filled in. Then cards, net banking,
 * wallets. plugins/with-cashfree-checkout-ui.js themes it (teal, our exit
 * dialog, no "recently used" sheet).
 *
 * The SDK is native, so a build made before it was added does not have it:
 * `hasNativeCheckout()` says whether this one does, and the caller falls back
 * to the in-app web page (app/subscription-pay.tsx) otherwise.
 */

export type NativeOutcome = { kind: 'verify' } | { kind: 'error'; message?: string; cancelled: boolean };

/** Where Cashfree's screen is closed to; +native-intent keeps it away from the router. */
const BACK_TO_APP = 'tilesdropsaathi://payment-return';

export function hasNativeCheckout(): boolean {
  return NativeModules.CashfreePgApi != null;
}

/**
 * Opens Cashfree's screen. `result` settles with the SDK's own callback, or
 * through `closeWithPayment()` - called once the server sees the payment, so
 * the driver is not left on Cashfree's success page to back out of it.
 */
export function openNativeCheckout(params: {
  paymentSessionId: string;
  cashfreeOrderId: string;
  environment: 'SANDBOX' | 'PRODUCTION';
  /** Only these ways to pay (e.g. just CARD); all four when left out. */
  modes?: ('UPI' | 'CARD' | 'NB' | 'WALLET')[];
}): { result: Promise<NativeOutcome>; closeWithPayment: () => void } {
  // Loaded only here: importing the SDK in a build without its native half throws.
  /* eslint-disable @typescript-eslint/no-require-imports */
  const sdk = require('react-native-cashfree-pg-sdk') as typeof import('react-native-cashfree-pg-sdk');
  const contract = require('cashfree-pg-api-contract') as typeof import('cashfree-pg-api-contract');
  /* eslint-enable @typescript-eslint/no-require-imports */
  const { CFPaymentGatewayService } = sdk;
  const { CFDropCheckoutPayment, CFEnvironment, CFPaymentComponentBuilder, CFPaymentModes, CFSession, CFThemeBuilder } =
    contract;

  let settled = false;
  let settle: (outcome: NativeOutcome) => void = () => {};

  const result = new Promise<NativeOutcome>((resolve) => {
    settle = (outcome: NativeOutcome) => {
      if (settled) return;
      settled = true;
      CFPaymentGatewayService.removeCallback();
      resolve(outcome);
    };

    CFPaymentGatewayService.setCallback({
      onVerify: () => settle({ kind: 'verify' }),
      onError: (error) => {
        const code = String(error?.getCode?.() ?? '').toLowerCase();
        const message = error?.getMessage?.();
        // Back / close on Cashfree's screen comes through as a cancel error.
        const cancelled = code.includes('cancel') || /cancel/i.test(String(message ?? ''));
        settle({ kind: 'error', message, cancelled });
      },
    });

    try {
      const session = new CFSession(
        params.paymentSessionId,
        params.cashfreeOrderId,
        params.environment === 'PRODUCTION' ? CFEnvironment.PRODUCTION : CFEnvironment.SANDBOX,
      );
      // UPI first: the installed apps are what most drivers pay with.
      const builder = new CFPaymentComponentBuilder();
      for (const mode of params.modes ?? ['UPI', 'CARD', 'NB', 'WALLET']) builder.add(CFPaymentModes[mode]);
      const components = builder.build();
      const theme = new CFThemeBuilder()
        .setNavigationBarBackgroundColor('#004B64')
        .setNavigationBarTextColor('#FFFFFF')
        .setButtonBackgroundColor('#004B64')
        .setButtonTextColor('#FFFFFF')
        .setBackgroundColor('#FFFFFF')
        .setPrimaryTextColor(AppColors.text)
        .setSecondaryTextColor(TextShade.c600)
        .build();
      CFPaymentGatewayService.doPayment(new CFDropCheckoutPayment(session, components, theme));
    } catch (e: any) {
      settle({ kind: 'error', message: e?.message, cancelled: false });
    }
  });

  return {
    result,
    closeWithPayment: () => {
      if (settled) return;
      settle({ kind: 'verify' });
      // MainActivity is singleTask: opening our own link brings it back and
      // Android finishes everything stacked above it - Cashfree's screens.
      Linking.openURL(BACK_TO_APP).catch(() => {});
    },
  };
}

/**
 * Autopay: Cashfree's screen for approving the UPI AutoPay mandate (the
 * driver picks their UPI app and approves it there once; ₹1 is taken and
 * given back). Settles when Cashfree hands control back; the caller then asks
 * the server what Cashfree has. Needs plugins/with-cashfree-subscription.js.
 */
export function openAutopayCheckout(params: {
  sessionId: string;
  subscriptionId: string;
  environment: 'SANDBOX' | 'PRODUCTION';
}): Promise<NativeOutcome> {
  /* eslint-disable @typescript-eslint/no-require-imports */
  const sdk = require('react-native-cashfree-pg-sdk') as typeof import('react-native-cashfree-pg-sdk');
  const contract = require('cashfree-pg-api-contract') as typeof import('cashfree-pg-api-contract');
  /* eslint-enable @typescript-eslint/no-require-imports */
  const { CFPaymentGatewayService } = sdk;
  const { CFEnvironment, CFSubscriptionSession } = contract;

  return new Promise<NativeOutcome>((resolve) => {
    let settled = false;
    const settle = (outcome: NativeOutcome) => {
      if (settled) return;
      settled = true;
      CFPaymentGatewayService.removeCallback();
      resolve(outcome);
    };
    CFPaymentGatewayService.setCallback({
      onVerify: () => settle({ kind: 'verify' }),
      onError: (error) => {
        const code = String(error?.getCode?.() ?? '').toLowerCase();
        const message = error?.getMessage?.();
        const cancelled = code.includes('cancel') || /cancel/i.test(String(message ?? ''));
        settle({ kind: 'error', message, cancelled });
      },
    });
    try {
      const session = new CFSubscriptionSession(
        params.sessionId,
        params.subscriptionId,
        params.environment === 'PRODUCTION' ? CFEnvironment.PRODUCTION : CFEnvironment.SANDBOX,
      );
      CFPaymentGatewayService.doSubscriptionPayment(session);
    } catch (e: any) {
      settle({ kind: 'error', message: e?.message, cancelled: false });
    }
  });
}
