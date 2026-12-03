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
 * would be worse than the thing every driver already has open.
 */
import * as Location from 'expo-location';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import MapView, { Marker, PROVIDER_GOOGLE, type Region } from 'react-native-maps';

import { AppColors, Primary, TextShade } from '@/core/constants/colors';
import { TripStatusNumber } from '@/core/constants/enums';
import { Strings } from '@/core/constants/strings';
import { Typography } from '@/core/constants/typography';
import { DispatchSocket } from '@/core/realtime/socket';
import { activeDestination, addressTitle } from '@/core/utils/maps';
import type { Address, TripDetailsData } from '@/types/trip';
import { themed } from '@/core/theme/themed';

/** Roughly a 3km box — close enough to read street names, wide enough to orient. */
const DEFAULT_DELTA = 0.03;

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

    return () => {
      cancelled = true;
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

  const destColor = toDelivery ? AppColors.error500 : AppColors.success500;
  const destLabel = toDelivery ? Strings.routeDrop : Strings.routePickup;
  const destName = addressTitle(destAddress) || (toDelivery ? Strings.offerDrop : Strings.offerPickup);
  const labelKey = `${destKey}|${destName}|${isSharing}`;

  useEffect(() => {
    if (!mapReady || !destKey) return;
    const t = setTimeout(() => setFrozenFor(labelKey), 2000);
    return () => clearTimeout(t);
  }, [mapReady, labelKey, destKey]);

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
            // The blue dot is drawn natively from the OS location stream, so
            // the driver's own marker costs no JS and no second GPS watcher
            // alongside the one the tracker is already running.
            showsUserLocation={hasPermission}
            showsMyLocationButton
            toolbarEnabled={false}
            loadingEnabled
            onMapReady={() => setMapReady(true)}
          >
            {dest ? (
              <Marker
                key={destKey}
                coordinate={dest}
                anchor={{ x: 0.5, y: 1 }}
                tracksViewChanges={frozenFor !== labelKey}
                title={destName}
              >
                <View style={styles.destMarker}>
                  <View style={[styles.destLabel, { backgroundColor: destColor }]}>
                    <MaterialCommunityIcons
                      name={toDelivery ? 'flag-checkered' : 'package-up'}
                      size={13}
                      color="#FFFFFF"
                    />
                    <View style={styles.destLabelBody}>
                      <Text style={styles.destLabelText} numberOfLines={1}>
                        {destLabel}
                      </Text>
                      <Text style={styles.destLabelName} numberOfLines={1}>
                        {destName}
                      </Text>
                    </View>
                  </View>
                  <View style={[styles.destPointer, { borderTopColor: destColor }]} />
                </View>
              </Marker>
            ) : null}
          </MapView>
        ) : (
          <View style={styles.placeholder}>
            <Text style={styles.placeholderText}>
              {hasPermission ? Strings.liveTracking : Strings.locationPermissionDenied}
            </Text>
          </View>
        )}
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
  destLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    maxWidth: 170,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  destLabelBody: { flexShrink: 1 },
  destLabelText: { ...Typography.caption.extraBold, color: '#FFFFFF' },
  destLabelName: { ...Typography.caption.semiBold, color: '#FFFFFF' },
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

  statusRow: { flexDirection: 'row', alignItems: 'center', paddingTop: 8 },
  pulse: { width: 8, height: 8, borderRadius: 4, marginRight: 8 },
  pulseLive: { backgroundColor: AppColors.success500 },
  pulseOffline: { backgroundColor: '#F79009' },
  statusText: { ...Typography.caption.semiBold, color: TextShade.c700 },
}));
