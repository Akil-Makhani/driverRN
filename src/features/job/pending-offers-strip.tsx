/**
 * The offers the driver pushed aside, waiting on the dashboard.
 *
 * Tapping outside the offer card does not answer it — the countdown keeps
 * running server-side either way, so throwing the offer away would cost the
 * driver a job for the crime of looking away at a junction. It lands here
 * instead, and one tap brings it back.
 *
 * Rendered as a full dashboard card rather than the small chip this used to
 * be. The chip was easy to miss and easy to mistake for a badge, while the
 * thing it stands for is a whole order with about a minute left on it. It now
 * uses the same shape the accepted trips below it use — weight pill, address,
 * two labelled columns, a full-width bar at the foot — so a waiting offer
 * reads as an order in the list, not as decoration above it. The one thing the
 * trip card has no equivalent of is the countdown, which takes the place of
 * the "Trip in process / Accepted" status line.
 *
 * 2026-12-15: same size as before (the user found a big raised card too
 * much), with a ringing bell by the weight, pickup/drop dots, and the action
 * bar draining as the time runs out (red under ten seconds).
 *
 * Renders nothing when there is nothing pending, so the dashboard is unchanged
 * for a driver who never dismisses anything.
 */
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, Text, View } from 'react-native';


import { AppColors, Primary, TextShade } from '@/core/constants/colors';
import { Strings } from '@/core/constants/strings';
import { Typography } from '@/core/constants/typography';
import { addressTitle } from '@/core/utils/maps';
import { formatRupees } from '@/core/utils/number-format';
import { useJobStore } from '@/features/job/job-store';
import { PulsingView } from '@/components/moving-text';
import { TempoIcon } from '@/components/tempo-icon';
import { themed } from '@/core/theme/themed';
import type { JobOffer } from '@/types/job';

/** Offers waiting on the dashboard (pushed aside, still open). */
export function usePendingOffers(): JobOffer[] {
  const offers = useJobStore((s) => s.offers);
  const minimisedIds = useJobStore((s) => s.minimisedIds);
  const deadlines = useJobStore((s) => s.deadlines);
  const now = Date.now();
  return offers.filter((o) => minimisedIds.includes(o.id) && (deadlines[o.id] ?? 0) > now);
}

/**
 * The full time an offer had, for the draining bar: from its own createdAt
 * when that is sane, else the most seconds this card has ever seen left.
 */
const longestSeen = new Map<string, number>();
function totalSeconds(offer: JobOffer, deadline: number, left: number): number {
  const seen = Math.max(longestSeen.get(offer.id) ?? 0, left);
  longestSeen.set(offer.id, seen);
  const created = offer.createdAt ? Date.parse(offer.createdAt) : NaN;
  const fromCreated = Number.isFinite(created) ? (deadline - created) / 1000 : 0;
  return Math.max(seen, fromCreated > 0 && fromCreated < 3600 ? fromCreated : 0, 1);
}

/** The bell in the header rocks while the siren rings. */
function RingingBell() {
  const swing = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(swing, { toValue: 1, duration: 120, easing: Easing.linear, useNativeDriver: true }),
        Animated.timing(swing, { toValue: -1, duration: 240, easing: Easing.linear, useNativeDriver: true }),
        Animated.timing(swing, { toValue: 0, duration: 120, easing: Easing.linear, useNativeDriver: true }),
        Animated.delay(500),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [swing]);
  const rotate = swing.interpolate({ inputRange: [-1, 1], outputRange: ['-18deg', '18deg'] });
  return (
    <Animated.View style={{ transform: [{ rotate }] }}>
      <MaterialCommunityIcons name="bell-ring" size={14} color={AppColors.white} />
    </Animated.View>
  );
}

