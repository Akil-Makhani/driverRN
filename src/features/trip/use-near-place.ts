/**
 * Whether the driver is at a trip's place - used for the pickup: VEHICLE THERE
 * only appears once the phone is within ARRIVE_RADIUS_M of the pickup pin, so
 * a driver cannot mark it from somewhere else.
 *
 * Never locks the driver out: when the pickup has no coordinates, or the app
 * has no location permission, the button shows as before - the office would
 * otherwise have to step in on every such trip.
 *
 * Testing: a driver with Test location access can switch on "I am at the
 * pickup" on the Test location screen (Preference.isTestAtPickup), or stand
 * at a test position
 * (LocationTracker.getTestLocation), instead of travelling.
 */
import * as Location from 'expo-location';
import { useEffect, useState } from 'react';

import { LocationTracker } from '@/core/services/location-tracker';
import { Preference } from '@/core/storage/preference';
import { distanceMetres } from '@/types/location';
import type { Address } from '@/types/trip';

/** How close counts as "there". Generous: the pin can be a little off the gate. */
export const ARRIVE_RADIUS_M = 500;

/** How often the position is checked while the trip waits for Vehicle There. */
const CHECK_EVERY_MS = 10_000;

export interface NearPlace {
  /** True once the button may be shown. */
  near: boolean;
  /** Metres to the place, when known; for the hint above the buttons. */
  distanceM: number | null;
}

const coordsOf = (address?: Address | null) => {
  const latitude = Number(address?.latitude);
  const longitude = Number(address?.longitude);
  if (!address?.latitude || !address?.longitude) return null;
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  if (latitude === 0 && longitude === 0) return null;
  return { latitude, longitude };
};

export type PlaceKind = 'pickup' | 'drop';

/** Only the pickup is checked today (VEHICLE THERE); the drop has no test switch. */
const testSaysHere = (kind: PlaceKind): boolean => kind === 'pickup' && Preference.isTestAtPickup();

export function useNearPlace(
  place: Address | undefined,
  kind: PlaceKind,
  active: boolean,
): NearPlace {
  const target = coordsOf(place);
  const lat = target?.latitude;
  const lng = target?.longitude;
  const [state, setState] = useState<NearPlace>({ near: false, distanceM: null });

  useEffect(() => {
    // A new place (pickup -> drop) starts from "not there yet".
    setState({ near: false, distanceM: null });
    if (!active) return;
    if (lat == null || lng == null) {
      // No pin to measure against: do not hide the button.
      setState({ near: true, distanceM: null });
      return;
    }
    let cancelled = false;

    const check = async () => {
      if (testSaysHere(kind)) {
        if (!cancelled) setState({ near: true, distanceM: 0 });
        return;
      }
      const permission = await Location.getForegroundPermissionsAsync().catch(() => null);
      if (!permission?.granted) {
        // Cannot tell where the driver is: let them carry on.
        if (!cancelled) setState({ near: true, distanceM: null });
        return;
      }
      const test = LocationTracker.getTestLocation();
      let here: { latitude: number; longitude: number } | null = test
        ? { latitude: test.latitude, longitude: test.longitude }
        : null;
      if (!here) {
        const fix = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        }).catch(() => null);
        const last = fix ?? (await Location.getLastKnownPositionAsync().catch(() => null));
        if (last) here = { latitude: last.coords.latitude, longitude: last.coords.longitude };
      }
      if (cancelled || !here) return;
      const distanceM = Math.round(distanceMetres(here, { latitude: lat, longitude: lng }));
      // Once there, stay there: a GPS jump while loading must not take the button away.
      setState((prev) => ({ near: prev.near || distanceM <= ARRIVE_RADIUS_M, distanceM }));
    };

    void check();
    const timer = setInterval(() => void check(), CHECK_EVERY_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [active, kind, lat, lng]);

  return state;
}
