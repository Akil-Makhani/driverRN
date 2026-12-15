/**
 * A view that "breathes": it zooms in a little and back out, over and over,
 * so the eye goes to it. Used for the whole pending offer card while the
 * siren rings, so everything on it (weight, earning, pickup, drop) zooms
 * together.
 *
 * Size only: no glow, no shadow, no extra colour (the user asked for none).
 * Zooms from its centre, and only by a few percent, so the card stays inside
 * the 12 px margins around it.
 */
import { useEffect, useRef, type ReactNode } from 'react';
import { Animated, Easing, type StyleProp, type ViewStyle } from 'react-native';

export function PulsingView({
  children,
  style,
  grow = 1.04,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  grow?: number;
}) {
  const t = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const ease = Easing.inOut(Easing.quad);
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(t, { toValue: 1, duration: 650, easing: ease, useNativeDriver: true }),
        Animated.timing(t, { toValue: 0, duration: 650, easing: ease, useNativeDriver: true }),
        Animated.delay(350),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [t]);

  const scale = t.interpolate({ inputRange: [0, 1], outputRange: [1, grow] });
  return <Animated.View style={[style, { transform: [{ scale }] }]}>{children}</Animated.View>;
}
