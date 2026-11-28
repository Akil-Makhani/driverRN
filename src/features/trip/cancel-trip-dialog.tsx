/**
 * The confirmation behind "Cancel this trip", with the reason for it.
 *
 * The app's own confirmation popup (ActionConfirmDialog), the same one behind
 * Vehicle There, In Transit, Delivered and the account actions, in the app's
 * primary colour. It used to be a one-off card with a solid red button, which
 * read as a different theme next to every other popup on the trip screen.
 *
 * Handing a trip back puts the order out to every other driver again and tells
 * the customer, so the office wants to know why. The driver picks one of the
 * common reasons, or "Other" and types it; YES, CANCEL stays greyed out until
 * there is one. The reason goes to the server in English whatever language
 * the driver reads the app in, because it is the office that reads it.
 *
 * Cancelling a tempo trip after accepting it costs the driver the cancel
 * charge set in Tempo App Setting, taken from their wallet. The screen reads
 * it (GET cancel-info) as the popup opens and passes it in; the popup shows
 * the charge and the wallet before -> after, and YES, CANCEL waits until that
 * has loaded, so nobody is charged an amount they were not shown. The charge
 * goes back to the server as expectedCharge with the cancel.
 *
 * KEEP TRIP is the left, outlined button and YES, CANCEL the filled one, as in
 * every other confirmation: the card tells the driver what is about to happen,
 * and a tap on the dimmed area or Android's back button still keeps the trip.
 */
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { ActionConfirmDialog } from '@/components/action-confirm-dialog';
import type { TripCancelInfo } from '@/types/trip';
import { AppColors, Primary, TextShade } from '@/core/constants/colors';
import { Strings } from '@/core/constants/strings';
import { Typography } from '@/core/constants/typography';
import { en } from '@/core/i18n/en';
import { formatRupees } from '@/core/utils/number-format';
import { themed } from '@/core/theme/themed';

const REASONS = [
  'cancelReasonVehicle',
  'cancelReasonFar',
  'cancelReasonCustomer',
  'cancelReasonLoad',
  'cancelReasonEmergency',
  'cancelReasonOther',
] as const;

type ReasonKey = (typeof REASONS)[number];

/** The cancel charge as the popup has it: still loading, read, or failed. */
export type CancelInfoState =
  | { status: 'loading' }
  | { status: 'ready'; info: TripCancelInfo }
  | { status: 'failed' };

interface Props {
  visible: boolean;
  charge: CancelInfoState;
  /** Called with the reason and the charge the driver was shown, ready to send. */
  onConfirm: (reason: string, expectedCharge: number) => void;
  /** Also fires on a tap outside the card and on Android's back button. */
  onCancel: () => void;
}

