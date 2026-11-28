/**
 * After a driver cancels a trip they had accepted, the trip screen goes back
 * to the dashboard and this sheet comes up there: how many trips they have
 * cancelled this period, how many more the Tempo App Setting limit allows
 * (per day / per month / in total), and the penalty taken from the wallet.
 *
 * The trip screen fills the store from the cancel-info it read before the
 * cancel (so the counts are one on from what it said); the dashboard renders
 * <CancelNotice />, and closing it clears the store.
 */
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';

import { AppColors, TextShade } from '@/core/constants/colors';
import { Strings } from '@/core/constants/strings';
import { Typography } from '@/core/constants/typography';
import { localDigits } from '@/core/i18n/language';
import { themed } from '@/core/theme/themed';
import { formatRupees } from '@/core/utils/number-format';
import type { TripCancelInfo } from '@/types/trip';

export interface CancelNoticeData {
  /** Cancels this period, counting the one just made. */
  used: number;
  period: 'day' | 'month' | 'total';
  /** Unset: no limit in Tempo App Setting. */
  limit?: number;
  left?: number;
  /** Penalty taken for this cancel, and the wallet after it. */
  charge: number;
  balanceAfter?: number;
}

interface CancelNoticeState {
  notice: CancelNoticeData | null;
  show: (notice: CancelNoticeData) => void;
  clear: () => void;
}

export const useCancelNoticeStore = create<CancelNoticeState>((set) => ({
  notice: null,
  show: (notice) => set({ notice }),
  clear: () => set({ notice: null }),
}));

/**
 * The notice for a cancel that just went through, from the cancel-info read
 * before it. Null when there is nothing to say: a pending offer declined (no
 * count, no penalty), or an older server that sends no count.
 */
export function cancelNoticeFrom(
  info: TripCancelInfo | null | undefined,
  charge: number,
): CancelNoticeData | null {
  if (!info) return null;
  const hasCount = info.cancelsUsed != null || (info.cancelLimit != null && info.cancelsLeft != null);
  if (!hasCount && charge <= 0) return null;
  const used =
    info.cancelsUsed != null
      ? info.cancelsUsed + 1
      : info.cancelLimit != null && info.cancelsLeft != null
        ? info.cancelLimit - info.cancelsLeft + 1
        : 0;
  return {
    used,
    period: info.cancelLimitPeriod ?? 'day',
    limit: info.cancelLimit,
    left: info.cancelsLeft != null ? Math.max(0, info.cancelsLeft - 1) : undefined,
    charge,
    balanceAfter: charge > 0 ? info.balanceAfter : undefined,
  };
}

const whenWord = (p: CancelNoticeData['period']) =>
  p === 'month' ? Strings.cancelLimitMonth : p === 'total' ? Strings.cancelLimitTotal : Strings.cancelLimitToday;
const perWord = (p: CancelNoticeData['period']) =>
  p === 'month' ? Strings.cancelNoticePerMonth : p === 'total' ? Strings.cancelNoticePerTotal : Strings.cancelNoticePerDay;

const fill = (text: string, n: CancelNoticeData) =>
  text
    .split('{when}')
    .join(whenWord(n.period))
    .split('{per}')
    .join(perWord(n.period))
    .replace('{used}', localDigits(String(n.used)))
    .replace('{left}', localDigits(String(n.left ?? 0)))
    .replace('{limit}', localDigits(String(n.limit ?? 0)));

