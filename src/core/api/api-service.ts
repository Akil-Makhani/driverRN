/**
 * Port of lib/services/api_service.dart.
 *
 * The Dart class had five near-identical methods (get/post/put/patch/delete)
 * that differed only in verb and whether a body was encoded. Here one private
 * `request` does the work and the five verbs are thin wrappers, so the header
 * and error handling exist once.
 *
 * Response handling matches _handleResponse exactly:
 *   200/201 → parsed JSON
 *   400     → BadRequestException(raw body)
 *   401/403/404/409 → UnauthorisedException(server `message`)
 *   500/other → FetchDataException
 */
import * as Application from 'expo-application';

import { API_BASE_URL, ApiUrls } from './endpoints';
import {
  BadRequestException,
  FetchDataException,
  UnauthorisedException,
} from './errors';
import { Strings } from '../constants/strings';
import { SLOW_AFTER_MS, useNetworkStatus } from '../network-status';
import { Preference } from '../storage/preference';

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

/**
 * Flutter's http package has no default timeout, so a dead network hung the
 * spinner forever. 30s matches the customer app and fails loudly instead.
 */
const DEFAULT_TIMEOUT_MS = 30000;

/**
 * Tiles Drop Saathi is for approved market drivers only. This code also ships
 * as BST Driver (own drivers), and one number can be both, so the server is
 * told which app is asking: with `market` it logs in the market account and
 * refuses an own driver's. BST Driver sends nothing and keeps the old lookup.
 */
const DRIVER_APP_HEADER: Record<string, string> =
  Application.applicationId === 'com.tilesdrop.partner' ? { 'X-Driver-App': 'market' } : {};

/**
 * Tells the server this build posts the offer notification itself (with the
 * siren, the spoken offer and the Mute button — see notification-manager), so
 * offer pushes should come data-only. A push with a notification block is also
 * shown by FCM on its own, which put two notifications on the phone: FCM's,
 * ringing its channel siren, and the app's. A header rather than a body field
 * because bst-api rejects unknown body keys (Joi), and an older server simply
 * ignores it and keeps sending the old push. The server stores it on token
 * registration (PUT /driver/account/fcm-token) and on login.
 */
const OFFER_PUSH_HEADER: Record<string, string> = { 'X-Offer-Push': 'data' };

/**
 * Called when the server stops accepting this phone's token.
 *
 * The server keeps one session per driver: logging in on a second phone
 * replaces the first phone's token, and every call the first phone makes after
 * that is a 401. Those used to surface as a stray error message while the
 * first phone stayed on the dashboard, looking signed in — so one number was
 * in use on two phones at once. The auth store registers the handler (this
 * file cannot import it without a cycle) and signs the phone out.
 */
let onSessionEnded: (() => void) | null = null;

export function setSessionEndedHandler(handler: () => void): void {
  onSessionEnded = handler;
}

async function request<T = any>(
  method: Method,
  url: string,
  body?: unknown,
): Promise<T> {
  const fullUrl = `${API_BASE_URL}${url}`;
  const token = Preference.getAccessToken();

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    ...DRIVER_APP_HEADER,
    ...OFFER_PUSH_HEADER,
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);
  // Still waiting after a few seconds: say so now, rather than leaving the
  // driver looking at a spinner until the thirty-second timeout.
  const slowTimer = setTimeout(
    () => useNetworkStatus.getState().setStatus('slow'),
    SLOW_AFTER_MS,
  );
  const startedAt = Date.now();

  const init: RequestInit = { method, headers, signal: controller.signal };
  if (body !== undefined && body !== null && method !== 'GET' && method !== 'DELETE') {
    init.body = JSON.stringify(body);
  }

  if (__DEV__) {
    console.log(`API ${method}: ${fullUrl}`);
    if (body) console.log('Request body:', body);
  }

  let response: Response;
  let text: string;
  try {
    response = await fetch(fullUrl, init);
    text = await response.text();
  } catch (e) {
    // Abort (timeout) and transport failures both land here. Dart surfaced
    // these by rethrowing the SocketException; the stores only need one type.
    // The message is what the driver reads, so it is in their language.
    const timedOut = (e as Error)?.name === 'AbortError';
    useNetworkStatus.getState().setStatus(timedOut ? 'slow' : 'offline');
    throw new FetchDataException(timedOut ? Strings.networkSlowMessage : Strings.networkOfflineMessage);
  } finally {
    clearTimeout(timer);
    clearTimeout(slowTimer);
  }
  // Any answer at all means the network is up; a late one means it is weak.
  useNetworkStatus
    .getState()
    .setStatus(Date.now() - startedAt > SLOW_AFTER_MS ? 'slow' : 'ok');

  if (__DEV__) console.log(`${url} → ${response.status} ${text}`);

  const parse = (): any => {
    if (!text) return null;
    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  };

  // The server's machine-readable error tag, when it sends one. Callers that
  // must branch on *which* failure it was (a lost broadcast race vs a dead
  // session) read this rather than string-matching the human message.
  const errorCode = (): string | undefined => {
    const parsed = parse();
    return parsed && typeof parsed === 'object' && typeof parsed.code === 'string'
      ? parsed.code
      : undefined;
  };

  switch (response.status) {
    case 200:
    case 201:
      return parse() as T;

    case 400:
      throw new BadRequestException(text, 400, errorCode());

    case 401:
    case 403:
    case 404:
    case 409:
    // 410 Gone joins the group for expired job offers: the offer was real, the
    // driver was simply too late. Same "show the server's message" handling.
    case 410:
    // 422: a value the server refused (e.g. a wrong delivery code), and 429:
    // too many tries. Both carry a sentence written for the driver.
    case 422:
    case 429: {
      const parsed = parse();
      const message =
        parsed && typeof parsed === 'object' && typeof parsed.message === 'string'
          ? parsed.message
          : text;
      // Only a call that carried a token can lose its session. The
      // registration routes answer 401 with `needsOtp` when the number's OTP
      // proof has gone stale, which has nothing to do with being signed in.
      if (response.status === 401 && token && !parsed?.data?.needsOtp) {
        onSessionEnded?.();
      }
      throw new UnauthorisedException(
        message,
        response.status,
        errorCode(),
        parsed && typeof parsed === 'object' ? parsed.data : undefined,
      );
    }

    default:
      if (__DEV__) console.log(`Unexpected status ${response.status} from ${url}`);
      throw new FetchDataException(Strings.serverErrorMessage, response.status);
  }
}

/**
 * Whether the server can be reached at all, for the network banner to find out
 * when a bad connection has come back. Any HTTP answer counts, including an
 * error status: the question is the network, not the endpoint.
 */
export async function checkConnection(): Promise<void> {
  try {
    await request('GET', ApiUrls.profile);
  } catch {
    // request() has already recorded the outcome.
  }
}

export const ApiService = {
  get: <T = any>(url: string) => request<T>('GET', url),
  post: <T = any>(url: string, body?: unknown) => request<T>('POST', url, body),
  put: <T = any>(url: string, body?: unknown) => request<T>('PUT', url, body),
  patch: <T = any>(url: string, body?: unknown) => request<T>('PATCH', url, body),
  delete: <T = any>(url: string) => request<T>('DELETE', url),
} as const;