export function CancelTripDialog({ visible, charge, onConfirm, onCancel }: Props) {
  const [selected, setSelected] = useState<ReasonKey | null>(null);
  const [otherText, setOtherText] = useState('');

  // Every opening starts blank, so a reason picked for an earlier attempt is
  // not sent by a quick tap on YES, CANCEL.
  useEffect(() => {
    if (!visible) return;
    setSelected(null);
    setOtherText('');
  }, [visible]);

  const isOther = selected === 'cancelReasonOther';
  const reason = !selected ? '' : isOther ? otherText.trim() : en[selected];
  const info = charge.status === 'ready' ? charge.info : null;
  const canConfirm = Boolean(reason) && info !== null && info.cancellable;
  // With a penalty the popup leads with it (label and the sentence under the
  // title); YES, CANCEL then opens a second popup that asks about the penalty
  // on its own before anything is sent - see the trip screen.
  const penalty = info?.cancellable && info.charge > 0 ? formatRupees(info.charge) : null;

  return (
    <ActionConfirmDialog
      visible={visible}
      tone="primary"
      icon="truck-remove-outline"
      label={penalty ? Strings.cancelPenaltyLabel : Strings.cancelTripLabel}
      title={Strings.cancelTripTitle}
      message={
        penalty
          ? `${Strings.cancelPenaltyBody.replace('{amount}', penalty)}\n\n${Strings.cancelTripBody}`
          : Strings.cancelTripBody
      }
      cancelLabel={Strings.cancelTripDismiss}
      cancelIcon="arrow-left"
      confirmLabel={Strings.cancelTripConfirm}
      confirmIcon="close-circle-outline"
      confirmDisabled={!canConfirm}
      onConfirm={() => {
        if (canConfirm && info) onConfirm(reason, info.charge);
      }}
      onCancel={onCancel}
    >
      <ChargeBox charge={charge} />
      {info?.cancellable ? <LimitNote info={info} /> : null}
      {/* Scrolls on a small phone, so the penalty above and the buttons below stay on screen. */}
      {/* The dialog's body scrolls as a whole (ActionConfirmDialog), so the
          reasons need no scroll of their own. */}
      <View style={styles.reasonsScroll}>
      <View style={styles.reasons}>
        <Text style={styles.prompt}>{Strings.cancelReasonPrompt}</Text>
        {REASONS.map((key) => {
          const active = selected === key;
          return (
            <Pressable
              key={key}
              onPress={() => setSelected(key)}
              style={[styles.option, active && styles.optionActive]}
              accessibilityRole="radio"
              accessibilityState={{ selected: active }}
            >
              <MaterialCommunityIcons
                name={active ? 'radiobox-marked' : 'radiobox-blank'}
                size={20}
                color={active ? AppColors.primary : TextShade.c500}
              />
              <Text style={styles.optionText}>{Strings[key]}</Text>
            </Pressable>
          );
        })}
        {isOther && (
          <TextInput
            value={otherText}
            onChangeText={setOtherText}
            placeholder={Strings.cancelReasonPlaceholder}
            placeholderTextColor={TextShade.c500}
            style={styles.input}
            maxLength={300}
            multiline
            autoFocus
          />
        )}
      </View>
      </View>
    </ActionConfirmDialog>
  );
}

/**
 * Tempo App Setting's cancel limit, when there is one: how many cancels the
 * driver has left, or that this is the last. Once none are left the server
 * marks the trip not cancellable and ChargeBox shows its message instead.
 */
/** The period word for the limit: today / this month / in total. */
function limitWhen(info: TripCancelInfo): string {
  return info.cancelLimitPeriod === 'month'
    ? Strings.cancelLimitMonth
    : info.cancelLimitPeriod === 'total'
      ? Strings.cancelLimitTotal
      : Strings.cancelLimitToday;
}

/**
 * After the cancel went through: how many cancels are left now (the info was
 * read before it, so one fewer), or null without a limit.
 */
export function cancelLimitAfterText(info: TripCancelInfo | null | undefined): string | null {
  if (!info || info.cancelLimit == null || info.cancelsLeft == null) return null;
  const left = Math.max(0, info.cancelsLeft - 1);
  // Counting the one just made.
  const used = info.cancelLimit - left;
  const text = left > 0 ? Strings.cancelLimitDone : Strings.cancelLimitUsedUp;
  return text
    .split('{when}')
    .join(limitWhen(info))
    .replace('{used}', String(used))
    .replace('{left}', String(left))
    .replace('{limit}', String(info.cancelLimit));
}

/** "You can cancel 4 more trips today (limit 5)", or null without a limit. */
export function cancelLimitText(info: TripCancelInfo | null | undefined): string | null {
  if (!info || info.cancelLimit == null || info.cancelsLeft == null) return null;
  const when =
    info.cancelLimitPeriod === 'month'
      ? Strings.cancelLimitMonth
      : info.cancelLimitPeriod === 'total'
        ? Strings.cancelLimitTotal
        : Strings.cancelLimitToday;
  // Left after this one, since the popup is asking about this cancel.
  return (info.cancelsLeft <= 1 ? Strings.cancelLimitLast : Strings.cancelLimitLeft)
    .replace('{when}', when)
    .replace('{left}', String(info.cancelsLeft - 1))
    .replace('{limit}', String(info.cancelLimit));
}

