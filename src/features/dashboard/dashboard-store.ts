/** Replaces lib/screens/dashboard/view_model/dashboard_view_model.dart. */
import { create } from 'zustand';

import { TripStatus, TripStatusNumber } from '@/core/constants/enums';
import { DashboardRepository } from '@/core/services/dashboard-repository';
import { LocationTracker } from '@/core/services/location-tracker';
import { useSession } from '@/core/session';
import { isSuccess } from '@/types/api';
import { Strings } from '@/core/constants/strings';
import type { Product, TripIdModel, TripItem } from '@/types/trip';

interface DashboardState {
  selectedDutyValue: boolean;
  isLoading: boolean;
  completedTripCount: number;
  activeTrips: TripItem[];
  inTransitTrips: TripItem[];
  /** Master product list, loaded once and handed to the confirm-load sheet. */
  products: Product[];

  /**
   * The server's "you are on a trip" when the driver tried to go off duty
   * mid-trip (their own tap only); the dashboard shows it, then clears it.
   */
  onTripBlock: string | null;
  clearOnTripBlock: () => void;

  syncDutyFromSession: () => void;
  /** `silent`: an automatic switch (location off), never shown as a popup. */
  setDuty: (value: boolean, opts?: { silent?: boolean }) => Promise<void>;
  getProducts: () => Promise<void>;
  getTrips: () => Promise<void>;
  acceptTrip: (tripId: string) => Promise<void>;
  deliverAll: (model: TripIdModel) => Promise<void>;
}

/**
 * The trip the customer is currently watching, and therefore the one whose
 * location should be streaming.
 *
 * In-transit wins over merely-accepted: that is the leg with a customer
 * refreshing a map, whereas a trip accepted but not yet collected is still the
 * driver's own business. Everything outside accepted…in-transit — unassigned,
 * or delivered — streams nothing.
 */
function trackableTrip(
  active: TripItem[],
  inTransit: TripItem[],
): TripItem | undefined {
  const live = inTransit.find((t) => t.id);
  if (live) return live;

  return active.find(
    (t) =>
      t.id &&
      (t.statusNumber ?? 0) >= TripStatusNumber.accepted &&
      (t.statusNumber ?? 0) < TripStatusNumber.delivered,
  );
}

export const useDashboardStore = create<DashboardState>((set, get) => ({
  selectedDutyValue: false,
  isLoading: false,
  completedTripCount: 0,
  activeTrips: [],
  inTransitTrips: [],
  products: [],

  /** setInitialDataAndApiCall — seeds the switch from the logged-in profile. */
  syncDutyFromSession() {
    set({ selectedDutyValue: useSession.getState().user?.dutyStatus === 'on' });
  },

  onTripBlock: null,
  clearOnTripBlock: () => set({ onTripBlock: null }),

  async setDuty(value, opts) {
    // Optimistic: the switch follows the tap immediately, then reconciles with
    // the server's answer. Dart left the old value on screen until the request
    // returned, which made the toggle feel broken on a slow connection.
    set({ selectedDutyValue: value });
    try {
      const response = await DashboardRepository.setDuty(value);
      set({ selectedDutyValue: response.data?.dutyStatus === 'on' });
    } catch (e) {
      if (__DEV__) console.log('setDuty failed:', e);
      set({ selectedDutyValue: !value });
      // On a trip: off duty only after it is delivered (bst-api duty.controller).
      const err = e as { code?: string; message?: string };
      if (!value && err?.code === 'ON_TRIP' && !opts?.silent) {
        set({ onTripBlock: err.message || Strings.dutyOnTripMessage });
      }
    }
  },

  async getProducts() {
    try {
      const response = await DashboardRepository.getProduct();
      if (isSuccess(response)) set({ products: response.data ?? [] });
    } catch (e) {
      if (__DEV__) console.log('getProducts failed:', e);
    }
  },

  async getTrips() {
    set({ isLoading: true });
    try {
      const response = await DashboardRepository.getTrips();
      if (isSuccess(response)) {
        const active = response.data?.active ?? [];
        const inTransit = response.data?.inTransit ?? [];
        set({
          activeTrips: active,
          inTransitTrips: inTransit,
          completedTripCount: response.data?.completedTripCount ?? 0,
        });

        // Reconciled on every refresh rather than toggled at each status
        // change. The trip list is the one place that always knows the truth,
        // including after a restart mid-trip or a delivery closed from the
        // admin panel — both of which leave a status-change hook unfired.
        const trip = trackableTrip(active, inTransit);
        void LocationTracker.sync(trip?.id, trip?.statusNumber);
      }
    } catch (e) {
      if (__DEV__) console.log('getTrips failed:', e);
    }
    set({ isLoading: false });
  },

  async acceptTrip(tripId) {
    set({ isLoading: true });
    try {
      const response = await DashboardRepository.statusChanged(
        tripId,
        TripStatus.accepted,
      );
      if (isSuccess(response)) {
        // Awaited, unlike Dart's fire-and-forget getTrips(), so the spinner
        // covers the refetch instead of clearing while the list is still stale.
        await get().getTrips();
        return;
      }
    } catch (e) {
      if (__DEV__) console.log('acceptTrip failed:', e);
    }
    set({ isLoading: false });
  },

  async deliverAll(model) {
    set({ isLoading: true });
    try {
      const response = await DashboardRepository.deliverAll(model);
      if (isSuccess(response)) {
        await get().getTrips();
        return;
      }
    } catch (e) {
      if (__DEV__) console.log('deliverAll failed:', e);
    }
    set({ isLoading: false });
  },
}));
