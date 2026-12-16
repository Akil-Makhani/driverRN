/**
 * Port of lib/common/view/sidebar.dart.
 *
 * Flutter used a full-width Scaffold Drawer opened by a GlobalKey. Here it is
 * a full-screen modal: it looks identical (the Dart drawer was already
 * screenWidth wide), and it avoids adding a drawer navigator just to host one
 * menu that every screen opens the same way.
 *
 * The selected row is derived from the current route rather than stored in a
 * SidebarSelectionModel — the route is already the source of truth, and the
 * Dart copy could drift out of sync with it after a notification deep-link.
 */
import { Ionicons } from '@expo/vector-icons';
import * as Application from 'expo-application';
import { usePathname, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ActionConfirmDialog } from '@/components/action-confirm-dialog';
import { AppColors, Primary, TextShade, tc } from '@/core/constants/colors';
import { Strings } from '@/core/constants/strings';
import { Typography } from '@/core/constants/typography';
import { resetTo } from '@/core/navigation';
import { useSession } from '@/core/session';
import { useAuthStore } from '@/features/auth/auth-store';
import { DriverAvatar } from '@/components/driver-avatar';
import { useProfilePhoto } from '@/features/profile/use-profile-photo';
import { themed } from '@/core/theme/themed';

interface Props {
  visible: boolean;
  onClose: () => void;
}

type Destination =
  | '/dashboard'
  | '/history'
  | '/cancelled'
  | '/wallet'
  | '/withdraw'
  | '/subscription'
  | '/profile'
  | '/complete-details'
  | '/test-location';

