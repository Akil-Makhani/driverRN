/** Port of lib/common/view/notification_bell_view.dart. */
import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AppColors } from '@/core/constants/colors';
import { Strings } from '@/core/constants/strings';
import { useThemeStore } from '@/core/theme/theme';
import { Typography } from '@/core/constants/typography';
import { themed } from '@/core/theme/themed';

interface Props {
  count: number;
  onPress: () => void;
}

/**
 * The bell, with the light/dark switch just before it: a moon in light mode
 * (tap for dark), a sun in dark mode (tap for light). The choice is kept
 * (core/theme/theme.ts).
 */
export function NotificationBell({ count, onPress }: Props) {
  return (
    <View style={styles.row}>
      <ThemeToggle />
      <Bell count={count} onPress={onPress} />
    </View>
  );
}

export function ThemeToggle() {
  const dark = useThemeStore((s) => s.scheme) === 'dark';
  return (
    <Pressable
      onPress={() => useThemeStore.getState().toggle()}
      hitSlop={8}
      style={({ pressed }) => [styles.toggle, pressed && styles.togglePressed]}
      accessibilityRole="switch"
      accessibilityState={{ checked: dark }}
      accessibilityLabel={dark ? Strings.themeToLight : Strings.themeToDark}
    >
      <Ionicons name={dark ? 'sunny-outline' : 'moon-outline'} size={22} color={AppColors.text} />
    </Pressable>
  );
}

function Bell({ count, onPress }: Props) {
  return (
    <Pressable onPress={onPress} hitSlop={8}>
      <View>
        <Ionicons name="notifications-outline" size={26} color={AppColors.text} />
        {count > 0 && (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{count}</Text>
          </View>
        )}
      </View>
    </Pressable>
  );
}

const styles = themed(() => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  toggle: { padding: 2, borderRadius: 999 },
  togglePressed: { opacity: 0.6 },
  badge: {
    position: 'absolute',
    right: -3,
    top: -6,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: 9,
    backgroundColor: AppColors.notificationBadge,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    ...Typography.overline1.bold,
    color: AppColors.white,
    textAlign: 'center',
    // The 1.5 letterSpacing from overline1 pushes a centred glyph off-centre
    // inside a circle; zero it here only.
    letterSpacing: 0,
  },
}));
