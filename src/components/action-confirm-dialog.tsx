/**
 * "Are you sure?" before a step that tells someone else something — the office,
 * the customer, the other drivers — and cannot be taken back from the app.
 *
 * A coloured icon and two full-size buttons rather than ConfirmDialog's text
 * links, because these are tapped in a cab, often in a hurry,
 * and ConfirmDialog's small grey text buttons were easy to miss or mis-hit.
 * The trip steps and the offer answers all use the 'primary' tone, so every
 * confirmation reads as part of the app's own theme; the icon and wording are
 * what tell one step from another. The other tones remain for a dialog that
 * needs to stand apart.
 */
import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Pressable, StyleSheet, Text, View, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppColors, Primary, TextShade, tc } from '@/core/constants/colors';
import { Typography } from '@/core/constants/typography';
import { themed } from '@/core/theme/themed';

export type ConfirmTone = 'primary' | 'warning' | 'success' | 'danger';

/** Strong colour for the icon, label and confirm button; soft wash and ring behind the icon. */
const TONES = (): Record<ConfirmTone, { strong: string; soft: string; ring: string }> => ({
  primary: { strong: AppColors.primary, soft: Primary.c100, ring: Primary.c300 },
  warning: { strong: '#F79009', soft: tc('#FFFAEB'), ring: tc('#FEC84B') },
  success: { strong: AppColors.success500, soft: AppColors.success50, ring: AppColors.success300 },
  danger: { strong: AppColors.error500, soft: tc('#FEF3F2'), ring: tc('#FDA29B') },
});

type IconName = keyof typeof MaterialCommunityIcons.glyphMap;

interface Props {
  visible: boolean;
  tone: ConfirmTone;
  icon: IconName;
  /** Small coloured caption over the title naming the step, e.g. "VEHICLE THERE". */
  label?: string;
  title: string;
  message: string;
  /** Key facts about what is being confirmed, one short line each. */
  details?: string[];
  /** A live note beside the label, e.g. the seconds left on an offer. */
  badge?: string;
  /**
   * Omit confirmLabel and onConfirm for a message with nothing to confirm (an
   * LR that has just downloaded, shown where it is already open): the dialog
   * then has a single button, drawn solid, that closes it.
   */
  confirmLabel?: string;
  confirmIcon?: IconName;
  cancelLabel: string;
  cancelIcon?: IconName;
  onConfirm?: () => void;
  onCancel: () => void;
  /** Extra content between the message and the buttons, e.g. a reason picker. */
  children?: ReactNode;
  /** Greys out the confirm button until the content above is filled in. */
  confirmDisabled?: boolean;
}

