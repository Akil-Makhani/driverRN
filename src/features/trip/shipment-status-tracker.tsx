/**
 * Port of lib/screens/trip_detail/subview/shipment_status_tracker.dart.
 *
 * Flutter drew the connectors with a CustomPainter looping drawLine. RN has no
 * canvas, so each dashed run is a row of small filled Views — same 4px dash /
 * 3px gap, and it lays out with flexbox instead of needing a measured width.
 *
 * The Dart node labels were absolutely positioned with hand-tuned ±50 offsets
 * to fake centring. Here the node is a flex column with the label centred
 * under the icon, so it stays aligned at any width; the first and last labels
 * are pulled to the outer edges as they were.
 */
import { Image, StyleSheet, Text, View } from 'react-native';

import { Images } from '@/core/constants/assets';
import { AppColors, Primary, TextShade, ttc } from '@/core/constants/colors';
import { TripStatusNumber } from '@/core/constants/enums';
import { Strings } from '@/core/constants/strings';
import { themed } from '@/core/theme/themed';

import { TempoSideIcon } from './tempo-side-icon';

const ACTIVE_COLOR = () => ttc('#1E4E62');
const INACTIVE_COLOR = () => ttc('#9E9E9E');

interface Props {
  /**
   * 1 assigned · 2 accepted · 3 pickup · 4 in transit · 5 delivered.
   * On a cancelled trip: the last step it actually reached before the cancel.
   */
  status: number;
  /** A cancelled trip: only the steps it reached are ticked, and no truck. */
  cancelled?: boolean;
  /**
   * In Transit and marked reached at the drop (trip.reachedAt): the Vehicle
   * Reached step between In Transit and Delivered. Not a status number of its
   * own on the server, so it comes in separately.
   */
  vehicleReached?: boolean;
}

export function ShipmentStatusTracker({
  status: reached,
  cancelled = false,
  vehicleReached = false,
}: Props) {
  // The truck marks where a live trip is now; a cancelled one is going nowhere.
  // Past Delivered there is no segment, so the number never matches one.
  const status = cancelled ? Math.min(reached, TripStatusNumber.delivered) : reached;
  const truckAt = cancelled ? -1 : status;
  return (
    <View style={styles.container}>
      <Node
        label={Strings.statusAccept}
        active={status >= TripStatusNumber.accepted}
        align="start"
      />
      <Connector
        active={status >= TripStatusNumber.accepted}
        truckHere={truckAt === TripStatusNumber.accepted}
      />

      <Node
        label={Strings.statusPickup}
        active={status >= TripStatusNumber.pickup}
        align="center"
      />
      <Connector
        active={status >= TripStatusNumber.pickup}
        truckHere={truckAt === TripStatusNumber.pickup}
      />

      <Node
        label={Strings.statusInTransit}
        active={status >= TripStatusNumber.inTransit}
        align="center"
      />
      <Connector
        active={status >= TripStatusNumber.inTransit}
        truckHere={truckAt === TripStatusNumber.inTransit && !vehicleReached}
      />

      <Node
        label={Strings.statusVehicleReached}
        active={vehicleReached || status >= TripStatusNumber.delivered}
        align="center"
      />
      <Connector
        active={vehicleReached || status >= TripStatusNumber.delivered}
        truckHere={truckAt === TripStatusNumber.inTransit && vehicleReached}
      />

      <Node
        label={Strings.statusDelivered}
        active={status >= TripStatusNumber.delivered}
        align="end"
      />
    </View>
  );
}

function Node({
  label,
  active,
  align,
}: {
  label: string;
  active: boolean;
  align: 'start' | 'center' | 'end';
}) {
  return (
    <View style={styles.node}>
      {/* NOTE: 'disable.png' is the ACTIVE artwork — the two filenames are
          swapped in the source assets. Preserved from the Flutter mapping. */}
      <Image source={active ? Images.disable : Images.enable} style={styles.nodeIcon} />
      <Text
        numberOfLines={2}
        style={[
          styles.nodeLabel,
          { color: active ? ACTIVE_COLOR() : INACTIVE_COLOR() },
          align === 'start' && styles.labelStart,
          align === 'end' && styles.labelEnd,
        ]}
      >
        {label}
      </Text>
    </View>
  );
}

/**
 * The dashed run between two nodes. When the truck sits on this segment the
 * line is split: the half behind the truck is coloured, the half ahead is grey.
 */
function Connector({ active, truckHere }: { active: boolean; truckHere: boolean }) {
  return (
    <View style={styles.connector}>
      <DashedLine color={active ? AppColors.primary : TextShade.c300} />
      {truckHere && (
        <>
          <TempoSideIcon width={34} color={AppColors.primary} />
          <DashedLine color={TextShade.c300} />
        </>
      )}
    </View>
  );
}

/** A run of 4px dashes with 3px gaps, filling the space it is given. */
function DashedLine({ color }: { color: string }) {
  return (
    <View style={styles.dashRow}>
      {/* 24 dashes covers the widest segment on a tablet; overflow is clipped. */}
      {Array.from({ length: 24 }, (_, i) => (
        <View key={i} style={[styles.dash, { backgroundColor: color }]} />
      ))}
    </View>
  );
}

const styles = themed(() => ({
  container: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 10,
    paddingHorizontal: 15,
  },
  node: { width: 30, alignItems: 'center' },
  nodeIcon: { width: 30, height: 30, resizeMode: 'contain' },
  nodeLabel: {
    marginTop: 8,
    fontSize: 12,
    fontWeight: 'bold',
    // Five steps share the row, so a label is narrower than it was with four
    // and wraps to a second line ("Vehicle / Reached") instead of overlapping.
    width: 72,
    textAlign: 'center',
  },
  // Pull the outermost labels back inside the screen edges (width - node width).
  labelStart: { textAlign: 'left', marginLeft: 42 },
  labelEnd: { textAlign: 'right', marginRight: 42 },
  connector: {
    flex: 1,
    height: 30,
    flexDirection: 'row',
    alignItems: 'center',
    overflow: 'hidden',
  },
  dashRow: { flex: 1, flexDirection: 'row', alignItems: 'center', overflow: 'hidden' },
  dash: { width: 4, height: 2, marginRight: 3 },
}));
