/**
 * "Today's Earnings ₹1,250 ⌄" across the top of the dashboard. Tapping it
 * opens a sheet with Today, Last 7 days, This month and Last 3 months, each
 * with its total and trip count; the one picked shows in the strip.
 *
 * The figures come from the wallet (GET /driver/wallet), which already lists
 * every delivered tempo trip with its payout and delivery time, so the strip
 * and the Wallet screen always agree. Only trip earnings count here, not
 * payments or charges: this is what the driver earned, not what is due.
 *
 * Periods run on the phone's clock from local midnight. When the wallet can't
 * be loaded (an account without one, or no internet on first load) the strip
 * is not shown at all rather than showing a wrong ₹0.
 */
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppColors, Primary, TextShade } from '@/core/constants/colors';
import { Strings } from '@/core/constants/strings';
import { Typography } from '@/core/constants/typography';
import { WalletRepository } from '@/core/services/wallet-repository';
import { themed } from '@/core/theme/themed';
import { formatRupees } from '@/core/utils/number-format';
import { isSuccess } from '@/types/api';
import type { WalletTrip } from '@/types/wallet';

type Period = 'today' | '7days' | 'month' | '3months';

const PERIODS: Period[] = ['today', '7days', 'month', '3months'];

/** The strip's heading for each period. A function: Strings follow the language. */
const heading = (p: Period): string =>
  ({
    today: Strings.earningsToday,
    '7days': Strings.earnings7Days,
    month: Strings.earningsMonth,
    '3months': Strings.earnings3Months,
  })[p];

const optionLabel = (p: Period): string =>
  ({
    today: Strings.earningsOptToday,
    '7days': Strings.earningsOpt7Days,
    month: Strings.earningsOptMonth,
    '3months': Strings.earningsOpt3Months,
  })[p];

/** Local midnight at the start of each period. */
function periodStart(p: Period, now = new Date()): number {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  switch (p) {
    case '7days':
      d.setDate(d.getDate() - 6); // today and the 6 days before it
      break;
    case 'month':
      d.setDate(1);
      break;
    case '3months':
      d.setMonth(d.getMonth() - 3);
      break;
    default:
      break;
  }
  return d.getTime();
}

interface Total {
  amount: number;
  trips: number;
}

function totalFor(trips: WalletTrip[], p: Period): Total {
  const from = periodStart(p);
  let amount = 0;
  let count = 0;
  for (const t of trips) {
    const at = t.deliveredAtIso ? Date.parse(t.deliveredAtIso) : NaN;
    if (Number.isNaN(at) || at < from) continue;
    amount += t.amount || 0;
    count += 1;
  }
  return { amount, trips: count };
}

// Kept for the session, so coming back to the dashboard shows the same period.
let lastPeriod: Period = 'today';

export function EarningsStrip({ refreshKey }: { refreshKey?: unknown }) {
  const insets = useSafeAreaInsets();
  const [trips, setTrips] = useState<WalletTrip[] | null>(null);
  const [period, setPeriod] = useState<Period>(lastPeriod);
  const [open, setOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      const response = await WalletRepository.getWallet();
      if (isSuccess(response) && response.data) setTrips(response.data.trips ?? []);
    } catch (e) {
      if (__DEV__) console.log('earnings: getWallet failed:', e);
    }
  }, []);

  // On opening the dashboard, and again after a trip is delivered.
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );
  useEffect(() => {
    if (refreshKey !== undefined) void load();
  }, [refreshKey, load]);

  if (!trips) return null;

  const pick = (p: Period) => {
    lastPeriod = p;
    setPeriod(p);
    setOpen(false);
  };
  const current = totalFor(trips, period);

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.strip, pressed && styles.stripPressed]}
        accessibilityRole="button"
      >
        <Text style={styles.heading} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
          {heading(period)}
        </Text>
        <Text style={styles.amount} numberOfLines={1}>
          {`${Strings.rupeesSign}${formatRupees(current.amount)}`}
        </Text>
        <Ionicons name="chevron-down" size={22} color={AppColors.text} />
      </Pressable>

      <Modal
        visible={open}
        transparent
        animationType="slide"
        onRequestClose={() => setOpen(false)}
        statusBarTranslucent
      >
        <View style={styles.root}>
          <Pressable style={styles.scrim} onPress={() => setOpen(false)} />
          <View style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}>
            <View style={styles.handle} />
            <Text style={styles.title}>{Strings.earningsSheetTitle}</Text>
            {PERIODS.map((p) => {
              const t = totalFor(trips, p);
              const active = p === period;
              return (
                <Pressable
                  key={p}
                  onPress={() => pick(p)}
                  style={[styles.option, active && styles.optionActive]}
                  android_ripple={{ color: Primary.c100 }}
                >
                  <Ionicons
                    name={active ? 'radio-button-on' : 'radio-button-off'}
                    size={22}
                    color={active ? AppColors.primary : TextShade.c500}
                  />
                  <View style={styles.optionMain}>
                    <Text style={styles.optionLabel}>{optionLabel(p)}</Text>
                    <Text style={styles.optionTrips}>
                      {Strings.earningsTripCount.replace('{count}', String(t.trips))}
                    </Text>
                  </View>
                  <Text style={styles.optionAmount}>
                    {`${Strings.rupeesSign}${formatRupees(t.amount)}`}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = themed(() => ({
  strip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: Primary.c200,
  },
  stripPressed: { opacity: 0.8 },
  heading: { ...Typography.subtitle1.extraBold, color: AppColors.text, flex: 1, marginRight: 12 },
  amount: { ...Typography.h4.extraBold, color: AppColors.text, marginRight: 8 },
  root: { flex: 1, justifyContent: 'flex-end' },
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.45)' },
  sheet: {
    backgroundColor: AppColors.white,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  handle: {
    alignSelf: 'center',
    width: 42,
    height: 4,
    borderRadius: 2,
    backgroundColor: TextShade.c200,
    marginBottom: 16,
  },
  title: { ...Typography.h4.extraBold, color: AppColors.text, marginBottom: 10 },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 12,
    marginTop: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: TextShade.c200,
  },
  optionActive: { borderColor: AppColors.primary, backgroundColor: Primary.c100 },
  optionMain: { flex: 1, marginLeft: 12 },
  optionLabel: { ...Typography.subtitle2.extraBold, color: AppColors.text },
  optionTrips: { ...Typography.caption.regular, color: TextShade.c600, marginTop: 2 },
  optionAmount: { ...Typography.subtitle1.extraBold, color: AppColors.success500 },
}));
