/**
 * Google Play's "prominent disclosure" for background location.
 *
 * Play policy requires this to appear BEFORE the OS permission prompt, not
 * alongside or after it: the app was rejected once for calling
 * requestBackgroundPermissionsAsync() straight from the duty toggle, so the
 * system dialog was the first thing a driver saw.
 *
 * The copy has to name the data ("location"), state that collection continues
 * when the app is closed or not in use, and give the purpose — those exact
 * points are what a reviewer checks for. Declining must be a real choice, so
 * "Not now" leaves the driver on duty with tracking simply off rather than
 * blocking the toggle.
 *
 * It must come before EVERY location prompt, foreground included: Play
 * rejected 1.0.9 ("Inadequate Prominent Disclosure") because the duty toggle
 * raised the OS foreground prompt first and showed this only before the
 * background one. So every request in the app goes through
 * confirmLocationDisclosure() below, from the host mounted in the root layout.
 */
import { create } from 'zustand';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppColors, Primary, TextShade } from '@/core/constants/colors';
import { Strings } from '@/core/constants/strings';
import { Typography } from '@/core/constants/typography';
import { themed } from '@/core/theme/themed';

interface Props {
  visible: boolean;
  /** Driver accepted — the caller then requests the OS permission. */
  onAccept: () => void;
  /** Driver declined. Duty still changes; tracking stays off. */
  onDecline: () => void;
}

// ── One disclosure for the whole app ─────────────────────────

/**
 * The foreground prompt is followed straight away by the background one; a
 * disclosure accepted this recently covers both, so the driver is not shown
 * the same card twice in a row.
 */
const RECENT_MS = 60_000;

const useDisclosureStore = create<{
  resolve: ((accepted: boolean) => void) | null;
  acceptedAt: number;
}>(() => ({ resolve: null, acceptedAt: 0 }));

/**
 * Shows the prominent disclosure and resolves with the driver's answer. Call
 * it right before any OS location permission prompt, and prompt only on true.
 */
export function confirmLocationDisclosure(): Promise<boolean> {
  const { resolve, acceptedAt } = useDisclosureStore.getState();
  if (Date.now() - acceptedAt < RECENT_MS) return Promise.resolve(true);
  // One on screen already: this caller is declined rather than left waiting.
  if (resolve) return Promise.resolve(false);
  return new Promise<boolean>((r) => useDisclosureStore.setState({ resolve: r }));
}

function answer(accepted: boolean) {
  const { resolve } = useDisclosureStore.getState();
  useDisclosureStore.setState({
    resolve: null,
    acceptedAt: accepted ? Date.now() : 0,
  });
  resolve?.(accepted);
}

/** Mounted once, in the root layout, over every screen. */
export function LocationDisclosureHost() {
  const open = useDisclosureStore((s) => s.resolve !== null);
  return (
    <LocationDisclosureDialog
      visible={open}
      onAccept={() => answer(true)}
      onDecline={() => answer(false)}
    />
  );
}

export function LocationDisclosureDialog({ visible, onAccept, onDecline }: Props) {
  const insets = useSafeAreaInsets();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      // Hardware back counts as declining, never as silent consent.
      onRequestClose={onDecline}
    >
      {/* Deliberately not dismissable by tapping the scrim: consent has to be
          an explicit choice between the two buttons. */}
      <View style={styles.scrim}>
        <View style={[styles.card, { marginBottom: insets.bottom }]}>
          <Text style={styles.title}>{Strings.locationDisclosureTitle}</Text>

          <ScrollView style={styles.bodyScroll} showsVerticalScrollIndicator={false}>
            <Text style={styles.body}>{Strings.locationDisclosureBody}</Text>
            <Text style={styles.body}>{Strings.locationDisclosureUsage}</Text>
            <Text style={styles.body}>{Strings.locationDisclosureControl}</Text>
          </ScrollView>

          <View style={styles.actions}>
            <Pressable onPress={onDecline} style={styles.declineButton}>
              <Text style={styles.declineText}>
                {Strings.locationDisclosureDecline}
              </Text>
            </Pressable>
            <View style={styles.actionGap} />
            <Pressable onPress={onAccept} style={styles.acceptButton}>
              <Text style={styles.acceptText}>
                {Strings.locationDisclosureAccept}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = themed(() => ({
  scrim: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  card: {
    width: '100%',
    maxHeight: '80%',
    backgroundColor: AppColors.white,
    borderRadius: 16,
    padding: 20,
  },
  title: {
    ...Typography.h4.extraBold,
    color: AppColors.text,
    marginBottom: 12,
  },
  bodyScroll: { flexGrow: 0 },
  body: {
    ...Typography.body1.regular,
    color: TextShade.c800,
    lineHeight: 22,
    marginBottom: 12,
  },
  actions: { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
  actionGap: { width: 12 },
  declineButton: {
    flex: 1,
    height: 48,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: Primary.c300,
    backgroundColor: Primary.c100,
    alignItems: 'center',
    justifyContent: 'center',
  },
  declineText: { ...Typography.button2.extraBold, color: AppColors.primary },
  acceptButton: {
    flex: 1,
    height: 48,
    borderRadius: 8,
    backgroundColor: AppColors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  acceptText: { ...Typography.button2.extraBold, color: AppColors.white },
}));
