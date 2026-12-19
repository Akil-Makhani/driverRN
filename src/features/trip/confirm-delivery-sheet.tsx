/**
 * The tempo driver's Delivered: the same sheet as Confirm Load, filled with
 * what was loaded. Product and size are fixed by then — only the quantity and
 * weight actually handed over can change, and those go to the admin panel and
 * the customer as the delivered figures.
 *
 * Tempo trips also need the customer's 6-digit delivery code (sent to them
 * when the trip went In Transit). The sheet checks it with the server before
 * closing, so a wrong code is fixed here; Delivered sends it again and the
 * server checks it once more.
 */
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppColors, Primary, TextShade } from '@/core/constants/colors';
import { Typography } from '@/core/constants/typography';
import { AppException } from '@/core/api/errors';
import { DashboardRepository } from '@/core/services/dashboard-repository';
import {
  ReceivedDeliveryCodes,
  useReceivedDeliveryCode,
} from '@/core/storage/received-delivery-codes';
import { requireOptionalNativeModule } from 'expo-modules-core';
import { Strings } from '@/core/constants/strings';
import { localDigits } from '@/core/i18n/language';
import { digitsOnly } from '@/core/utils/number-format';
import type { DispatchedProduct } from '@/types/trip';
import {
  loadSheetStyles as styles,
  NumberField,
  RowLine,
  useSheetKeyboard,
} from './confirm-load-sheet';
import { LoadChangeNotice } from './load-change-notice';
import { PhotoViewer } from './photo-viewer';
import {
  checkPhotos,
  closePhotoPicker,
  PhotoCheckNotice,
  type PhotoSlot,
  TripPhotoPicker,
  TripPhotoSlots,
} from './trip-photo-slots';
import { themed } from '@/core/theme/themed';

const CODE_LENGTH = 6;

export interface DeliveredLine {
  qty: number;
  weight: number;
}

interface Props {
  visible: boolean;
  /** The trip's confirmed load, one row per line, in the server's order. */
  loaded: DispatchedProduct[];
  /** The trip pays a fare, so a weight change moves the driver's earning. */
  hasFare: boolean;
  tripId: string;
  /** Photos CONFIRM waits for: the delivery photo and the proof of delivery. */
  photoSlots: PhotoSlot[];
  /** Ask for the customer's delivery code (tempo trips). */
  needsCode: boolean;
  onCancel: () => void;
  onConfirm: (lines: DeliveredLine[], deliveryCode?: string) => void;
}

