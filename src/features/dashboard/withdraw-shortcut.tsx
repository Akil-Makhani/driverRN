import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Pressable, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppColors } from '@/core/constants/colors';
import { Strings } from '@/core/constants/strings';
import { Typography } from '@/core/constants/typography';
import { themed } from '@/core/theme/themed';

/**
 * Home: a Withdraw button fixed at the bottom-right corner (it stays put
 * while the trip list scrolls), straight to Wallet > Withdraw
 * (app/withdraw.tsx).
 */
export function WithdrawShortcut() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  return (
    <Pressable
      onPress={() => router.push('/withdraw')}
      style={({ pressed }) => [styles.fab, { bottom: insets.bottom + 20 }, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel={Strings.withdrawHomeHint}
    >
      <MaterialCommunityIcons name="bank-transfer-out" size={22} color={AppColors.white} />
      <Text style={styles.text}>{Strings.withdrawTitle}</Text>
    </Pressable>
  );
}

const styles = themed(() => ({
  fab: {
    position: 'absolute',
    right: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: 999,
    backgroundColor: AppColors.primary,
    elevation: 6,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
  },
  pressed: { opacity: 0.85 },
  text: { ...Typography.button2.extraBold, color: AppColors.white },
}));
