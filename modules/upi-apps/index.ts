import { requireOptionalNativeModule } from 'expo';

export interface UpiApp {
  packageName: string;
  name: string;
  /** data:image/png;base64,... - the app's own icon from this phone ('' if none). */
  icon: string;
}

interface UpiAppsModule {
  list(): UpiApp[];
  open(url: string, packageName: string): boolean;
}

// Android-only. Null on iOS and in a build made before this module was added,
// so callers fall back to a fixed list of apps.
const native = requireOptionalNativeModule<UpiAppsModule>('UpiApps');

/** Whether this build can list the phone's UPI apps. */
export const canListUpiApps = (): boolean => native != null;

/** The UPI apps installed on this phone, with their icons. */
export function installedUpiApps(): UpiApp[] {
  try {
    return native?.list() ?? [];
  } catch {
    return [];
  }
}

/** Opens a upi:// link in one chosen app; false when that app is not there. */
export function openInUpiApp(url: string, packageName: string): boolean {
  try {
    return native?.open(url, packageName) ?? false;
  } catch {
    return false;
  }
}