function LimitNote({ info }: { info: TripCancelInfo }) {
  const text = cancelLimitText(info);
  if (!text) return null;
  const last = (info.cancelsLeft ?? 0) <= 1;
  return (
    <View style={[styles.limitBox, last && styles.limitBoxLast]}>
      <MaterialCommunityIcons
        name={last ? 'alert-outline' : 'information-outline'}
        size={20}
        color={last ? AppColors.error500 : AppColors.primary}
      />
      <Text style={[styles.limitText, last && styles.limitTextLast]}>{text}</Text>
    </View>
  );
}

/** The charge and what it does to the wallet, above the reasons. */
function ChargeBox({ charge }: { charge: CancelInfoState }) {
  if (charge.status === 'loading') {
    return (
      <View style={[styles.chargeBox, styles.chargeBoxQuiet]}>
        <ActivityIndicator size="small" color={AppColors.primary} />
        <Text style={styles.chargeNote}>{Strings.cancelChargeLoading}</Text>
      </View>
    );
  }
  if (charge.status === 'failed') {
    return (
      <View style={[styles.chargeBox, styles.chargeBoxWarn]}>
        <Text style={styles.chargeWarnText}>{Strings.cancelChargeFailed}</Text>
      </View>
    );
  }

  const { info } = charge;
  if (!info.cancellable) {
    return (
      <View style={[styles.chargeBox, styles.chargeBoxWarn]}>
        <Text style={styles.chargeWarnText}>{info.reason ?? Strings.cancelTripFailed}</Text>
      </View>
    );
  }
  if (info.charge <= 0) {
    return (
      <View style={[styles.chargeBox, styles.chargeBoxQuiet]}>
        <Text style={styles.chargeNote}>{Strings.cancelChargeNone}</Text>
      </View>
    );
  }

  const belowZero = info.balanceAfter !== undefined && info.balanceAfter < 0;
  return (
    <View style={[styles.chargeBox, styles.chargeBoxWarn]}>
      <MaterialCommunityIcons name="alert-circle" size={26} color={AppColors.error500} />
      <View style={styles.chargeText}>
        <Text style={styles.chargeTitle}>
          {Strings.cancelChargeLine.replace('{amount}', formatRupees(info.charge))}
        </Text>
        {info.walletBalance !== undefined && info.balanceAfter !== undefined && (
          <Text style={styles.chargeNote}>
            {Strings.cancelChargeBalance
              .replace('{now}', formatRupees(info.walletBalance))
              .replace('{after}', formatRupees(info.balanceAfter))}
          </Text>
        )}
        {belowZero && <Text style={styles.chargeNote}>{Strings.cancelChargeBelowZero}</Text>}
      </View>
    </View>
  );
}

const styles = themed(() => ({
  limitBox: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: Primary.c100,
  },
  limitBoxLast: { backgroundColor: '#FEF3F2' },
  limitText: { ...Typography.body2.semiBold, color: AppColors.primary, flex: 1 },
  limitTextLast: { color: AppColors.error600 },
  chargeBox: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginTop: 14,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  chargeBoxWarn: { backgroundColor: '#FEF3F2', borderColor: '#FDA29B' },
  chargeBoxQuiet: { backgroundColor: Primary.c100, borderColor: Primary.c300, alignItems: 'center' },
  chargeText: { flex: 1, gap: 3 },
  chargeTitle: { ...Typography.h4.extraBold, color: AppColors.error500 },
  chargeWarnText: { ...Typography.body2.semiBold, color: AppColors.error500, flex: 1 },
  chargeNote: { ...Typography.body2.regular, color: TextShade.c700, flexShrink: 1 },
  reasonsScroll: { alignSelf: 'stretch' },
  reasons: { alignSelf: 'stretch', marginTop: 14, gap: 6 },
  prompt: { ...Typography.body2.semiBold, color: AppColors.text, marginBottom: 2 },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: TextShade.c200,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  optionActive: { borderColor: AppColors.primary, backgroundColor: Primary.c100 },
  optionText: { ...Typography.body2.semiBold, color: AppColors.text, flexShrink: 1 },
  input: {
    ...Typography.body2.regular,
    color: AppColors.text,
    borderWidth: 1,
    borderColor: Primary.c300,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    minHeight: 64,
    textAlignVertical: 'top',
  },
}));
