/**
 * The trip's route: pickup → drop drawn as one route, with the tempo and LR
 * numbers as small tiles.
 * (Started as a port of dynamic_product_table.dart.)
 */
import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { Text, View } from 'react-native';

import { AppColors, Primary, TextShade } from '@/core/constants/colors';
import { Strings } from '@/core/constants/strings';
import { Typography } from '@/core/constants/typography';
import type { Address, TripDetailsData } from '@/types/trip';
import { SectionCard } from './section-card';
import { themed } from '@/core/theme/themed';

/** "Building, locality, city" with the blanks left out. */
export const addressLine = (a?: Address): string =>
  [a?.buildingName, a?.locality, a?.city].map((p) => (p ?? '').trim()).filter(Boolean).join(', ');

/** Pickup → drop, and the tempo / LR numbers. The goods are in LoadTabs. */
export function OrderDetails({ details }: { details: TripDetailsData | null }) {
  const drop = details?.deliveries?.[0]?.address;
  const pickup = details?.pickupAddress;

  return (
    <SectionCard icon="map-marker-path" title={Strings.tripRoute}>
      <RouteStop
        kind="pickup"
        label={Strings.routePickup}
        company={pickup?.companyName}
        line={addressLine(pickup)}
      />
      <View style={styles.routeLine} />
      <RouteStop
        kind="drop"
        label={Strings.routeDrop}
        company={drop?.companyName}
        line={addressLine(drop)}
      />

      <View style={styles.tiles}>
        <InfoTile icon="truck-outline" label={Strings.tempoNumber} value={details?.tempoNumber} />
        {/* A tempo trip has no truck; the server fills this with the tempo's
            own number, so it only repeated the tile before it. */}
        {details?.orderKind !== 'tempo' ? (
          <InfoTile icon="truck-trailer" label={Strings.truckNumber} value={details?.truckNumber} />
        ) : null}
        <InfoTile icon="file-document-outline" label={Strings.lrNumber} value={details?.lrNumber} />
      </View>
    </SectionCard>
  );
}

function RouteStop({
  kind,
  label,
  company,
  line,
}: {
  kind: 'pickup' | 'drop';
  label: string;
  company?: string;
  line: string;
}) {
  const color = kind === 'pickup' ? AppColors.success500 : AppColors.error500;
  return (
    <View style={styles.stop}>
      <View style={[styles.stopDot, { borderColor: color }]}>
        <MaterialCommunityIcons
          name={kind === 'pickup' ? 'package-up' : 'map-marker'}
          size={14}
          color={color}
        />
      </View>
      <View style={styles.stopText}>
        <Text style={[styles.stopLabel, { color }]}>{label}</Text>
        <Text style={styles.stopCompany}>{company || '—'}</Text>
        {line ? <Text style={styles.stopLine}>{line}</Text> : null}
      </View>
    </View>
  );
}

function InfoTile({
  icon,
  label,
  value,
}: {
  icon: ComponentProps<typeof MaterialCommunityIcons>['name'];
  label: string;
  value?: string;
}) {
  return (
    <View style={styles.tile}>
      <View style={styles.tileHead}>
        <MaterialCommunityIcons name={icon} size={14} color={TextShade.c700} />
        <Text style={styles.tileLabel} numberOfLines={1}>
          {label}
        </Text>
      </View>
      <Text style={styles.tileValue} numberOfLines={1} adjustsFontSizeToFit>
        {value || '—'}
      </Text>
    </View>
  );
}

const styles = themed(() => ({
  stop: { flexDirection: 'row', alignItems: 'flex-start' },
  stopDot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: AppColors.white,
  },
  // The dashed line joining the pickup dot to the drop dot.
  routeLine: {
    marginLeft: 13,
    height: 18,
    borderLeftWidth: 2,
    borderStyle: 'dashed',
    borderColor: Primary.c300,
  },
  stopText: { flex: 1, marginLeft: 10 },
  stopLabel: { ...Typography.caption.extraBold, letterSpacing: 0.8 },
  stopCompany: { ...Typography.body1.extraBold, color: AppColors.text, marginTop: 1 },
  stopLine: { ...Typography.body2.medium, color: TextShade.c700, marginTop: 1 },
  tiles: { flexDirection: 'row', gap: 10, marginTop: 14 },
  tile: {
    flex: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: Primary.c100,
  },
  tileHead: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  tileLabel: { ...Typography.caption.semiBold, color: TextShade.c700, flexShrink: 1 },
  tileValue: { ...Typography.body1.extraBold, color: AppColors.text, marginTop: 2 },
}));