export function PendingOffersStrip() {
  const deadlines = useJobStore((s) => s.deadlines);
  const pending = usePendingOffers();

  // Re-render once a second so the countdowns move. Cheap: this component only
  // exists while something is actually pending.
  const [, tick] = useState(0);

  useEffect(() => {
    if (!pending.length) return;
    const id = setInterval(() => {
      // Timers sleep while the app is in the background, so the store's own
      // expiry can be late; the tick catches anything it missed.
      useJobStore.getState().expireDue();
      tick((n) => n + 1);
    }, 1000);
    return () => clearInterval(id);
  }, [pending.length]);

  if (!pending.length) return null;

  return (
    <View>
      {pending.map((offer) => {
        const deadline = deadlines[offer.id] ?? 0;
        const secondsLeft = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
        const share = Math.min(1, secondsLeft / totalSeconds(offer, deadline, secondsLeft));
        // Under ten seconds the driver is choosing between opening it and losing it.
        const urgent = secondsLeft <= 10;
        const pickup = addressTitle(offer.pickupAddress) || offer.pickupAddress?.city || '';
        const drop = addressTitle(offer.deliveryAddress) || offer.deliveryAddress?.city || '';
        const earning = offer.payout ?? offer.fareAmount;

        return (
          <Pressable
            key={offer.id}
            onPress={() => useJobStore.getState().restore(offer.id)}
            accessibilityRole="button"
          >
            <PulsingView style={[styles.card, urgent && styles.cardUrgent]}>
              <View style={styles.topRow}>
                <View style={styles.weightPill}>
                  <Text style={styles.weightText}>
                    {`${Math.trunc(offer.totalWeight ?? 0)}${Strings.kg}`}
                  </Text>
                </View>
                <View style={[styles.newTag, urgent && styles.newTagUrgent]}>
                  <RingingBell />
                  <Text style={styles.newTagText} numberOfLines={1}>
                    {Strings.newOrderTitle}
                  </Text>
                </View>
                {earning != null ? (
                  <View style={styles.fare}>
                    <TempoIcon width={34} />
                    <Text style={styles.fareText}>
                      {`${Strings.rupeesSign}${formatRupees(earning)}`}
                    </Text>
                  </View>
                ) : null}
              </View>

              <Text style={styles.address} numberOfLines={1}>
                {pickup}
              </Text>

              <View style={styles.numbersRow}>
                <View style={styles.numberBlock}>
                  <View style={styles.labelRow}>
                    <View style={[styles.dot, styles.dotPickup]} />
                    <Text style={styles.numberLabel}>{Strings.offerPickup}</Text>
                  </View>
                  <Text style={styles.numberValue} numberOfLines={1}>
                    {offer.pickupAddress?.city ?? ''}
                  </Text>
                </View>
                <View style={[styles.numberBlock, styles.numberBlockSpaced]}>
                  <View style={styles.labelRow}>
                    <View style={[styles.dot, styles.dotDrop]} />
                    <Text style={styles.numberLabel}>{Strings.offerDrop}</Text>
                  </View>
                  <Text style={styles.numberValue} numberOfLines={1}>
                    {drop}
                  </Text>
                </View>
              </View>

              {/* Where the trip card carries its status line. The tint behind
                  it drains with the time left. */}
              <View style={[styles.actionBar, urgent && styles.actionBarUrgent]}>
                <View
                  style={[styles.drain, { width: `${share * 100}%` }, urgent && styles.drainUrgent]}
                />
                <View style={styles.actionLeft}>
                  <Text style={styles.actionLabel}>{Strings.offerViewOrder}</Text>
                  <MaterialCommunityIcons name="arrow-right" size={18} color={AppColors.white} />
                </View>
                <View style={styles.timer}>
                  <MaterialCommunityIcons
                    name="timer-outline"
                    size={15}
                    color={urgent ? AppColors.error600 : AppColors.primary}
                  />
                  <Text style={[styles.timerText, urgent && styles.urgentText]}>
                    {`${secondsLeft}${Strings.offerSeconds}`}
                  </Text>
                </View>
              </View>
            </PulsingView>
          </Pressable>
        );
      })}
    </View>
  );
}

// A compact white card: about the height of a trip row, set apart from the
// page by its border (no shadow).
const styles = themed(() => ({
  card: {
    marginHorizontal: 12,
    marginTop: 12,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Primary.c300,
    backgroundColor: AppColors.white,
  },
  cardUrgent: { borderColor: AppColors.error500 },
  topRow: { flexDirection: 'row', alignItems: 'center' },
  weightPill: {
    height: 26,
    paddingHorizontal: 10,
    borderRadius: 6,
    backgroundColor: AppColors.primary,
    justifyContent: 'center',
  },
  weightText: { ...Typography.body1.extraBold, color: AppColors.white },
  newTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 26,
    marginLeft: 8,
    paddingHorizontal: 8,
    borderRadius: 6,
    backgroundColor: AppColors.success500,
    flexShrink: 1,
  },
  newTagUrgent: { backgroundColor: AppColors.error500 },
  newTagText: { ...Typography.caption.extraBold, color: AppColors.white },
  fare: { flexDirection: 'row', alignItems: 'center', marginLeft: 'auto', paddingLeft: 8 },
  fareText: { ...Typography.subtitle1.extraBold, color: AppColors.text, marginLeft: 5 },
  address: { ...Typography.subtitle1.extraBold, color: AppColors.text, marginTop: 8 },
  numbersRow: {
    flexDirection: 'row',
    marginTop: 8,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 10,
    backgroundColor: Primary.c100,
  },
  numberBlock: { flex: 1 },
  numberBlockSpaced: { marginLeft: 10 },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  dotPickup: { backgroundColor: AppColors.primary },
  dotDrop: { backgroundColor: AppColors.primary },
  numberLabel: { ...Typography.caption.bold, color: TextShade.c700 },
  numberValue: {
    ...Typography.subtitle2.extraBold,
    color: AppColors.text,
    marginTop: 2,
  },
  actionBar: {
    height: 42,
    marginTop: 10,
    paddingLeft: 15,
    paddingRight: 6,
    borderRadius: 10,
    backgroundColor: Primary.c800,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  actionBarUrgent: { backgroundColor: AppColors.error600 },
  // The time left: the darker part shrinks as the seconds run out.
  drain: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    backgroundColor: AppColors.primary,
  },
  drainUrgent: { backgroundColor: AppColors.error500 },
  actionLeft: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  actionLabel: { ...Typography.button2.extraBold, color: AppColors.white, letterSpacing: 0.5 },
  timer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    height: 30,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: AppColors.white,
  },
  timerText: { ...Typography.body1.extraBold, color: AppColors.primary },
  urgentText: { color: AppColors.error600 },
}));
