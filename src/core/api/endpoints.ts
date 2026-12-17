/** 1:1 port of lib/services/api_urls.dart. */
import Constants from 'expo-constants';
import { NativeModules } from 'react-native';

// Staging: https://staging-api.theallwaysdigital.com/v2
// Prod:    https://api.bstm.in/v2
//
// Staging is the default because it is the only deployment carrying the driver
// registration endpoints; api.bstm.in still answers 404 for all of them, so a
// build pointed there cannot register anyone. Move this back to prod once the
// registration branch is deployed there.
//
// Point at a local bst-api by setting EXPO_PUBLIC_API_URL in .env — on the
// Android emulator use http://10.0.2.2:3000/v2, since localhost there is the
// emulated device itself, not the host machine.
//
// Or write METRO_HOST in place of the address (http://METRO_HOST:3000/v2) and
// it becomes, at runtime, whichever address this bundle was loaded from. A
// development Mac's Wi-Fi address changes whenever the router hands out a new
// lease; with a fixed IP in .env every such change left phones loading the
// bundle fine but calling an API that was no longer there.
const METRO_HOST = 'METRO_HOST';

/** The host Metro served this bundle from, e.g. "192.168.1.61". Dev builds only. */
function metroHost(): string | null {
  const hostUri = Constants.expoConfig?.hostUri; // "192.168.1.61:8082"
  if (hostUri) return hostUri.split(':')[0];
  const scriptURL: string | undefined =
    NativeModules.SourceCode?.getConstants?.().scriptURL ?? NativeModules.SourceCode?.scriptURL;
  return scriptURL?.match(/^https?:\/\/([^/:]+)/)?.[1] ?? null;
}

const withMetroHost = (url: string): string =>
  url.includes(METRO_HOST) ? url.replace(METRO_HOST, metroHost() ?? 'localhost') : url;

export const API_BASE_URL = withMetroHost(
  process.env.EXPO_PUBLIC_API_URL ?? 'https://staging-api.theallwaysdigital.com/v2',
);

/**
 * Socket.IO origin for the live dispatch channel (job offers, race results,
 * location streaming).
 *
 * Deliberately the bare origin, not `API_BASE_URL`: Socket.IO appends its own
 * `/socket.io/` path, and the `/v2` REST prefix is not part of it. Defaulting
 * off `API_BASE_URL` keeps a local `.env` override working with one variable —
 * point `EXPO_PUBLIC_API_URL` at your machine and the socket follows.
 */
export const SOCKET_URL = process.env.EXPO_PUBLIC_SOCKET_URL
  ? withMetroHost(process.env.EXPO_PUBLIC_SOCKET_URL)
  : API_BASE_URL.replace(/\/v2\/?$/, '');

export const DOWNLOAD_IMAGE_BASE_URL = 'https://dcaut6thq5oko.cloudfront.net/';

/**
 * Absolute URL for a server-supplied attachment path. The API returns bare
 * keys ("<tripId>/invoice/x.jpg"), but guard against already-absolute values
 * so we never produce ".../https://...".
 */
export function downloadUrl(path?: string | null): string {
  if (!path) return '';
  const lower = path.toLowerCase();
  const isAbsolute = lower.startsWith('http://') || lower.startsWith('https://');
  return isAbsolute ? path : `${DOWNLOAD_IMAGE_BASE_URL}${path}`;
}

