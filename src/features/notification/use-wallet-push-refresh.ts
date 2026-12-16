/**
 * Reloads the Wallet / Withdraw screen by itself when the money moves, so a
 * driver watching it does not have to leave and come back:
 *
 *  - a wallet or withdraw push arrives while the app is open (paid, part paid,
 *    not approved, requested, wallet payment, charge waived, subscription
 *    started - bst-api sends them as data.type "withdraw-..." / "wallet-..." /
 *    "subscription-...");
 *  - the app comes back to the front, e.g. after the driver read that push in
 *    the notification shade or in their bank app.
 */
import messaging from '@react-native-firebase/messaging';
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

const isMoneyPush = (type: unknown): boolean =>
  typeof type === 'string' &&
  (type.startsWith('withdraw-') || type.startsWith('wallet-') || type.startsWith('subscription-'));

export function useWalletPushRefresh(reload: () => unknown): void {
  // The latest reload without re-subscribing on every render.
  const reloadRef = useRef(reload);
  reloadRef.current = reload;

  useEffect(() => {
    const offMessage = messaging().onMessage(async (m) => {
      if (isMoneyPush(m?.data?.type)) {
        // The server sends the push right after saving; a short pause makes
        // sure the reload reads the saved state, not the moment before it.
        setTimeout(() => void reloadRef.current(), 800);
      }
    });

    let state = AppState.currentState;
    const appSub = AppState.addEventListener('change', (next) => {
      if (state.match(/inactive|background/) && next === 'active') void reloadRef.current();
      state = next;
    });

    return () => {
      offMessage();
      appSub.remove();
    };
  }, []);
}