export function Sidebar({ visible, onClose }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const user = useSession((s) => s.user);
  const testLocationAccess = user?.testLocationAccess === true;

  // The admin switches Test location on or off per driver from the panel, so
  // re-read the profile each time the menu opens: the row appears or goes
  // without the driver having to restart the app.
  useEffect(() => {
    if (visible) void useAuthStore.getState().loadProfile();
  }, [visible]);

  const [dialog, setDialog] = useState<'logout' | 'delete' | null>(null);
  // Same as Profile: tap the photo to see it large, or to add one.
  const photo = useProfilePhoto();

  const go = (destination: Destination) => {
    onClose();
    // Already there: just close, so tapping the current row is a no-op rather
    // than pushing a duplicate screen.
    if (pathname === destination) return;
    // Every menu screen sits directly on the dashboard, so the phone's Back
    // button goes home from any of them, and Back on the dashboard closes the
    // app. `replace` used to swap the dashboard out, which made Back from
    // History or Wallet close the app instead. dismissTo pops back to the
    // dashboard, or puts it in place when it is not on the stack.
    router.dismissTo('/dashboard');
    if (destination !== '/dashboard') router.push(destination);
  };

  const handleLogout = async () => {
    setDialog(null);
    onClose();
    await useAuthStore.getState().logout();
    useAuthStore.getState().resetLogin();
    useAuthStore.getState().resetOtp();
    resetTo('/(auth)/login');
  };

  const handleDelete = async () => {
    setDialog(null);
    onClose();
    await useAuthStore.getState().deleteAccount();
    useAuthStore.getState().resetLogin();
    useAuthStore.getState().resetOtp();
    resetTo('/(auth)/login');
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={onClose}
      presentationStyle="fullScreen"
    >
      <View style={[styles.container, { paddingTop: insets.top + 12 }]}>
        <View style={styles.profileCard}>
          <Pressable
            onPress={photo.showPhoto}
            accessibilityRole="imagebutton"
            accessibilityLabel={Strings.profilePhotoTitle}
          >
            <DriverAvatar style={styles.avatar} />
          </Pressable>
          <View style={styles.profileText}>
            <Text style={styles.name} numberOfLines={1}>
              {user?.name ?? ''}
            </Text>
            <Text style={styles.mobile} numberOfLines={1}>
              {`+${Strings.commonCountryCode} ${user?.mobileNumber ?? ''}`}
            </Text>
          </View>
          <Pressable
            onPress={onClose}
            hitSlop={12}
            style={styles.close}
            accessibilityRole="button"
            accessibilityLabel={Strings.dialogCancel}
          >
            <Ionicons name="close" size={20} color={AppColors.white} />
          </Pressable>
        </View>

        <ScrollView
          style={styles.menu}
          contentContainerStyle={[styles.menuContent, { paddingBottom: insets.bottom + 20 }]}
        >
          <SidebarCell
            icon="home-outline"
            title={Strings.sideBarHome}
            selected={pathname === '/dashboard'}
            onPress={() => go('/dashboard')}
          />
          <SidebarCell
            icon="time-outline"
            title={Strings.sideBarTripHistory}
            selected={pathname === '/history'}
            onPress={() => go('/history')}
          />
          <SidebarCell
            icon="close-circle-outline"
            title={Strings.sideBarCancelledTrips}
            selected={pathname === '/cancelled'}
            onPress={() => go('/cancelled')}
          />
          <SidebarCell
            icon="wallet-outline"
            title={Strings.sideBarWallet}
            selected={pathname === '/wallet'}
            onPress={() => go('/wallet')}
          />
          {/* Withdraw: past withdrawals and the bank account they are paid to.
              Hidden from the menu for now (the screen itself is untouched).
          <SidebarCell
            icon="cash-outline"
            title={Strings.sideBarWithdraw}
            selected={pathname === '/withdraw'}
            onPress={() => go('/withdraw')}
          />
          */}
          {/* Subscription: ring first on every new order. */}
          <SidebarCell
            icon="star-outline"
            title={Strings.sideBarSubscription}
            selected={pathname === '/subscription'}
            onPress={() => go('/subscription')}
          />
          <SidebarCell
            icon="person-circle-outline"
            title={Strings.sideBarProfile}
            selected={pathname === '/profile'}
            onPress={() => go('/profile')}
          />
          {/* Tiles Drop drivers: the registration details (licence, photos)
              they can add or change at any time. */}
          {user?.detailsStatus && (
            <SidebarCell
              icon="id-card-outline"
              title={Strings.detailsMenu}
              selected={pathname === '/complete-details'}
              onPress={() => go('/complete-details')}
            />
          )}
          {/* Only for drivers the admin gave access (Tempo > Driver Access):
              lets a tester outside Morbi receive tempo offers as if they were
              near the pickup. */}
          {testLocationAccess && (
            <SidebarCell
              icon="locate-outline"
              title="Test location"
              selected={pathname === '/test-location'}
              onPress={() => go('/test-location')}
            />
          )}
          {/* Play requires the privacy policy to be reachable from inside the
              app, not only from the store listing. */}
          <SidebarCell
            icon="shield-checkmark-outline"
            title={Strings.sideBarPrivacyPolicy}
            selected={false}
            onPress={() => {
              onClose();
              router.push('/privacy-policy');
            }}
          />
          <SidebarCell
            icon="trash-outline"
            title={Strings.sideBarDeleteAccount}
            selected={false}
            danger
            onPress={() => setDialog('delete')}
          />
          <View style={styles.logoutGap} />

          {/* Inside the scroll, not pinned under it: on a small phone a pinned
              button ate the bottom of the list and hid Delete Account. */}
          <Pressable
            onPress={() => setDialog('logout')}
            style={styles.logoutButton}
          >
            <Ionicons name="log-out-outline" size={20} color={AppColors.primary} />
            <Text style={styles.logoutText}>{Strings.logout}</Text>
          </Pressable>

          {/* Which build this phone is actually running. Two drivers reporting
              different behaviour is nearly always two different builds, and
              without this there is no way to tell them apart from the outside. */}
          <Text style={styles.version}>
            {`Tiles Drop Saathi  v${Application.nativeApplicationVersion ?? ''} (${Application.nativeBuildVersion ?? ''})`}
          </Text>
        </ScrollView>
      </View>

      {/* Both account dialogs use the app's own confirmation popup, like the
          trip steps, and stay in the primary colour: the icon, label and
          wording already say what is about to happen, and a red card read as
          another theme. */}
      <ActionConfirmDialog
        visible={dialog === 'logout'}
        tone="primary"
        icon="logout"
        label={Strings.logoutLabel}
        title={Strings.logoutTitle}
        message={Strings.logoutMessage}
        cancelLabel={Strings.cancel}
        confirmLabel={Strings.logoutAction}
        confirmIcon="logout"
        onConfirm={() => void handleLogout()}
        onCancel={() => setDialog(null)}
      />
      <ActionConfirmDialog
        visible={dialog === 'delete'}
        tone="primary"
        icon="account-remove-outline"
        label={Strings.deleteAccountLabel}
        title={Strings.deleteAccountTitle}
        message={Strings.deleteAccountConfirm}
        cancelLabel={Strings.cancel}
        confirmLabel={Strings.deleteAccountAction}
        confirmIcon="trash-can-outline"
        onConfirm={() => void handleDelete()}
        onCancel={() => setDialog(null)}
      />
      {/* Inside the sidebar's Modal, so the viewer opens over the menu. */}
      {photo.overlays}
    </Modal>
  );
}