export const ApiUrls = {
  sendOTP: '/driver/account/send-login-otp',
  verifyOTP: '/driver/account/verify-otp-login',
  logout: '/driver/account/logout',
  deleteAccount: '/driver/account/delete-account',
  profile: '/driver/account/profile',
  /** The driver's own photo, from Profile: an upload link, then the key (or null). */
  profilePhotoUploadUrl: '/driver/account/photo/upload-url',
  profilePhoto: '/driver/account/photo',
  /**
   * Tiles Drop "Complete your details": what is on file (GET), an upload link
   * for one document photo, and saving what was filled in (PATCH).
   */
  driverDetails: '/driver/account/details',
  driverDetailsUploadUrl: '/driver/account/details/upload-url',
  language: '/driver/account/language',
  /** Re-registers this device's push token; see UserRepository.registerFcmToken. */
  fcmToken: '/driver/account/fcm-token',
  duty: '/driver/duty',
  /** The oldest build allowed to run (force update); no auth. */
  appVersion: '/driver/app-version',
  listTrips: '/driver/trips',
  history: '/driver/trips/history/',
  getNotification: '/driver/notifications/',
  notificationCount: '/driver/notifications/count',
  notificationClick: '/driver/notifications/clicked/',
  clearedAll: '/driver/notifications/clear-all',
  notificationDelete: '/driver/notifications/',
  notificationDeleteMany: '/driver/notifications/delete-many',
  deliverAll: '/driver/trips/delivered-all',
  uploadUrl: '/driver/documents/upload-url',
  deleteDocument: '/driver/documents?fileKey=',
  getProduct: '/driver/trips/products/all',
  logLocation: '/driver/locations',
  /** Earnings per delivered tempo trip and the office's payments (sidebar > Wallet). */
  wallet: '/driver/wallet',
  /** Withdraw from the wallet; the office pays every Tuesday. */
  withdrawals: '/driver/withdrawals',
  withdrawPayoutDetails: '/driver/withdrawals/payout-details',
  withdrawQrUploadUrl: '/driver/withdrawals/qr-upload-url',
  withdrawCancel: (id: string) => `/driver/withdrawals/${id}/cancel`,
  /** Ring first on every order; paid from the wallet or to the office. */
  subscription: '/driver/subscription',
  subscriptionPayFromWallet: '/driver/subscription/pay-from-wallet',
  subscriptionPayOnline: '/driver/subscription/pay-online',
  subscriptionVerifyOnline: (id: string) => `/driver/subscription/pay-online/${id}/verify`,
  subscriptionAwaitOnline: (id: string) => `/driver/subscription/pay-online/${id}/await`,
  subscriptionUpiLinks: (id: string) => `/driver/subscription/pay-online/${id}/upi-links`,
  subscriptionSubscribe: '/driver/subscription/subscribe',
  subscriptionCancel: '/driver/subscription/cancel',
  subscriptionMandateLinks: (id: string) => `/driver/subscription/mandate/${id}/upi-links`,
  subscriptionMandateCollect: (id: string) => `/driver/subscription/mandate/${id}/collect`,
  subscriptionMandateAwait: (id: string) => `/driver/subscription/mandate/${id}/await`,
  subscriptionAutopayOn: '/driver/subscription/autopay/on',
  subscriptionAutopayOff: '/driver/subscription/autopay/off',

  // Pre-account registration. These are the only endpoints that carry no
  // Authorization header — a driver applying for an account has no token yet,
  // which is the whole point of the flow.
  // The OTP pair is separate from sendOTP/verifyOTP above: those refuse a
  // number with no account, which is every driver who is about to register.
  registerSendOtp: '/driver/registration/send-otp',
  registerVerifyOtp: '/driver/registration/verify-otp',
  register: '/driver/registration',
  // Files a registration the moment its OTP verifies, with nothing but the
  // number — so a driver who has no papers on them is in the queue rather than
  // stranded on a form they cannot finish. The record is Pending and
  // incomplete; an admin cannot decide on it until the details arrive.
  registerStart: '/driver/registration/start',
  // The details, whenever the driver gets round to them. Same body `register`
  // takes minus the mobile number, which the record already holds — a PATCH
  // rather than a second POST because the record it completes already exists.
  registerDetails: '/driver/registration/details',
  // Trades an approved registration for a session, using the secret this
  // device sent when it submitted — so approval opens the app instead of a
  // login screen. Public like the rest, but the secret is the credential.
  registerSession: '/driver/registration/session',
  lookupVehicle: '/driver/registration/lookup/vehicle',
  lookupLicence: '/driver/registration/lookup/driver',
  // Pre-signed S3 PUT for one of the four document photos. Only answers for a
  // number whose OTP has just verified — 401 otherwise, same as `register`.
  registerDocumentUploadUrl: '/driver/registration/documents/upload-url',

  // ── Broadcast dispatch ─────────────────────────────────────
  // Offers reach the app over the socket; these exist so a driver who was
  // offline, backgrounded, or mid-reconnect still sees what is open, and so
  // accept/reject go over HTTP where the response is the authoritative
  // won/lost answer rather than a fire-and-forget emit.
  openJobs: '/driver/jobs/open',
  /** Test location screen (Driver Access drivers): this driver's km from each pickup. */
  testPickupKm: '/driver/jobs/test-pickup-km',
  jobAccept: (jobId: string) => `/driver/jobs/${jobId}/accept`,
  jobReject: (jobId: string) => `/driver/jobs/${jobId}/reject`,
  /** Batched location fixes, the fallback path when the socket is down. */
  locationPing: '/driver/location',

  // Path builders for the endpoints Flutter interpolated at the call site.
  registrationStatus: (mobileNo: string) =>
    `/driver/registration/status?mobileNo=${encodeURIComponent(mobileNo)}`,
  tripDetails: (tripId: string) => `/driver/trips/${tripId}`,
  /** The trip's LR as view/download links; see DashboardRepository.getTripLr. */
  tripLr: (tripId: string) => `/driver/trips/${tripId}/lr`,
  /** What cancelling this trip would cost the driver; see TripCancelInfo. */
  tripCancelInfo: (tripId: string) => `/driver/trips/${tripId}/cancel-info`,
  /** Road route from the driver (lat/lng) to the trip's pickup or drop. */
  tripRoute: (tripId: string, lat: number, lng: number) =>
    `/driver/trips/${tripId}/route?lat=${lat}&lng=${lng}`,
  /**
   * Payment at the door (single-pickup tempo orders): what the customer owes
   * and whether they've paid — with a QR's paymentId, checked with Cashfree.
   */
  tripPayment: (tripId: string, paymentId?: string) =>
    `/driver/trips/${tripId}/payment${paymentId ? `?paymentId=${encodeURIComponent(paymentId)}` : ''}`,
  /** A fresh UPI QR for the whole order, paid to Tiles Drop. */
  tripPaymentQr: (tripId: string) => `/driver/trips/${tripId}/payment/qr`,
  /** The QR and a pay link, sent to the customer's own WhatsApp. */
  tripPaymentShare: (tripId: string) => `/driver/trips/${tripId}/payment/share`,
  /** Checks the customer's 6-digit delivery code from Confirm Delivery. */
  tripDeliveryCodeCheck: (tripId: string) => `/driver/trips/${tripId}/delivery-code/check`,
  tripStatus: (tripId: string, status: string) =>
    `/driver/trips/${tripId}/${status}`,
  notificationPage: (page: number, perPage: number) =>
    `/driver/notifications/${page}/${perPage}`,
  historyPage: (page: number, perPage: number) =>
    `/driver/trips/history/${page}/${perPage}`,
  /** Trips this driver cancelled — the Cancelled Trips screen. */
  cancelledPage: (page: number, perPage: number) =>
    `/driver/trips/cancelled/${page}/${perPage}`,
  /** Offers this driver declined — the Rejected tab of that screen. */
  rejectedPage: (page: number, perPage: number) =>
    `/driver/jobs/rejected/${page}/${perPage}`,
} as const;