export function ConfirmDeliverySheet({
  visible,
  loaded,
  hasFare,
  tripId,
  photoSlots,
  needsCode,
  onCancel,
  onConfirm,
}: Props) {
  const insets = useSafeAreaInsets();
  const [lines, setLines] = useState<DeliveredLine[]>([]);
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState<string | null>(null);
  /** The box was filled from the code popup (OK / Copy), not typed. */
  const [autoFilled, setAutoFilled] = useState(false);
  const [checking, setChecking] = useState(false);
  const scrollRef = useRef<ScrollView>(null);
  const codeInputRef = useRef<TextInput>(null);
  const { contentRef, keyboardOpen } = useSheetKeyboard(scrollRef, codeInputRef);

  // Every opening starts from what was loaded, so a cancelled edit is not
  // carried into the next attempt.
  useEffect(() => {
    if (visible) {
      setLines(loaded.map((l) => ({ qty: l.qty ?? 0, weight: l.weight ?? 0 })));
      const sent = needsCode ? ReceivedDeliveryCodes.forTrip(tripId) : undefined;
      setCode(sent ?? '');
      setAutoFilled(!!sent);
      setCodeError(null);
      setChecking(false);
    }
  }, [visible, loaded, needsCode, tripId]);

  // A code that arrives (OK / Copy on its popup) while the sheet is open
  // fills an empty box straight away.
  const lastSent = useReceivedDeliveryCode((s) => s.last);
  useEffect(() => {
    if (!visible || !needsCode || !lastSent || lastSent.tripId !== tripId) return;
    setCode(lastSent.code);
    setAutoFilled(true);
    setCodeError(null);
  }, [lastSent, visible, needsCode, tripId]);

  /** PASTE: the 6 digits from the clipboard (e.g. after Copy code). */
  const pasteCode = async () => {
    if (requireOptionalNativeModule('ExpoClipboard') == null) return;
    const Clipboard = await import('expo-clipboard');
    const text = await Clipboard.getStringAsync().catch(() => '');
    const digits = digitsOnly(text ?? '', 6);
    if (digits.length !== 6) {
      setCodeError(Strings.deliveryCodeNothingToPaste);
      return;
    }
    setCode(digits);
    setAutoFilled(false);
    setCodeError(null);
  };

  const update = (index: number, change: Partial<DeliveredLine>) =>
    setLines((prev) => prev.map((l, i) => (i === index ? { ...l, ...change } : l)));

  /** The code box sits at the top of the list: bring it into view with its error. */
  const showCodeError = (message: string) => {
    setCodeError(message);
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  };

  /**
   * The delivery code is checked first - it is compulsory, and a wrong code
   * must say so rather than be hidden behind the photos popup - then the
   * photos. Nothing is delivered unless the server accepts the code.
   */
  const confirm = async () => {
    if (checking) return;
    if (needsCode) {
      if (code.length !== 6) {
        showCodeError(Strings.deliveryCodeRequired);
        return;
      }
      Keyboard.dismiss();
      setChecking(true);
      setCodeError(null);
      try {
        await DashboardRepository.checkDeliveryCode(tripId, code);
      } catch (e) {
        showCodeError(codeErrorText(e));
        return;
      } finally {
        setChecking(false);
      }
    }
    // Photos are optional at Delivered: the customer's delivery code is the
    // proof. Only a photo still uploading holds the step up.
    if (!checkPhotos(photoSlots, Strings.confirmDelivery, Strings.deliveryPhotosRequired, false)) {
      return;
    }
    onConfirm(lines, needsCode ? code : undefined);
  };

  const sum = (rows: { qty?: number; weight?: number }[], key: 'qty' | 'weight') =>
    rows.reduce((total, row) => total + Math.trunc(row[key] ?? 0), 0);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={() => {
        if (!closePhotoPicker()) onCancel();
      }}
    >
      {/* The whole sheet rides up on the keyboard, so the field being typed
          in, the rows around it and Confirm all stay in view. Earlier the
          sheet stayed put and a keyboard-aware list padded its end by the
          keyboard height: Confirm sat behind the keyboard and the list
          scrolled into a blank strip. keyboard-controller's version, because
          React Native's own KeyboardAvoidingView does nothing in a Modal now
          that the app draws edge to edge. */}
      <KeyboardAvoidingView behavior="padding" style={styles.scrim}>
        {/* A tap outside the sheet closes it, as the step dialogs do. Nothing
            is lost: every opening starts again from what was loaded. */}
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={() => {
            Keyboard.dismiss();
            onCancel();
          }}
        />

        <View style={[styles.sheet, { paddingBottom: (keyboardOpen ? 0 : insets.bottom) + 10 }]}>
          <View style={styles.handle} />
          <Text style={styles.title}>{Strings.confirmDelivery}</Text>

          {/* Outside the scroll, so it stays in view while a field is edited. */}
          <LoadChangeNotice
            hint={Strings.loadNoticeDeliverHint}
            fromWeight={sum(loaded, 'weight')}
            toWeight={sum(lines, 'weight')}
            fromQty={sum(loaded, 'qty')}
            toQty={sum(lines, 'qty')}
            hasFare={hasFare}
          />

          <ScrollView
            ref={scrollRef}
            style={styles.list}
            contentContainerStyle={styles.listContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator
          >
            <View ref={contentRef}>
            {/* First, and inside the scroll: outside it the keyboard covered
                the field and squeezed the rows to a strip. */}
            {needsCode ? (
              <View style={codeStyles.box}>
                <View style={codeStyles.head}>
                  <Text style={codeStyles.label}>{Strings.deliveryCodeLabel}</Text>
                  <Pressable
                    style={codeStyles.paste}
                    onPress={() => void pasteCode()}
                    hitSlop={8}
                    accessibilityRole="button"
                  >
                    <MaterialCommunityIcons name="content-paste" size={16} color={AppColors.primary} />
                    <Text style={codeStyles.pasteText}>{Strings.deliveryCodePaste}</Text>
                  </Pressable>
                </View>
                <Text style={codeStyles.hint}>{Strings.deliveryCodeHint}</Text>
                <CodeBoxes
                  inputRef={codeInputRef}
                  code={code}
                  hasError={codeError != null}
                  onChange={(digits) => {
                    setCode(digits);
                    setAutoFilled(false);
                    if (codeError) setCodeError(null);
                  }}
                  onSubmit={() => void confirm()}
                />
                {autoFilled && !codeError ? (
                  <View style={codeStyles.filled}>
                    <MaterialCommunityIcons name="check-circle" size={16} color={AppColors.success500} />
                    <Text style={codeStyles.filledText}>{Strings.deliveryCodeAutoFilled}</Text>
                  </View>
                ) : null}
                {codeError ? <Text style={codeStyles.error}>{codeError}</Text> : null}
              </View>
            ) : null}
            {loaded.map((item, index) => {
              // What actually went on the tempo, which the driver may have
              // changed from the order at Confirm Load.
              const product = item.changeInProduct?.name ?? item.product?.name ?? '';
              const size = item.changeInSubItem?.name ?? item.subItem?.name;
              return (
                <View key={index} style={styles.row}>
                  <View style={styles.rowHeader}>
                    <Text style={styles.rowHeaderCell}>{Strings.loadedLoad}</Text>
                    <Text style={styles.rowHeaderCell}>{Strings.deliveredLoad}</Text>
                  </View>
                  <RowLine left={Strings.product} right={<Locked text={product} />} />
                  {size ? <RowLine left={Strings.size} right={<Locked text={size} />} /> : null}
                  <RowLine
                    left={localDigits(`${Math.trunc(item.qty ?? 0)}`)}
                    right={
                      <NumberField
                        value={lines[index]?.qty}
                        onChange={(v) => update(index, { qty: v })}
                      />
                    }
                  />
                  <RowLine
                    left={localDigits(`${Math.trunc(item.weight ?? 0)}KG`)}
                    right={
                      <NumberField
                        value={lines[index]?.weight}
                        onChange={(v) => update(index, { weight: v })}
                      />
                    }
                  />
                </View>
              );
            })}

            <TripPhotoSlots slots={photoSlots} optional />
            </View>
          </ScrollView>

          <View style={styles.actions}>
            <Pressable onPress={onCancel} style={styles.cancelButton}>
              <Text style={styles.cancelText}>{Strings.cancel}</Text>
            </Pressable>
            <View style={styles.actionGap} />
            <Pressable onPress={() => void confirm()} style={styles.confirmButton} disabled={checking}>
              {checking ? (
                <ActivityIndicator size="small" color={AppColors.white} />
              ) : (
                <Text style={styles.confirmText}>{Strings.confirm}</Text>
              )}
            </Pressable>
          </View>
        </View>

        <PhotoCheckNotice />
        <TripPhotoPicker tripId={tripId} />
        <PhotoViewer />
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** The refusal in the driver's language; the server's own sentence is English. */
function codeErrorText(e: unknown): string {
  if (!(e instanceof AppException)) return Strings.deliveryCodeCheckFailed;
  switch (e.code) {
    case 'DELIVERY_CODE_WRONG':
      return Strings.deliveryCodeWrong;
    case 'DELIVERY_CODE_MISSING':
      return Strings.deliveryCodeRequired;
    case 'DELIVERY_CODE_LOCKED':
      return Strings.deliveryCodeLocked;
    case 'DELIVERY_CODE_JUST_SENT':
      return Strings.deliveryCodeJustSent;
    default:
      return e.message || Strings.deliveryCodeCheckFailed;
  }
}

/**
 * The delivery code as six boxes, one digit each, like the login OTP. One wide
 * field went blank the moment it was tapped, so nothing on it said what to type
 * or how many digits were still missing.
 */
function CodeBoxes({
  inputRef,
  code,
  hasError,
  onChange,
  onSubmit,
}: {
  inputRef: React.RefObject<TextInput | null>;
  code: string;
  hasError: boolean;
  onChange: (digits: string) => void;
  onSubmit: () => void;
}) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={codeStyles.boxes}>
      {Array.from({ length: CODE_LENGTH }, (_, i) => {
        const active = focused && i === Math.min(code.length, CODE_LENGTH - 1);
        return (
          <View
            key={i}
            style={[
              codeStyles.digitBox,
              code[i] ? codeStyles.digitBoxFilled : null,
              active ? codeStyles.digitBoxActive : null,
              hasError ? codeStyles.digitBoxError : null,
            ]}
          >
            {code[i] ? (
              // Drawn in the driver's script (२६३५४४); `code` stays ASCII.
              <Text style={codeStyles.digit}>{localDigits(code[i])}</Text>
            ) : active ? (
              <View style={codeStyles.caret} />
            ) : null}
          </View>
        );
      })}
      <TextInput
        ref={inputRef}
        style={codeStyles.hiddenInput}
        value={code}
        onChangeText={(text) => onChange(digitsOnly(text, CODE_LENGTH))}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        accessibilityLabel={Strings.deliveryCodePlaceholder}
        keyboardType="number-pad"
        autoComplete="off"
        maxLength={CODE_LENGTH}
        caretHidden
        returnKeyType="done"
        onSubmitEditing={onSubmit}
      />
    </View>
  );
}

