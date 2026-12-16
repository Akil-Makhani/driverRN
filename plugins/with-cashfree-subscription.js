const { withAndroidManifest } = require('expo/config-plugins');

/**
 * Cashfree's subscription (UPI AutoPay mandate) checkout only calls the app
 * back when the manifest says it is on - without this meta-data the SDK's
 * onVerify / onError never fire for doSubscriptionPayment
 * (features/subscription/native-checkout.ts openAutopayCheckout).
 */
module.exports = function withCashfreeSubscription(config) {
  return withAndroidManifest(config, (cfg) => {
    const app = cfg.modResults.manifest.application?.[0];
    if (!app) return cfg;
    app['meta-data'] = (app['meta-data'] || []).filter(
      (m) => m.$['android:name'] !== 'cashfree_subscription_flow_enable',
    );
    app['meta-data'].push({ $: { 'android:name': 'cashfree_subscription_flow_enable', 'android:value': 'true' } });
    return cfg;
  });
};
