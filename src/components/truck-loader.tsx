/**
 * The app's page loader: a truck speedometer. The needle sweeps from 0 all
 * the way to full and back, and the blue line fills behind it up to the
 * needle, and the truck under the
 * dial bobs as if it is driving. Used wherever a screen waits on the server
 * (in place of the plain round spinner); small button spinners stay as they
 * are.
 *
 * `overlay` puts it on a white rounded card over a dimmed screen, for the
 * "saving…" moments that cover a form (login, OTP, trip actions). `fill`
 * centres it on the whole screen without blocking touches - for a list whose
 * header would otherwise push it below the middle.
 */
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useEffect, useRef } from 'react';
import {
  Animated,
  Easing,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';

import { AppColors, Primary, TextShade } from '@/core/constants/colors';
import { Typography } from '@/core/constants/typography';
import { themed } from '@/core/theme/themed';

/** The dial runs from -120° (0 km/h, lower left) to +120° (full, lower right). */
const SWEEP = 240;
const START = -SWEEP / 2;
const TICKS = 9;
/** 0 -> full -> 0 takes twice this. */
const SPEED_MS = 1200;
/** The blue line is drawn as this many short pieces along the dial. */
const SEGMENTS = 60;

const rad = (deg: number) => (deg * Math.PI) / 180;

/** A point on the circle, 0° pointing straight up, clockwise positive. */
const polar = (c: number, r: number, deg: number) => ({
  x: c + r * Math.sin(rad(deg)),
  y: c - r * Math.cos(rad(deg)),
});

type Props = {
  /** Dial width in dp. */
  size?: number;
  /** Optional line under the dial, e.g. "Loading LR…". */
  label?: string;
  /** White card over a dimmed, touch-blocking backdrop. */
  overlay?: boolean;
  /** Centred over the whole screen (absolute), touches pass through. */
  fill?: boolean;
  /**
   * With `fill`: a white veil over the page, which blocks touches - for a
   * refresh, or reloading a page that already shows (older) data.
   */
  veil?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function TruckLoader({ size = 120, label, overlay = false, fill = false, veil = false, style }: Props) {
  /**
   * One Animated value drives everything, on the NATIVE driver: the needle's
   * angle, and the blue line behind it - SEGMENTS short pieces along the
   * dial, each lit once the needle has passed it. So the line always reaches
   * exactly the needle, from 0 all the way to full and back, and keeps moving
   * while the JS thread is busy loading the page (a JS-driven loader froze
   * half-way through exactly then).
   */
  const progress = useRef(new Animated.Value(0)).current;
  const bob = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const ease = Easing.inOut(Easing.cubic);
    const anims = [
      Animated.loop(
        Animated.sequence([
          Animated.timing(progress, { toValue: 1, duration: SPEED_MS, easing: ease, useNativeDriver: true }),
          Animated.timing(progress, { toValue: 0, duration: SPEED_MS, easing: ease, useNativeDriver: true }),
        ]),
      ),
      Animated.loop(
        Animated.sequence([
          Animated.timing(bob, { toValue: 1, duration: 180, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
          Animated.timing(bob, { toValue: 0, duration: 180, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        ]),
      ),
    ];
    anims.forEach((a) => a.start());
    return () => anims.forEach((a) => a.stop());
  }, [progress, bob]);

  const stroke = Math.max(6, Math.round(size * 0.075));
  const c = size / 2;
  const r = c - stroke / 2 - 1;
  const from = polar(c, r, START);
  const to = polar(c, r, START + SWEEP);
  // Large-arc flag 1: the dial is more than half a circle.
  const arc = `M ${from.x} ${from.y} A ${r} ${r} 0 1 1 ${to.x} ${to.y}`;

  const needleStyle = {
    transform: [
      { rotate: progress.interpolate({ inputRange: [0, 1], outputRange: [`${START}deg`, `${START + SWEEP}deg`] }) },
    ],
  };
  const truckStyle = {
    transform: [{ translateY: bob.interpolate({ inputRange: [0, 1], outputRange: [0, -1.5] }) }],
  };

  // The blue line: pieces laid along the dial, each fading in as the needle
  // reaches it (and out as it comes back).
  const pieceLength = ((r * rad(SWEEP)) / SEGMENTS) * 1.25;
  const pieces = Array.from({ length: SEGMENTS }, (_, i) => {
    const mid = START + (SWEEP * (i + 0.5)) / SEGMENTS;
    const at = polar(c, r, mid);
    const edge = i === 0 || i === SEGMENTS - 1;
    return (
      <Animated.View
        key={i}
        style={{
          position: 'absolute',
          left: at.x - pieceLength / 2,
          top: at.y - stroke / 2,
          width: pieceLength,
          height: stroke,
          borderRadius: edge ? stroke / 2 : 0,
          backgroundColor: AppColors.primary,
          opacity: progress.interpolate({
            inputRange: [i / SEGMENTS, (i + 1) / SEGMENTS],
            outputRange: [0, 1],
            extrapolate: 'clamp',
          }),
          transform: [{ rotate: `${mid}deg` }],
        }}
      />
    );
  });

  const ticks = Array.from({ length: TICKS }, (_, i) => {
    const deg = START + (SWEEP * i) / (TICKS - 1);
    const outer = polar(c, r - stroke * 0.9, deg);
    const inner = polar(c, r - stroke * (i % 2 === 0 ? 2.1 : 1.6), deg);
    // The last two marks are the red "top speed" zone.
    const red = i >= TICKS - 2;
    return (
      <Line
        key={i}
        x1={inner.x}
        y1={inner.y}
        x2={outer.x}
        y2={outer.y}
        stroke={red ? AppColors.error500 : Primary.c500}
        strokeWidth={i % 2 === 0 ? 2.2 : 1.4}
        strokeLinecap="round"
      />
    );
  });

  const needleLength = r - stroke * 1.4;
  const hub = Math.max(5, size * 0.07);
  const truckSize = Math.round(size * 0.3);

  const dial = (
    <View style={[styles.wrap, style]} accessibilityRole="progressbar" accessibilityLabel={label}>
      <View style={{ width: size, height: size }}>
        <Svg width={size} height={size}>
          <Path d={arc} stroke={Primary.c100} strokeWidth={stroke} strokeLinecap="round" fill="none" />
        </Svg>

        {pieces}

        <Svg width={size} height={size} style={StyleSheet.absoluteFill} pointerEvents="none">
          {ticks}
        </Svg>

        {/* The needle turns around the dial's centre: a full-size box rotated. */}
        <Animated.View style={[styles.needleBox, { width: size, height: size }, needleStyle]}>
          <View
            style={{
              position: 'absolute',
              left: c - 1.5,
              top: c - needleLength,
              width: 3,
              height: needleLength,
              borderRadius: 2,
              backgroundColor: AppColors.error500,
            }}
          />
        </Animated.View>

        <Svg width={size} height={size} style={StyleSheet.absoluteFill} pointerEvents="none">
          <Circle cx={c} cy={c} r={hub} fill={AppColors.primary} />
          <Circle cx={c} cy={c} r={hub * 0.4} fill={AppColors.white} />
        </Svg>

        <Animated.View style={[styles.truck, { top: c + hub + size * 0.04, width: size }, truckStyle]}>
          <MaterialCommunityIcons name="truck-fast" size={truckSize} color={AppColors.primary} />
        </Animated.View>
      </View>
      {label ? <Text style={styles.label}>{label}</Text> : null}
    </View>
  );

  if (fill) {
    return (
      <View style={[styles.fill, veil && styles.veil]} pointerEvents={veil ? 'auto' : 'none'}>
        {dial}
      </View>
    );
  }
  if (!overlay) return dial;
  return (
    <View style={styles.backdrop} pointerEvents="auto">
      <View style={styles.card}>{dial}</View>
    </View>
  );
}

const styles = themed(() => ({
  wrap: { alignItems: 'center', justifyContent: 'center' },
  needleBox: { position: 'absolute', left: 0, top: 0 },
  truck: { position: 'absolute', left: 0, alignItems: 'center' },
  label: { ...Typography.body2.regular, color: TextShade.c700, marginTop: 10, textAlign: 'center' },
  fill: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  veil: { backgroundColor: 'rgba(255, 255, 255, 0.82)' },
  backdrop: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.25)',
  },
  card: {
    paddingHorizontal: 22,
    paddingTop: 20,
    paddingBottom: 14,
    borderRadius: 20,
    backgroundColor: AppColors.white,
    elevation: 6,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
}));