export function ActionConfirmDialog({
  visible,
  tone,
  icon,
  label,
  title,
  message,
  details,
  badge,
  confirmLabel,
  confirmIcon = 'check',
  cancelLabel,
  cancelIcon = 'close',
  onConfirm,
  onCancel,
  children,
  confirmDisabled = false,
}: Props) {
  const colors = TONES()[tone];
  const hasConfirm = Boolean(confirmLabel && onConfirm);
  // With nothing to confirm, the one button is the whole answer, so it is
  // drawn solid instead of as the quiet outlined alternative.
  const cancelTint = hasConfirm ? TextShade.c800 : AppColors.white;
  // The card stays between the status bar and the navigation bar; a tall one
  // (the cancel reasons) scrolls in the middle while its buttons stay put.
  const insets = useSafeAreaInsets();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      // Android hardware back cancels, like every other dialog in the app.
      onRequestClose={onCancel}
    >
      {/* Lifts the card clear of the keyboard when the content has a text field. */}
      <KeyboardAvoidingView style={styles.fill} behavior="padding">
        <Pressable
          style={[styles.scrim, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 }]}
          onPress={onCancel}
        >
          {/* Stop taps inside the card from reaching the scrim. */}
          <Pressable style={[styles.card, { borderColor: colors.strong }]} onPress={() => {}}>
            <ScrollView
              style={styles.body}
              contentContainerStyle={styles.bodyContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
            <View style={[styles.iconWrap, { backgroundColor: colors.soft, borderColor: colors.ring }]}>
              <MaterialCommunityIcons name={icon} size={40} color={colors.strong} />
            </View>

            {(label || badge) && (
              <View style={styles.labelRow}>
                {!!label && (
                  <View style={[styles.labelPill, { backgroundColor: colors.soft }]}>
                    <Text style={[styles.labelText, { color: colors.strong }]}>{label}</Text>
                  </View>
                )}
                {!!badge && (
                  <View style={[styles.badge, { borderColor: colors.ring }]}>
                    <MaterialCommunityIcons name="timer-sand" size={13} color={colors.strong} />
                    <Text style={[styles.badgeText, { color: colors.strong }]}>{badge}</Text>
                  </View>
                )}
              </View>
            )}

            <Text style={styles.title}>{title}</Text>
            <Text style={styles.message}>{message}</Text>

            {!!details?.length && (
              <View style={[styles.details, { backgroundColor: colors.soft }]}>
                {details.map((line) => (
                  <Text key={line} style={styles.detailText} numberOfLines={3}>
                    {line}
                  </Text>
                ))}
              </View>
            )}

            {children}
            </ScrollView>

            <View style={styles.actions}>
              <Pressable
                onPress={onCancel}
                style={({ pressed }) => [
                  styles.button,
                  hasConfirm ? styles.cancelButton : [styles.soleButton, { backgroundColor: colors.strong }],
                  pressed && styles.pressed,
                ]}
              >
                <MaterialCommunityIcons name={cancelIcon} size={18} color={cancelTint} />
                <Text style={[styles.buttonText, styles.buttonTextFit, { color: cancelTint }]} numberOfLines={2}>
                  {cancelLabel}
                </Text>
              </Pressable>
              {hasConfirm && (
              <Pressable
                onPress={onConfirm}
                disabled={confirmDisabled}
                style={({ pressed }) => [
                  styles.button,
                  styles.confirmButton,
                  { backgroundColor: colors.strong },
                  pressed && styles.pressed,
                  confirmDisabled && styles.disabled,
                ]}
              >
                <MaterialCommunityIcons name={confirmIcon} size={18} color={AppColors.white} />
                {/* Shrinks, then wraps to a second line, inside the button: a long
                    Gujarati/Hindi label ran past its edge with the icon. */}
                <Text
                  style={[styles.buttonText, styles.buttonTextFit, { color: AppColors.white }]}
                  numberOfLines={2}
                  adjustsFontSizeToFit
                  minimumFontScale={0.8}
                >
                  {confirmLabel}
                </Text>
              </Pressable>
              )}
            </View>
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = themed(() => ({
  scrim: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  body: { alignSelf: 'stretch', flexShrink: 1 },
  bodyContent: { alignItems: 'center' },
  card: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '100%',
    borderRadius: 18,
    // All round in the tone's colour, thicker on top: a top-only border was
    // cut off by the rounded corners and read as half a frame.
    borderWidth: 2,
    borderTopWidth: 6,
    backgroundColor: AppColors.white,
    paddingHorizontal: 20,
    paddingTop: 24,
    paddingBottom: 20,
    alignItems: 'center',
  },
  iconWrap: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14 },
  labelPill: { borderRadius: 999, paddingHorizontal: 12, paddingVertical: 4 },
  labelText: { ...Typography.body2.extraBold, letterSpacing: 0.6 },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  badgeText: { ...Typography.body2.extraBold },
  title: {
    ...Typography.h4.extraBold,
    color: AppColors.text,
    textAlign: 'center',
    marginTop: 10,
  },
  message: {
    ...Typography.body2.regular,
    color: TextShade.c700,
    textAlign: 'center',
    marginTop: 8,
  },
  details: {
    alignSelf: 'stretch',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginTop: 14,
    gap: 4,
  },
  detailText: { ...Typography.body2.semiBold, color: AppColors.text },
  actions: { flexDirection: 'row', gap: 10, marginTop: 22, alignSelf: 'stretch' },
  button: {
    minHeight: 50,
    paddingVertical: 6,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 8,
  },
  cancelButton: {
    flex: 1,
    backgroundColor: AppColors.white,
    borderWidth: 1.5,
    borderColor: TextShade.c200,
  },
  // The step itself gets the wider button: it is the one the driver came for.
  confirmButton: { flex: 1.4 },
  soleButton: { flex: 1 },
  pressed: { opacity: 0.8 },
  disabled: { opacity: 0.4 },
  fill: { flex: 1 },
  buttonText: { ...Typography.button2.extraBold },
  buttonTextFit: { flexShrink: 1, textAlign: 'center' },
}));
