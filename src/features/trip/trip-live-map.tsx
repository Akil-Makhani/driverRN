/**
 * The live map on the trip screen.
 *
 * This is the driver's view of the same picture the customer is watching, and
 * it exists for a reason beyond navigation — the app is now reporting the
 * driver's position to a stranger, and showing them exactly what is being
 * shared is the honest way to do that. The status strip under the map says in
 * plain words whether the stream is live.
 *
 * Turn-by-turn still hands off to Google Maps. Rebuilding navigation in-app
 * would be worse than the thing every driver already has open. The map does
 * draw the road route, Google-Maps blue, from the driver to where they are
 * going now (the pickup until In Transit, then the drop), with its time and
 * distance, so they can see the way at a glance.
 */
import * as Location from 'expo-location';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import MapView, { Marker, Polyline, PROVIDER_GOOGLE, type Region } from 'react-native-maps';

import { Images } from '@/core/constants/assets';
import { AppColors, Primary, TextShade } from '@/core/constants/colors';
import { TripStatusNumber } from '@/core/constants/enums';
import { Strings } from '@/core/constants/strings';
import { Typography } from '@/core/constants/typography';
import { DispatchSocket } from '@/core/realtime/socket';
import { DashboardRepository } from '@/core/services/dashboard-repository';
import { formatKm, formatMinutes } from '@/core/utils/number-format';
import { decodePolyline, type LatLng } from '@/core/utils/polyline';
import { activeDestination, addressTitle } from '@/core/utils/maps';
import type { Address, TripDetailsData } from '@/types/trip';
import { themed } from '@/core/theme/themed';

/** Roughly a 3km box — close enough to read street names, wide enough to orient. */
const DEFAULT_DELTA = 0.03;

/** Google Maps' own route colours: the blue line and its darker edge. */
const ROUTE_BLUE = '#4285F4';
const ROUTE_EDGE = '#1967D2';
/**
 * How often the driver's spot is re-read, to move the tempo on the map and to
 * re-route (the OS caches it, so this costs no GPS).
 */
const POSITION_POLL_MS = 5_000;
/** The route is asked for again once the driver is this far from where it started... */
const REROUTE_METERS = 300;
/** ...but not more often than this, so a moving tempo does not call Google every poll. */
const REROUTE_MIN_MS = 60_000;