/** Product and size as plain text: fixed at Confirm Load, not editable here. */
function Locked({ text }: { text: string }) {
  return (
    <View style={lockedStyles.box}>
      <Text style={lockedStyles.text}>{text}</Text>
    </View>
  );
}

const lockedStyles = themed(() => ({
  box: {
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderRadius: 5,
    backgroundColor: TextShade.c100,
  },
  text: { ...styles.lineLeftText, color: TextShade.c700 },
}));

const codeStyles = themed(() => ({
  box: {
    marginHorizontal: 16,
    marginTop: 12,
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Primary.c300,
    backgroundColor: Primary.c100,
  },
  head: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8 },
  label: { flex: 1, ...Typography.body1.extraBold, color: AppColors.text },
  hint: { ...Typography.body2.medium, color: TextShade.c700, marginTop: 4 },
  boxes: { flexDirection: 'row' as const, gap: 6, marginTop: 10 },
  digitBox: {
    flex: 1,
    height: 50,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: Primary.c300,
    backgroundColor: AppColors.white,
  },
  digitBoxFilled: { borderColor: AppColors.primary },
  digitBoxActive: { borderWidth: 2, borderColor: AppColors.primary },
  digitBoxError: { borderColor: AppColors.error500 },
  digit: { ...Typography.h3.bold, color: AppColors.text },
  caret: { width: 2, height: 24, backgroundColor: AppColors.primary },
  // Invisible, over the boxes: it takes the taps and the typing. The tiny font
  // keeps a tap on any box landing after the last digit, not between two.
  hiddenInput: { position: 'absolute' as const, top: 0, left: 0, right: 0, bottom: 0, opacity: 0, fontSize: 1, padding: 0 },
  paste: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: AppColors.primary,
    backgroundColor: AppColors.white,
  },
  pasteText: { ...Typography.button2.extraBold, color: AppColors.primary },
  filled: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 4, marginTop: 6 },
  filledText: { ...Typography.body2.semiBold, color: AppColors.success500 },
  error: { ...Typography.body2.semiBold, color: AppColors.error500, marginTop: 6 },
}));