export function CancelNotice() {
  const insets = useSafeAreaInsets();
  const notice = useCancelNoticeStore((s) => s.notice);
  const clear = useCancelNoticeStore((s) => s.clear);

  // A Modal draws over every screen; keep it to the dashboard.
  const [focused, setFocused] = useState(true);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );

  if (!notice) return null;

  const usedUp = notice.limit != null && (notice.left ?? 0) <= 0;
  const limitLine =
    notice.limit != null ? fill(usedUp ? Strings.cancelNoticeUsedUp : Strings.cancelNoticeLeft, notice) : null;

  return (
    <Modal visible={focused} transparent animationType="slide" onRequestClose={clear} statusBarTranslucent>
      <View style={styles.scrim}>
        <Pressable style={styles.close} onPress={clear} hitSlop={12} accessibilityRole="button">
          <MaterialCommunityIcons name="close" size={30} color="#FFFFFF" />
        </Pressable>

        <View style={styles.sheet}>
          <View style={styles.band}>
            <View style={styles.bandStripe} />
            <View style={styles.bandIcon}>
              <MaterialCommunityIcons name="alert" size={46} color={AppColors.error600} />
            </View>
          </View>

          <View style={[styles.body, { paddingBottom: insets.bottom + 20 }]}>
            <View style={styles.chip}>
              <Text style={styles.chipText}>{Strings.cancelNoticeChip}</Text>
            </View>

            {notice.used > 0 ? (
              <Text style={styles.title}>{fill(Strings.cancelNoticeTitle, notice)}</Text>
            ) : (
              <Text style={styles.title}>{Strings.cancelChargeTakenTitle}</Text>
            )}

            {limitLine ? (
              <View style={[styles.line, usedUp && styles.lineBad]}>
                <MaterialCommunityIcons
                  name={usedUp ? 'cancel' : 'information-outline'}
                  size={20}
                  color={usedUp ? AppColors.error600 : AppColors.primary}
                />
                <Text style={[styles.lineText, usedUp && styles.lineTextBad]}>{limitLine}</Text>
              </View>
            ) : null}

            {notice.charge > 0 ? (
              <View style={[styles.line, styles.lineBad]}>
                <MaterialCommunityIcons name="wallet-outline" size={20} color={AppColors.error600} />
                <View style={styles.lineBody}>
                  <Text style={[styles.lineText, styles.lineTextBad, styles.bold]}>
                    {`${Strings.cancelPenaltyLabel}  -${Strings.rupeesSign}${formatRupees(notice.charge)}`}
                  </Text>
                  {notice.balanceAfter !== undefined ? (
                    <Text style={styles.lineSub}>
                      {`${Strings.sideBarWallet}: ${Strings.rupeesSign}${formatRupees(notice.balanceAfter)}`}
                    </Text>
                  ) : null}
                </View>
              </View>
            ) : null}

            <Text style={styles.warn}>{Strings.cancelNoticeWarn}</Text>

            <Pressable onPress={clear} style={styles.button} android_ripple={{ color: '#00000022' }}>
              <Text style={styles.buttonText}>{Strings.cancelChargeTakenOk}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = themed(() => ({
  scrim: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.5)' },
  close: { alignSelf: 'flex-end', marginRight: 18, marginBottom: 14, padding: 4 },
  sheet: {
    backgroundColor: AppColors.white,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    overflow: 'hidden',
  },
  band: {
    height: 120,
    backgroundColor: '#FDA29B',
    justifyContent: 'center',
    paddingHorizontal: 22,
    overflow: 'hidden',
  },
  bandStripe: {
    position: 'absolute',
    left: -40,
    right: -40,
    top: 40,
    height: 34,
    backgroundColor: '#FECDCA',
    transform: [{ rotate: '-6deg' }],
  },
  bandIcon: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
  body: { paddingHorizontal: 22, paddingTop: 18, gap: 12 },
  chip: {
    alignSelf: 'flex-start',
    backgroundColor: '#FEF3F2',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 5,
  },
  chipText: { ...Typography.body2.bold, color: AppColors.error600 },
  title: { ...Typography.h3.extraBold, color: AppColors.text },
  line: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: AppColors.primary,
    backgroundColor: AppColors.secondary100,
  },
  lineBad: { borderColor: '#FDA29B', backgroundColor: '#FEF3F2' },
  lineBody: { flex: 1, gap: 2 },
  lineText: { ...Typography.body2.regular, color: AppColors.text, flex: 1 },
  lineTextBad: { color: AppColors.error600 },
  lineSub: { ...Typography.caption.regular, color: TextShade.c700 },
  bold: { ...Typography.body2.bold },
  warn: { ...Typography.caption.regular, color: TextShade.c600 },
  button: {
    marginTop: 4,
    backgroundColor: AppColors.primary,
    borderRadius: 999,
    paddingVertical: 16,
    alignItems: 'center',
  },
  buttonText: { ...Typography.button1.extraBold, color: AppColors.white },
}));