/** Straight-line metres between two points (haversine). */
function metersBetween(a: LatLng, b: LatLng): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLng = toRad(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.latitude)) * Math.cos(toRad(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Compass bearing (0 = north, clockwise) from a to b. */
function bearingBetween(a: LatLng, b: LatLng): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const φ1 = toRad(a.latitude);
  const φ2 = toRad(b.latitude);
  const Δλ = toRad(b.longitude - a.longitude);
  const y = Math.sin(Δλ) * Math.cos(φ2);
  const x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

interface TripRoute {
  /** The destination it was drawn for (destKey). */
  key: string;
  points: LatLng[];
  distanceKm?: number;
  durationMin?: number;
}

/**
 * Addresses carry coordinates as strings, and the API sends them inconsistently
 * (absent, empty, or "0"). Anything that does not parse to a usable pair is
 * treated as no coordinate rather than dropped at 0°N 0°E in the Atlantic.
 */
function coordinateOf(
  address?: Address | null,
): { latitude: number; longitude: number } | null {
  const latitude = Number(address?.latitude);
  const longitude = Number(address?.longitude);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  if (latitude === 0 && longitude === 0) return null;
  return { latitude, longitude };
}

export function TripLiveMap({ trip }: { trip: TripDetailsData | null }) {
  const [region, setRegion] = useState<Region | null>(null);
  const mapRef = useRef<MapView>(null);
  /** The driver's own spot, to frame it together with where they are going. */
  const [me, setMe] = useState<{ latitude: number; longitude: number } | null>(null);
  const [mapReady, setMapReady] = useState(false);
  /** Which way the tempo points; null until it has moved (then it faces the route). */
  const [heading, setHeading] = useState<number | null>(null);
  /**
   * Android draws a custom marker into a bitmap and shows that bitmap until
   * told to redraw. The label is redrawn for a while and then frozen, but only
   * for the label it was frozen for (`frozenFor`): a new destination or name
   * redraws again on its own.
   *
   * The wait starts once the map is ready, not when the screen opens. The map
   * waits for a GPS fix first, so a timer started at mount often ran out
   * before the marker existed, and the frozen bitmap was an empty red or
   * green box with no flag or name.
   */
  const [frozenFor, setFrozenFor] = useState<string | null>(null);
  const [hasPermission, setHasPermission] = useState(false);
  const [isOnline, setIsOnline] = useState(DispatchSocket.isConnected());

  useEffect(() => DispatchSocket.onConnectionChange(setIsOnline), []);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      const permission = await Location.getForegroundPermissionsAsync();
      if (cancelled) return;
      setHasPermission(permission.granted);
      if (!permission.granted) return;

      // Last-known first so the map opens on somewhere plausible immediately;
      // a cold GPS fix can take ten seconds, and a map that starts at the
      // middle of the ocean and jumps is worse than one that starts stale.
      const cached = await Location.getLastKnownPositionAsync();
      if (!cancelled && cached) {
        setMe({ latitude: cached.coords.latitude, longitude: cached.coords.longitude });
        setRegion({
          latitude: cached.coords.latitude,
          longitude: cached.coords.longitude,
          latitudeDelta: DEFAULT_DELTA,
          longitudeDelta: DEFAULT_DELTA,
        });
      }

      const current = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      }).catch(() => null);
      if (cancelled || !current) return;
      setMe({ latitude: current.coords.latitude, longitude: current.coords.longitude });
      setRegion({
        latitude: current.coords.latitude,
        longitude: current.coords.longitude,
        latitudeDelta: DEFAULT_DELTA,
        longitudeDelta: DEFAULT_DELTA,
      });
    })();

    // Keep the spot fresh while the screen is open, so the route follows the
    // driver. The last known position is what the tracker's own GPS updates
    // keep current: no second GPS watcher.
    const poll = setInterval(() => {
      void Location.getLastKnownPositionAsync()
        .then((p) => {
          if (cancelled || !p) return;
          const next = { latitude: p.coords.latitude, longitude: p.coords.longitude };
          // Not on every jitter: a few metres must not re-render the map.
          setMe((prev) => {
            if (prev && metersBetween(prev, next) < 15) return prev;
            // Turn the tempo the way it is going: the GPS heading while it
            // moves, else the direction of the step it just made.
            const gps = p.coords.heading;
            const moving = (p.coords.speed ?? 0) > 1;
            if (moving && gps != null && gps >= 0) setHeading(gps);
            else if (prev) setHeading(bearingBetween(prev, next));
            return next;
          });
        })
        .catch(() => {});
    }, POSITION_POLL_MS);

    return () => {
      cancelled = true;
      clearInterval(poll);
    };
  }, []);

  const status = trip?.statusNumber ?? TripStatusNumber.assigned;
  // Nothing is being shared before the driver accepts or after they deliver,
  // so the map would be claiming a stream that does not exist.
  const isSharing =
    status >= TripStatusNumber.accepted && status < TripStatusNumber.delivered;

  // Where the driver is going now: the pickup until the load is In Transit,
  // then the delivery. Only that one is pinned, so the map answers "where do
  // I go" at a glance.
  const toDelivery = status >= TripStatusNumber.inTransit;
  const destAddress = activeDestination(trip);
  const dest = coordinateOf(destAddress);
  const destKey = dest ? `${toDelivery}|${dest.latitude},${dest.longitude}` : '';

  // The road route from the driver to the destination. Asked for once per
  // destination, and again when the driver has moved well away from where the
  // last one started.
  const tripId = trip?.id;
  const [route, setRoute] = useState<TripRoute | null>(null);
  const lastAsk = useRef<{ key: string; from: LatLng; at: number } | null>(null);
  useEffect(() => {
    if (!isSharing || !tripId || !dest || !me) return;
    const last = lastAsk.current;
    const due =
      !last ||
      last.key !== destKey ||
      (metersBetween(last.from, me) > REROUTE_METERS && Date.now() - last.at > REROUTE_MIN_MS);
    if (!due) return;
    lastAsk.current = { key: destKey, from: me, at: Date.now() };
    const key = destKey;
    void DashboardRepository.getTripRoute(tripId, me.latitude, me.longitude)
      .then((r) => {
        const points = decodePolyline(r.polyline);
        // Drop an answer for a destination the trip has since moved on from.
        if (lastAsk.current?.key !== key) return;
        setRoute({ key, points, distanceKm: r.distanceKm, durationMin: r.durationMin });
      })
      .catch((e) => {
        if (__DEV__) console.log('getTripRoute failed:', e);
        // Ask again on the next position update rather than never.
        if (lastAsk.current?.key === key) lastAsk.current = null;
      });
  }, [isSharing, tripId, destKey, me]); // eslint-disable-line react-hooks/exhaustive-deps

  const liveRoute = route && route.key === destKey ? route : null;
  /** The road when there is one; otherwise a dashed straight line, so there is always a way shown. */
  const roadPoints = liveRoute && liveRoute.points.length > 1 ? liveRoute.points : null;
  const straightPoints = !roadPoints && me && dest ? [me, dest] : null;
  const routeTime = formatMinutes(liveRoute?.durationMin);
  const routeKm = liveRoute?.distanceKm != null ? `${formatKm(liveRoute.distanceKm)} km` : '';
  const routeSummary = [routeTime, routeKm].filter(Boolean).join(' · ');

  // Frame the driver and the destination together, once per destination and
  // again when the first GPS fix arrives - not on every render, so a driver
  // panning the map is not pulled back.
  const framedFor = useRef<string | null>(null);
  useEffect(() => {
    if (!dest || !isSharing) return;
    const key = `${destKey}|${me ? 1 : 0}`;
    if (framedFor.current === key) return;
    framedFor.current = key;
    const t = setTimeout(() => {
      if (me) {
        mapRef.current?.fitToCoordinates([me, dest], {
          // Wide sides: the destination's label hangs out from its pin.
          edgePadding: { top: 70, right: 90, bottom: 30, left: 90 },
          animated: true,
        });
      } else {
        mapRef.current?.animateToRegion(
          { ...dest, latitudeDelta: DEFAULT_DELTA, longitudeDelta: DEFAULT_DELTA },
          400,
        );
      }
    }, 300);
    return () => clearTimeout(t);
  }, [destKey, me, isSharing]); // eslint-disable-line react-hooks/exhaustive-deps

  // Once the road route for this destination is in, frame all of it: a road
  // can bend well outside the box around its two ends. Once per destination.
  const framedRouteFor = useRef<string | null>(null);
  useEffect(() => {
    if (!roadPoints || !mapReady || framedRouteFor.current === destKey) return;
    framedRouteFor.current = destKey;
    const t = setTimeout(() => {
      mapRef.current?.fitToCoordinates(roadPoints, {
        edgePadding: { top: 70, right: 90, bottom: 30, left: 90 },
        animated: true,
      });
    }, 300);
    return () => clearTimeout(t);
  }, [roadPoints, mapReady, destKey]);

  const destColor = toDelivery ? AppColors.error500 : AppColors.success500;
  const destLabel = toDelivery ? Strings.routeDrop : Strings.routePickup;
  const destName = addressTitle(destAddress) || (toDelivery ? Strings.offerDrop : Strings.offerPickup);
  const labelKey = `${destKey}|${destName}|${isSharing}`;

  useEffect(() => {
    if (!mapReady || !destKey) return;
    const t = setTimeout(() => setFrozenFor(labelKey), 2000);
    return () => clearTimeout(t);
  }, [mapReady, labelKey, destKey]);

  // Before the driver has moved, point the tempo along the start of the road
  // it is about to take (a few points in, past the first metres of jitter).
  const startBearing =
    me && roadPoints && roadPoints.length > 1
      ? bearingBetween(me, roadPoints[Math.min(5, roadPoints.length - 1)])
      : me && dest
        ? bearingBetween(me, dest)
        : 0;
  const tempoRotation = heading ?? startBearing;

  const centreOnMe = () => {
    if (!me) return;
    mapRef.current?.animateToRegion(
      { ...me, latitudeDelta: DEFAULT_DELTA, longitudeDelta: DEFAULT_DELTA },
      400,
    );
  };

  if (!isSharing) return null;

  return (
    <View style={styles.wrap}>
      <View style={styles.mapFrame}>
        {region ? (
          <MapView
            style={StyleSheet.absoluteFill}
            // Google on both platforms, so the driver sees the same rendering
            // and the same road names as the Maps app they navigate with.
            provider={PROVIDER_GOOGLE}
            ref={mapRef}
            initialRegion={region}
            // The driver is the tempo marker below, not the blue dot; the
            // locate button is our own, as Google's needs the dot.
            showsUserLocation={false}
            toolbarEnabled={false}
            loadingEnabled
            onMapReady={() => setMapReady(true)}
          >
            {roadPoints ? (
              <>
                {/* The darker edge under the blue line, as Google Maps draws it. */}
                <Polyline coordinates={roadPoints} strokeColor={ROUTE_EDGE} strokeWidth={8} zIndex={1} />
                <Polyline coordinates={roadPoints} strokeColor={ROUTE_BLUE} strokeWidth={5} zIndex={2} />
              </>
            ) : straightPoints ? (
              <Polyline
                coordinates={straightPoints}
                strokeColor={ROUTE_BLUE}
                strokeWidth={3}
                lineDashPattern={[10, 8]}
                geodesic
                zIndex={1}
              />
            ) : null}
            {dest ? (
              // Just the flag (a box at the pickup); tapping it shows the name.
              <Marker
                key={destKey}
                coordinate={dest}
                anchor={{ x: 0.5, y: 1 }}
                tracksViewChanges={frozenFor !== labelKey}
                title={destName}
                description={destLabel}
                zIndex={3}
              >
                <View style={styles.destMarker}>
                  <View style={[styles.destPin, { backgroundColor: destColor }]}>
                    <MaterialCommunityIcons
                      name={toDelivery ? 'flag-variant' : 'package-up'}
                      size={18}
                      color="#FFFFFF"
                    />
                  </View>
                  <View style={[styles.destPointer, { borderTopColor: destColor }]} />
                </View>
              </Marker>
            ) : null}
            {me ? (
              // Where the driver is now: their tempo.
              // A plain image marker: drawn natively, so it turns smoothly and
              // never shows up as an empty bitmap the way a view marker can.
              // Flat, so it lies on the road and keeps its bearing as the map turns.
              <Marker
                coordinate={me}
                anchor={{ x: 0.5, y: 0.5 }}
                image={Images.tempoTop}
                flat
                rotation={tempoRotation}
                title={Strings.mapYouAreHere}
                zIndex={4}
              />
            ) : null}
          </MapView>
        ) : (
          <View style={styles.placeholder}>
            <Text style={styles.placeholderText}>
              {hasPermission ? Strings.liveTracking : Strings.locationPermissionDenied}
            </Text>
          </View>
        )}
        {region && me ? (
          <Pressable
            style={styles.locateButton}
            onPress={centreOnMe}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={Strings.mapYouAreHere}
          >
            <MaterialCommunityIcons name="crosshairs-gps" size={20} color={TextShade.c700} />
          </Pressable>
        ) : null}
        {region && routeSummary ? (
          // Time and distance to the destination, like Google Maps' route chip.
          <View style={styles.etaChip} pointerEvents="none">
            <MaterialCommunityIcons name="car" size={14} color="#FFFFFF" />
            <Text style={styles.etaText} numberOfLines={1}>
              {routeSummary}
            </Text>
          </View>
        ) : null}
      </View>

      <View style={styles.statusRow}>
        <View
          style={[styles.pulse, isOnline ? styles.pulseLive : styles.pulseOffline]}
        />
        <Text style={styles.statusText}>
          {isOnline ? Strings.trackingOn : Strings.trackingOffline}
        </Text>
      </View>
    </View>
  );
}

const styles = themed(() => ({
  wrap: { paddingHorizontal: 10 },
  mapFrame: {
    height: 200,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: Primary.c100,
  },
  placeholder: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 16 },
  placeholderText: {
    ...Typography.body2.regular,
    color: TextShade.c600,
    textAlign: 'center',
  },

  destMarker: { alignItems: 'center' },
  destPin: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  locateButton: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    elevation: 3,
  },
  destPointer: {
    width: 0,
    height: 0,
    marginTop: -1,
    borderLeftWidth: 6,
    borderRightWidth: 6,
    borderTopWidth: 8,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
  },

  etaChip: {
    position: 'absolute',
    top: 10,
    left: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
    backgroundColor: ROUTE_EDGE,
    elevation: 3,
  },
  etaText: { ...Typography.caption.extraBold, color: '#FFFFFF' },

  statusRow: { flexDirection: 'row', alignItems: 'center', paddingTop: 8 },
  pulse: { width: 8, height: 8, borderRadius: 4, marginRight: 8 },
  pulseLive: { backgroundColor: AppColors.success500 },
  pulseOffline: { backgroundColor: '#F79009' },
  statusText: { ...Typography.caption.semiBold, color: TextShade.c700 },
}));