interface CellProps {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  selected: boolean;
  onPress: () => void;
  /** Red icon tile, for the row that cannot be undone. */
  danger?: boolean;
}

function SidebarCell({ icon, title, selected, onPress, danger }: CellProps) {
  const accent = danger ? AppColors.error600 : AppColors.primary;
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.cell,
        selected && styles.cellSelected,
        pressed && !selected && styles.cellPressed,
      ]}
    >
      <View
        style={[
          styles.iconTile,
          { backgroundColor: selected ? 'rgba(255,255,255,0.18)' : danger ? tc('#FEF3F2') : Primary.c100 },
        ]}
      >
        <Ionicons name={icon} size={20} color={selected ? AppColors.white : accent} />
      </View>
      <Text
        style={[
          styles.cellText,
          { color: selected ? AppColors.white : danger ? AppColors.error600 : AppColors.text },
        ]}
      >
        {title}
      </Text>
      <Ionicons
        name="chevron-forward"
        size={18}
        color={selected ? AppColors.white : TextShade.c400}
      />
    </Pressable>
  );
}

const styles = themed(() => ({
  container: {
    flex: 1,
    backgroundColor: AppColors.white,
    paddingHorizontal: 20,
  },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 14,
    borderRadius: 14,
    backgroundColor: AppColors.primary,
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 2,
    borderColor: AppColors.white,
  },
  profileText: { flex: 1, marginLeft: 12, marginRight: 8 },
  name: { ...Typography.subtitle1.extraBold, color: AppColors.white },
  mobile: { ...Typography.body2.medium, color: Primary.c100, marginTop: 3 },
  close: {
    alignSelf: 'flex-start',
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  menu: { flex: 1, marginTop: 12 },
  menuContent: { flexGrow: 1 },
  logoutGap: { height: 16 },
  cell: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    marginVertical: 3,
    borderRadius: 10,
  },
  cellSelected: { backgroundColor: AppColors.primary },
  cellPressed: { backgroundColor: AppColors.secondary100 },
  iconTile: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cellText: { ...Typography.button2.extraBold, marginLeft: 12, flex: 1 },
  logoutButton: {
    height: 50,
    // Sits at the foot of a tall screen, and simply follows the list (with a
    // gap) once the list is long enough to scroll.
    marginTop: 'auto',
    marginHorizontal: 20,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Primary.c300,
    backgroundColor: Primary.c100,
  },
  logoutText: {
    ...Typography.button2.extraBold,
    color: AppColors.primary,
    marginLeft: 10,
  },
  version: {
    ...Typography.caption.regular,
    color: TextShade.c500,
    textAlign: 'center',
    marginTop: 12,
  },
}));
