/** Port of lib/screens/trip_detail/view/trip_detail.dart. */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { type ComponentProps, useEffect, useRef, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ActionConfirmDialog } from '@/components/action-confirm-dialog';
import { AppBar } from '@/components/app-bar';
import { OverflowMenu } from '@/components/overflow-menu';
import { AppColors, Primary, TextShade } from '@/core/constants/colors';
import {
  DocumentType,
  type DocumentTypeValue,
  TripStatus,
  TripStatusNumber,
} from '@/core/constants/enums';
import { Strings } from '@/core/constants/strings';
import { Typography } from '@/core/constants/typography';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { DispatchSocket, SocketEvent } from '@/core/realtime/socket';
import { DashboardRepository } from '@/core/services/dashboard-repository';
import { formatRupees } from '@/core/utils/number-format';
import {
  activeDestination,
  canShowRoute,
  ensureLocationPermission,
  openRoute,
} from '@/core/utils/maps';
import { cancelNoticeFrom, useCancelNoticeStore } from '@/features/dashboard/cancel-notice';
import { useDashboardStore } from '@/features/dashboard/dashboard-store';
import { BottomActionBar } from '@/features/trip/bottom-action-bar';
import {
  type CancelInfoState,
  CancelTripDialog,
  cancelLimitText,
} from '@/features/trip/cancel-trip-dialog';
import { CollectPaymentCard } from '@/features/trip/collect-payment-card';
import { CompanyDetails } from '@/features/trip/company-details';
import {
  ConfirmDeliverySheet,
  type DeliveredLine,
} from '@/features/trip/confirm-delivery-sheet';
import { ConfirmLoadSheet } from '@/features/trip/confirm-load-sheet';
import { KnowMoreSheet } from '@/features/trip/know-more-sheet';
import { LrDocument } from '@/features/trip/lr-document';
import { LoadTabs } from '@/features/trip/load-tabs';
import { OrderDetails } from '@/features/trip/order-details';
import { PickupLoadingDetail } from '@/features/trip/pickup-loading-detail';
import { ShipmentStatusTracker } from '@/features/trip/shipment-status-tracker';
import { TripLiveMap } from '@/features/trip/trip-live-map';
import { CancelledStatusBanner, TripStatusTopView } from '@/features/trip/trip-status-top-view';
import { TripEarningCard } from '@/features/trip/trip-earning-card';
import { DeliveryCelebration } from '@/features/trip/delivery-celebration';
import { PhotoViewer } from '@/features/trip/photo-viewer';
import { asFileList, useTripDetailStore } from '@/features/trip/trip-detail-store';
import type { PhotoSlot } from '@/features/trip/trip-photo-slots';
import { useNearPlace } from '@/features/trip/use-near-place';
import { TruckLoader } from '@/components/truck-loader';
import { formatTimestamp } from '@/core/utils/date-format';
import { themed } from '@/core/theme/themed';

