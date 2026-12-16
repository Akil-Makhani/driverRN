/**
 * Incoming links, before Expo Router turns them into a screen.
 *
 * tilesdropsaathi://payment-return closes Cashfree's payment screen (see
 * features/subscription/native-checkout.ts closeWithPayment). It is not a
 * screen, so the router must ignore it: null keeps the current screen
 * instead of opening "Unmatched route". Every other link passes through.
 */
export function redirectSystemPath({ path }: { path: string; initial: boolean }) {
  try {
    if (path.includes('payment-return')) return null;
    return path;
  } catch {
    return path;
  }
}