export default function TripDetailScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [knowMoreOpen, setKnowMoreOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelCharge, setCancelCharge] = useState<CancelInfoState>({ status: 'loading' });
  /** Reason picked, waiting on the "₹X penalty will be charged" popup. */
  const [penaltyAsk, setPenaltyAsk] = useState<{ reason: string; charge: number } | null>(null);
  const [deliverOpen, setDeliverOpen] = useState(false);
  /** Delivered went through: fireworks, then home. */
  const [celebrating, setCelebrating] = useState(false);
  /** What the Confirm Delivery sheet handed over, sent with Delivered. */
  const deliveredLines = useRef<DeliveredLine[] | undefined>(undefined);
  /** The customer's delivery code, checked by the sheet, sent with Delivered. */
  const deliveryCode = useRef<string | undefined>(undefined);
  /**
   * The payment QR card is up (a single-pickup tempo order, just invoiced):
   * after the fireworks the driver stays here to show it to the customer,
   * instead of going home.
   */
  const collectShowing = useRef(false);

  const isLoading = useTripDetailStore((s) => s.isLoading);
  const trip = useTripDetailStore((s) => s.tripDetailData);
  const tripCount = useTripDetailStore((s) => s.tripCount);
  const files = useTripDetailStore((s) => s.files);
  const products = useDashboardStore((s) => s.products);

  // The server finishes an accepted offer's paperwork (tempo, LR number) a
  // few seconds after answering the accept, then says so; refetch then. Only
  // sent right after an accept, before anything is being edited here.
  useEffect(
    () =>
      DispatchSocket.on(SocketEvent.tripUpdated, (payload: any) => {
        if (String(payload?.tripId) !== String(id)) return;
        void useTripDetailStore.getState().getTrip(id, useDashboardStore.getState().products);
      }),
    [id],
  );

  /**
   * This visit's first fetch. Until it is in, the store may still hold the
   * trip opened before (or an older copy of this one), so the speedometer
   * covers the page rather than showing stale details.
   */
  const [firstLoad, setFirstLoad] = useState(true);

  useEffect(() => {
    setFirstLoad(true);
    void useTripDetailStore
      .getState()
      .getTrip(id, products)
      .finally(() => setFirstLoad(false));
    // Clear the previous trip's attachments and charges on unmount, matching
    // the Flutter deactivate() hook.
    return () => useTripDetailStore.getState().clearFiles();
    // Deliberately keyed on the trip id only: `products` arriving later must
    // not refetch and clobber edits in progress.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const status = trip?.statusNumber ?? TripStatusNumber.assigned;
  // Delivered and cancelled trips have no bottom bar, so the page runs down
  // behind the phone's navigation buttons; keep its last card clear of them.
  const insets = useSafeAreaInsets();
  const hasActionBar =
    status === TripStatusNumber.assigned ||
    status === TripStatusNumber.accepted ||
    status === TripStatusNumber.pickup ||
    status === TripStatusNumber.inTransit;
  const isCancelled = status === CANCELLED || trip?.state?.code === 'rejected';
  /**
   * The furthest step a cancelled trip really got to (Accept, Pickup...), from
   * its history: status 6 is past Delivered, which would tick every step.
   */
  const reachedBeforeCancel = isCancelled
    ? (trip?.historyCompact ?? []).reduce<number>(
        (max, h) =>
          h.statusNumber != null && h.statusNumber <= TripStatusNumber.delivered
            ? Math.max(max, h.statusNumber)
            : max,
        TripStatusNumber.assigned,
      )
    : status;
  /** At the drop: In Transit, with Mark Reached already pressed. */
  const isReached = status === TripStatusNumber.inTransit && Boolean(trip?.reachedAt);

  /**
   * Handing an accepted trip back is offered on tempo trips only, and only
   * before Vehicle There — the server enforces the same window. Computed here
   * rather than inside the action bar because the app bar's menu needs it too.
   */
  const canCancel =
    trip?.orderKind === 'tempo' && status === TripStatusNumber.accepted;

  /**
   * The load confirmed at pickup, which a tempo driver adjusts at Delivered.
   * Truck deliveries are recorded by the office, so they keep the plain
   * confirm dialog.
   */
  const isTempo = trip?.orderKind === 'tempo';
  const loadedLines = isTempo ? (trip.productDifferences?.dispatched ?? []) : [];
  /** VEHICLE THERE waits until the driver is actually at the pickup. */
  const nearPlace = useNearPlace(
    trip?.pickupAddress,
    'pickup',
    status === TripStatusNumber.accepted,
  );

  /**
   * Back to the dashboard once a step has landed: the driver's next move is
   * on another trip or another order, not on this screen. dismissTo pops to
   * the dashboard already underneath, and puts one there when the trip was
   * opened from a notification with nothing below it.
   */
  const goHome = () => router.dismissTo('/dashboard');

  /** Resolves whether the server took the change. */
  const changeStatus = async (
    next: string,
    goBack = false,
    body?: Record<string, unknown>,
  ): Promise<boolean> => {
    const result = await useTripDetailStore.getState().statusChanged(id, next, body);
    if (!result.ok) {
      // Mostly the cancel-after-Vehicle-There refusal, which carries a
      // sentence written for the driver; keep them on the trip either way.
      Alert.alert(
        next === TripStatus.rejected ? Strings.cancelTripFailed : Strings.tripActionFailed,
        result.message,
      );
      return false;
    }
    // The dashboard refetches on focus, so a decline can just pop.
    if (goBack) router.back();
    return true;
  };

  /**
   * The step waiting on "Are you sure?". Vehicle There, In Transit and
   * Delivered each tell the office and the customer the moment they land, and
   * none can be undone from the app, so a stray tap on the bottom bar — which a
   * driver presses from memory, often while moving — must not be enough.
   */
  const [pendingStep, setPendingStep] = useState<ForwardStep | null>(null);
  /**
   * The step the dialog last showed. Closing clears pendingStep at once, but the
   * dialog fades out over a few frames; drawing from this keeps its words and
   * colour in place for that fade instead of flashing to a blank card.
   */
  const lastStep = useRef<ForwardStep>('vehicleThere');
  if (pendingStep) lastStep.current = pendingStep;
  /**
   * Set while a confirmed step is on its way. A second tap during the request
   * used to send the same step twice, and the server refused the repeat
   * ("Invalid status transition from inTransit to inTransit").
   */
  const stepInFlight = useRef(false);
  /** Shows the "saving" overlay while a step or the loading is on its way. */
  const [busy, setBusy] = useState(false);

  const runStep = async (step: ForwardStep) => {
    setPendingStep(null);
    if (stepInFlight.current) return;
    stepInFlight.current = true;
    setBusy(true);
    try {
      if (step === 'vehicleThere') {
        if (await changeStatus(TripStatus.pickup)) goHome();
      } else if (step === 'inTransit') {
        await useTripDetailStore.getState().inTransit(id, TripStatus.inTransit);
        // Loaded and leaving: the next thing the driver needs is the way to
        // the drop, so hand them straight to it rather than make them find the
        // button. Only once the server has the trip In Transit. The app goes
        // home behind Maps, so coming back from the drive lands on the
        // dashboard rather than on a trip that is done with for now.
        const after = useTripDetailStore.getState().tripDetailData;
        if ((after?.statusNumber ?? 0) >= TripStatusNumber.inTransit) {
          openDirections(after);
          goHome();
        }
      } else if (step === 'reached') {
        if (await changeStatus(TripStatus.reached)) goHome();
      } else {
        const delivered = deliveredLines.current;
        // The delivery photo and proof of delivery, which the sheet would not
        // let through without.
        const { files: photos } = useTripDetailStore.getState();
        const proof = isTempo
          ? {
              deliveryImages: asFileList(photos.delivery_image),
              proofOfDelivery: asFileList(photos.proof_of_delivery),
            }
          : {};
        const code = deliveryCode.current;
        const body = { ...(delivered ? { delivered } : {}), ...(code ? { deliveryCode: code } : {}), ...proof };
        if (
          await changeStatus(
            TripStatus.delivered,
            false,
            Object.keys(body).length ? body : undefined,
          )
        ) {
          // Fireworks first; its Done (or its own timer) goes home.
          setCelebrating(true);
        }
      }
    } finally {
      stepInFlight.current = false;
      setBusy(false);
    }
  };

  /** Confirm Load: saves the loaded quantities and charges, then goes home. */
  const saveLoading = async () => {
    if (stepInFlight.current) return;
    stepInFlight.current = true;
    setBusy(true);
    try {
      if (await useTripDetailStore.getState().updateTrip(id)) goHome();
      else Alert.alert(Strings.tripActionFailed);
    } finally {
      stepInFlight.current = false;
      setBusy(false);
    }
  };

  /**
   * Handing back a trip the driver already accepted. Offered only on tempo
   * trips and only before Vehicle There — the server enforces the same window,
   * this just stops the driver reaching for a button that would be refused.
   */
  const openCancel = () => {
    setCancelCharge({ status: 'loading' });
    setCancelOpen(true);
    // The cancel charge from Tempo App Setting and the wallet before/after,
    // read fresh each time so the popup shows what the server will take.
    void DashboardRepository.getCancelInfo(id)
      .then((info) => setCancelCharge({ status: 'ready', info }))
      .catch((e) => {
        if (__DEV__) console.log('getCancelInfo failed:', e);
        setCancelCharge({ status: 'failed' });
      });
  };

  /**
   * expectedCharge is the charge the popup showed; the server refuses the
   * cancel (409, with a sentence for the driver) if it has changed since.
   */
  const confirmCancel = async (reason: string, expectedCharge: number) => {
    setCancelOpen(false);
    // With a penalty, one more popup says so plainly before the cancel is sent.
    if (expectedCharge > 0) {
      // After the reason popup has faded out: iOS drops a Modal shown while
      // another is still closing.
      setTimeout(() => setPenaltyAsk({ reason, charge: expectedCharge }), 350);
      return;
    }
    await sendCancel(reason, expectedCharge);
  };

  const sendCancel = async (reason: string, expectedCharge: number) => {
    // Once cancelled, straight to the dashboard. When the cancel counts
    // (an accepted trip) or cost a penalty, the dashboard's sheet says how
    // many trips were cancelled this period, how many the limit still
    // allows, and what was taken (features/dashboard/cancel-notice.tsx).
    const info = cancelCharge.status === 'ready' ? cancelCharge.info : null;
    const ok = await changeStatus(TripStatus.rejected, false, {
      reason,
      expectedCharge,
    });
    if (!ok) return;
    const notice = cancelNoticeFrom(info, expectedCharge);
    if (notice) useCancelNoticeStore.getState().show(notice);
    goHome();
  };

  // Routes from the driver's current location to wherever the trip is headed
  // next — the pickup until the load is In Transit, the drop after. The API
  // sends address components rather than coordinates, so the link is built
  // from text and geocoded by Maps.
  // Permission is normally granted at the On Duty toggle; asking again here
  // covers a refusal or revocation. Routing proceeds regardless.
  // `target` is for a caller that has just changed the trip and cannot wait
  // for this render's `trip` to catch up.
  const openDirections = (target: typeof trip = trip) => {
    void (async () => {
      await ensureLocationPermission();
      await openRoute(activeDestination(target));
    })();
  };

  return (
    <View style={styles.screen}>
      <AppBar
        title={`${Strings.trip}: ${String(tripCount).padStart(2, '0')}`}
        leading="back"
        onLeadingPress={() => router.back()}
        variant="white"
        centerTitle={false}
        actions={
          canCancel ? (
            <OverflowMenu
              accessibilityLabel={Strings.moreOptions}
              items={[
                {
                  title: Strings.cancelTripMenu,
                  icon: 'close-circle-outline',
                  destructive: true,
                  onPress: openCancel,
                },
              ]}
            />
          ) : undefined
        }
      />

      {(isLoading || firstLoad) && trip == null ? (
        <View style={styles.center}>
          <TruckLoader />
        </View>
      ) : (
        <>
          {/* Outside the ScrollView so the earning stays pinned at the top
              while the rest of the trip scrolls under it. */}
          <TripEarningCard details={trip} />

          <ScrollView
            contentContainerStyle={[
              styles.content,
              !hasActionBar && { paddingBottom: 40 + insets.bottom },
            ]}
          >
            <View style={styles.divider} />
            {/* Delivered, single-pickup tempo order: the whole order's UPI QR
                for the customer to scan, paid to Tiles Drop (not the driver). */}
            <CollectPaymentCard
              tripId={id}
              delivered={status === TripStatusNumber.delivered}
              onStateChange={(showing) => {
                collectShowing.current = showing;
              }}
            />
            {/* The customer (or the office's Cancel Order) called the order
                off after this driver accepted: what the wasted trip paid
                them, in green. */}
            {trip?.statusNumber === CANCELLED && (trip.cancelPay ?? 0) > 0 ? (
              <View style={[styles.penaltyBanner, styles.refundBanner]}>
                <MaterialCommunityIcons name="wallet-plus-outline" size={24} color={AppColors.success500} />
                <View style={styles.penaltyBody}>
                  <Text style={[styles.penaltyTitle, styles.refundTitle]}>
                    {`${Strings.cancelPayLabel}  +${Strings.rupeesSign}${formatRupees(trip.cancelPay)}`}
                  </Text>
                  <Text style={[styles.penaltyText, styles.refundText]}>
                    {(trip.cancelPayBy === 'admin-cancel'
                      ? trip.cancelPayStage === 'vehicleThere'
                        ? Strings.cancelPayAdminVehicleThere
                        : Strings.cancelPayAdminAccepted
                      : trip.cancelPayStage === 'vehicleThere'
                        ? Strings.cancelPayVehicleThere
                        : Strings.cancelPayAccepted
                    ).replace('{amount}', formatRupees(trip.cancelPay))}
                  </Text>
                </View>
              </View>
            ) : null}
            {/* A trip the driver cancelled after accepting: what it cost them. */}
            {/* ...and, above it in green, what the office gave back of it. */}
            {trip?.statusNumber === CANCELLED &&
            (trip.cancelCharge ?? 0) > 0 &&
            (trip.cancelChargeRefunded ?? 0) > 0 ? (
              <View style={[styles.penaltyBanner, styles.refundBanner]}>
                <MaterialCommunityIcons name="cash-refund" size={24} color={AppColors.success500} />
                <View style={styles.penaltyBody}>
                  <Text style={[styles.penaltyTitle, styles.refundTitle]}>
                    {`${Strings.penaltyRefundedLabel}  +${Strings.rupeesSign}${formatRupees(trip.cancelChargeRefunded)}`}
                  </Text>
                  <Text style={[styles.penaltyText, styles.refundText]}>
                    {((trip.cancelChargeRefunded ?? 0) >= (trip.cancelCharge ?? 0)
                      ? Strings.penaltyRefundedFull
                      : Strings.penaltyRefundedPart
                    )
                      .replace('{amount}', formatRupees(trip.cancelChargeRefunded))
                      .replace('{charge}', formatRupees(trip.cancelCharge))}
                  </Text>
                  {formatTimestamp(trip.cancelChargeRefundedAt) ? (
                    <Text style={styles.refundDate}>{formatTimestamp(trip.cancelChargeRefundedAt)}</Text>
                  ) : null}
                </View>
              </View>
            ) : null}
            {trip?.statusNumber === CANCELLED && (trip.cancelCharge ?? 0) > 0 ? (
              <View style={styles.penaltyBanner}>
                <MaterialCommunityIcons name="wallet-outline" size={22} color={AppColors.error500} />
                <View style={styles.penaltyBody}>
                  <Text style={styles.penaltyTitle}>
                    {`${Strings.cancelPenaltyLabel}  -${Strings.rupeesSign}${formatRupees(trip.cancelCharge)}`}
                  </Text>
                  <Text style={styles.penaltyText}>
                    {Strings.cancelPenaltyTaken.replace('{amount}', formatRupees(trip.cancelCharge))}
                  </Text>
                </View>
              </View>
            ) : null}
            {isCancelled ? (
              <CancelledStatusBanner
                cancelledBy={trip?.cancelledBy}
                cancelKind={trip?.cancelKind}
                stateLabel={trip?.state?.label}
                reason={trip?.rejectedReason}
              />
            ) : (
              <TripStatusTopView
                status={status}
                isReached={isReached}
                onKnowMorePress={() => setKnowMoreOpen(true)}
              />
            )}
            <ShipmentStatusTracker
              status={reachedBeforeCancel}
              cancelled={isCancelled}
              vehicleReached={isReached}
            />

            {/* Renders itself away outside accepted…in-transit, so the trip
                screen does not need to duplicate that condition. */}
            <TripLiveMap trip={trip} />

            {/* The LR is what a gate or a checkpoint asks for, so it sits right
                under the trip's progress (and its map), above the order detail.
                Renders nothing until an LR has been issued. */}
            <View style={styles.lrSection}>
              <LrDocument tripId={id} lrNumber={trip?.lrNumber} />
            </View>

            {/* Each block is its own card (features/trip/section-card). */}
            <OrderDetails details={trip} />
            {/* Customer's order and the driver's load, one table with tabs. */}
            <LoadTabs details={trip} />

            {trip?.isOrderLoaded && (
              <PickupLoadingDetail
                details={trip}
                files={files}
                onUpload={(documentType) =>
                  void useTripDetailStore
                    .getState()
                    .pickAndUpload(id, documentType as DocumentTypeValue)
                }
                onDelete={(documentType, key) =>
                  void useTripDetailStore
                    .getState()
                    .removeAttachment(documentType as DocumentTypeValue, key)
                }
              />
            )}

            <CompanyDetails details={trip} />
          </ScrollView>

          <ActionBar
            status={status}
            canRoute={canShowRoute(activeDestination(trip))}
            isOrderLoaded={trip?.isOrderLoaded ?? false}
            isReached={isReached}
            nearPlace={nearPlace.near}
            placeDistanceM={nearPlace.distanceM}
            onDecline={() => void changeStatus(TripStatus.rejected, true)}
            onAccept={() => void changeStatus(TripStatus.accepted)}
            onDirections={() => openDirections()}
            onVehicleThere={() => setPendingStep('vehicleThere')}
            onConfirmLoading={() => setSheetOpen(true)}
            onInTransit={() => setPendingStep('inTransit')}
            onReached={() => setPendingStep('reached')}
            onDelivered={() => {
              // A tempo driver first says what was actually handed over; the
              // sheet's CONFIRM then asks the usual "are you sure?".
              deliveredLines.current = undefined;
              deliveryCode.current = undefined;
              // Every tempo trip goes through the sheet: it asks for the
              // customer's delivery code, which Delivered needs.
              if (isTempo || loadedLines.length > 0) setDeliverOpen(true);
              else setPendingStep('delivered');
            }}
          />
        </>
      )}

      <ActionConfirmDialog
        visible={pendingStep != null}
        {...STEP_CONFIRM()[pendingStep ?? lastStep.current]}
        cancelLabel={Strings.confirmNotYet}
        onConfirm={() => {
          if (pendingStep) void runStep(pendingStep);
        }}
        onCancel={() => setPendingStep(null)}
      />

      <ActionConfirmDialog
        visible={penaltyAsk !== null}
        tone="danger"
        icon="alert-circle-outline"
        label={Strings.cancelPenaltyLabel}
        title={Strings.cancelPenaltyAskTitle.replace('{amount}', formatRupees(penaltyAsk?.charge ?? 0))}
        message={Strings.cancelPenaltyAskBody.replace('{amount}', formatRupees(penaltyAsk?.charge ?? 0))}
        details={(() => {
          if (cancelCharge.status !== 'ready') return undefined;
          const { info } = cancelCharge;
          const lines: string[] = [];
          if (info.walletBalance !== undefined && info.balanceAfter !== undefined) {
            lines.push(
              Strings.cancelChargeBalance
                .replace('{now}', formatRupees(info.walletBalance))
                .replace('{after}', formatRupees(info.balanceAfter)),
            );
          }
          // Tempo App Setting's cancel limit: how many are left after this.
          const limit = cancelLimitText(info);
          if (limit) lines.push(limit);
          return lines.length ? lines : undefined;
        })()}
        cancelLabel={Strings.cancelTripDismiss}
        cancelIcon="arrow-left"
        confirmLabel={Strings.cancelPenaltyConfirm.replace('{amount}', formatRupees(penaltyAsk?.charge ?? 0))}
        confirmIcon="close-circle-outline"
        onConfirm={() => {
          const ask = penaltyAsk;
          setPenaltyAsk(null);
          if (ask) void sendCancel(ask.reason, ask.charge);
        }}
        onCancel={() => setPenaltyAsk(null)}
      />

      <CancelTripDialog
        visible={cancelOpen}
        charge={cancelCharge}
        onConfirm={(reason, expectedCharge) => void confirmCancel(reason, expectedCharge)}
        onCancel={() => setCancelOpen(false)}
      />

      <KnowMoreSheet
        visible={knowMoreOpen}
        status={status}
        isOrderLoaded={trip?.isOrderLoaded}
        onClose={() => setKnowMoreOpen(false)}
      />

      <ConfirmDeliverySheet
        visible={deliverOpen}
        loaded={loadedLines}
        hasFare={trip?.driverPayout != null}
        tripId={id}
        photoSlots={DELIVERY_PHOTOS()}
        needsCode={isTempo}
        onCancel={() => setDeliverOpen(false)}
        onConfirm={(lines, code) => {
          setDeliverOpen(false);
          deliveredLines.current = lines.length > 0 ? lines : undefined;
          deliveryCode.current = code;
          setPendingStep('delivered');
        }}
      />

      <ConfirmLoadSheet
        visible={sheetOpen}
        products={products}
        orderKind={trip?.orderKind}
        hasFare={trip?.driverPayout != null}
        tripId={id}
        photoSlots={isTempo ? LOAD_PHOTOS() : undefined}
        onCancel={() => setSheetOpen(false)}
        onConfirm={() => {
          setSheetOpen(false);
          void saveLoading();
        }}
      />

      <DeliveryCelebration
        visible={celebrating}
        earning={trip?.driverPayout}
        onDone={() => {
          if (!celebrating) return;
          setCelebrating(false);
          // The customer still has to pay: stay, with the QR on screen.
          if (collectShowing.current) return;
          goHome();
        }}
      />

      <PhotoViewer />

      {firstLoad && trip != null ? <TruckLoader fill veil /> : null}

      {busy ? (
        <TruckLoader overlay />
      ) : null}
    </View>
  );
}

/** Confirm Load's photos on a tempo trip. A function: Strings follow the language. */
const LOAD_PHOTOS = (): PhotoSlot[] => [
  { type: DocumentType.loadingImage, label: Strings.loadingPhoto },
  { type: DocumentType.invoice, label: Strings.companyInvoicePhoto },
  // Not every loading point hands out a weight slip, so it is the one photo
  // Confirm Load lets the driver skip (and comes last); the other two stay required.
  { type: DocumentType.weightSlip, label: Strings.weightSlipPhoto, optional: true },
];

/** Delivered's photos on a tempo trip. */
const DELIVERY_PHOTOS = (): PhotoSlot[] => [
  { type: DocumentType.deliveryImage, label: Strings.deliveryPhoto },
  { type: DocumentType.proofOfDelivery, label: Strings.proofOfDeliveryPhoto },
];

type ForwardStep = 'vehicleThere' | 'inTransit' | 'reached' | 'delivered';

/** What each forward step asks before it goes. */
const STEP_CONFIRM = (): Record<
  ForwardStep,
  Pick<
    ComponentProps<typeof ActionConfirmDialog>,
    'tone' | 'icon' | 'label' | 'title' | 'message' | 'confirmLabel' | 'confirmIcon'
  >
> => ({
  vehicleThere: {
    tone: 'primary',
    icon: 'map-marker-check',
    label: Strings.confirmVehicleThereLabel,
    title: Strings.confirmVehicleThereTitle,
    message: Strings.confirmVehicleThereBody,
    confirmLabel: Strings.confirmVehicleThereAction,
    confirmIcon: 'check',
  },
  // One colour for every step, the app's own: the icon and wording tell the
  // steps apart, and a change of colour read as a change of theme.
  inTransit: {
    tone: 'primary',
    icon: 'truck-fast',
    label: Strings.confirmInTransitLabel,
    title: Strings.confirmInTransitTitle,
    message: Strings.confirmInTransitBody,
    confirmLabel: Strings.confirmInTransitAction,
    confirmIcon: 'truck-delivery',
  },
  reached: {
    tone: 'primary',
    icon: 'map-marker-radius',
    label: Strings.confirmReachedLabel,
    title: Strings.confirmReachedTitle,
    message: Strings.confirmReachedBody,
    confirmLabel: Strings.confirmReachedAction,
    confirmIcon: 'check',
  },
  delivered: {
    tone: 'primary',
    icon: 'package-variant-closed-check',
    label: Strings.confirmDeliveredLabel,
    title: Strings.confirmDeliveredTitle,
    message: Strings.confirmDeliveredBody,
    confirmLabel: Strings.confirmDeliveredAction,
    confirmIcon: 'check-all',
  },
});

/**
 * Which actions the bottom bar offers, by trip status. Mirrors
 * setBottomViewForStatusScreen.
 */
function ActionBar({
  status,
  canRoute,
  isOrderLoaded,
  isReached,
  nearPlace,
  placeDistanceM,
  onDecline,
  onAccept,
  onDirections,
  onVehicleThere,
  onConfirmLoading,
  onInTransit,
  onReached,
  onDelivered,
}: {
  status: number;
  canRoute: boolean;
  isOrderLoaded: boolean;
  isReached: boolean;
  /** At the pickup (Accepted): see useNearPlace. */
  nearPlace: boolean;
  placeDistanceM: number | null;
  onDecline: () => void;
  onAccept: () => void;
  onDirections: () => void;
  onVehicleThere: () => void;
  onConfirmLoading: () => void;
  onInTransit: () => void;
  onReached: () => void;
  onDelivered: () => void;
}) {
  // Directions are offered whenever the destination resolves to an address:
  // the pickup while accepted, the drop once In Transit (activeDestination).
  const directions = canRoute ? { title: Strings.getDirection, onPress: onDirections } : undefined;
  /** "3.2 km" / "450 m" to the pickup or drop, for the hint; '' when unknown. */
  const away =
    placeDistanceM == null
      ? ''
      : placeDistanceM >= 1000
        ? `${(placeDistanceM / 1000).toFixed(1)} km`
        : `${placeDistanceM} m`;

  switch (status) {
    case TripStatusNumber.assigned:
      return (
        <BottomActionBar
          secondary={{ title: Strings.decline.toUpperCase(), onPress: onDecline }}
          primary={{ title: Strings.accept.toUpperCase(), onPress: onAccept }}
        />
      );

    case TripStatusNumber.accepted:
      // Directions are offered whenever both ends resolve to an address.
      // Cancelling lives in the app bar's overflow menu, not here — see
      // components/overflow-menu.tsx for why it is not a button in this row.
      // Vehicle There only once the phone is at the pickup (useNearPlace);
      // until then the way there is the one thing to do.
      if (!nearPlace && directions) {
        return (
          <BottomActionBar
            note={
              away
                ? Strings.vehicleThereWhenAtPickupAway.replace('{distance}', away)
                : Strings.vehicleThereWhenAtPickup
            }
            primary={directions}
          />
        );
      }
      return (
        <BottomActionBar
          secondary={directions}
          primary={{ title: Strings.vehicleThere, onPress: onVehicleThere }}
        />
      );

    case TripStatusNumber.pickup:
      // Before the load is confirmed the button opens the sheet; after, it
      // submits the trip as in transit.
      return (
        <BottomActionBar
          primary={
            isOrderLoaded
              ? { title: Strings.inTransit.toUpperCase(), onPress: onInTransit }
              : { title: Strings.confirmLoading, onPress: onConfirmLoading }
          }
        />
      );

    case TripStatusNumber.inTransit:
      // On the way: Mark Reached at the drop, then Delivered once the goods
      // are handed over — the same two steps the office takes on its side.
      return (
        <BottomActionBar
          secondary={directions}
          primary={
            isReached
              ? { title: Strings.statusDelivered.toUpperCase(), onPress: onDelivered }
              : { title: Strings.markReached, onPress: onReached }
          }
        />
      );

    default:
      // Delivered: nothing left to do.
      return null;
  }
}

/** Trip statusNumber for a cancelled trip (the server's tripStatus.constants.ts). */
const CANCELLED = 6;

const styles = themed(() => ({
  penaltyBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginHorizontal: 16,
    marginTop: 12,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#FDA29B',
    backgroundColor: '#FEF3F2',
  },
  refundBanner: { borderColor: AppColors.success300, backgroundColor: AppColors.success50 },
  refundTitle: { color: AppColors.success500 },
  refundText: { color: '#067647' },
  refundDate: { ...Typography.caption.regular, color: TextShade.c600, marginTop: 2 },
  penaltyBody: { flex: 1, gap: 2 },
  penaltyTitle: { ...Typography.subtitle2.extraBold, color: AppColors.error500 },
  penaltyText: { ...Typography.body2.regular, color: AppColors.error500 },
  screen: { flex: 1, backgroundColor: AppColors.white },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  content: { paddingVertical: 10, paddingBottom: 40 },
  divider: { height: 10, backgroundColor: Primary.c100, marginVertical: 10 },
  // Horizontal only: when there is no LR the card renders nothing, and this
  // must not leave a gap behind.
  lrSection: { paddingHorizontal: 15 },
}));
