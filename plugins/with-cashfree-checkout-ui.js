const fs = require('fs');
const path = require('path');
const { withDangerousMod } = require('expo/config-plugins');

/**
 * Makes Cashfree's Android checkout (react-native-cashfree-pg-sdk) look and
 * behave like the rest of the app. An app resource with the same name as a
 * library's wins, so each file below replaces Cashfree's own:
 *
 * - `cf_quick_checkout_enabled` = false: no "Select from recently used
 *   payment mode" sheet that pre-picks last time's app (GPay…). The customer
 *   chooses from the full list every time.
 * - `CFUITheme`: Cashfree's checkout theme, same items as theirs but in the
 *   app's teal instead of their purple, and with a see-through dialog window
 *   so the exit dialog below can draw its own rounded card.
 * - `cf_dialog_exit`: the "leave payment?" dialog on back. Cashfree's
 *   ExitDialog looks up tv_title, tv_message, btn_yes and btn_no, so those
 *   ids and view types must stay. It also forces every one of them to the
 *   theme's dark text colour, so each button shows our own label underneath
 *   and the real (transparent, text-less) MaterialButton on top takes the tap.
 *
 * `/android` is gitignored and rebuilt by `prebuild` (EAS Build too), so the
 * files are written from here rather than by hand.
 */

const TEAL = '#004B64';
const HEADER = '<!-- Written by plugins/with-cashfree-checkout-ui.js - do not edit. -->';

const FILES = {
  'values/cashfree.xml': `<?xml version="1.0" encoding="utf-8"?>
${HEADER}
<resources>
    <bool name="cf_quick_checkout_enabled">false</bool>

    <string name="cf_exiting_payment">Leave payment?</string>
    <string name="cf_are_you_sure_you_want_to_exit_payment">Your payment isn\\'t complete yet. If you leave now, no money will be taken.</string>
    <string name="cf_cta_yes">Yes, cancel payment</string>
    <string name="cf_cta_no">Continue payment</string>

    <style name="CFUITheme" parent="Theme.MaterialComponents.Light.NoActionBar">
        <item name="colorPrimary">${TEAL}</item>
        <item name="colorSecondary">${TEAL}</item>
        <item name="materialCardViewStyle">@style/Cashfree.CardView</item>
        <item name="cardViewStyle">@style/Cashfree.CardView</item>
        <item name="bottomSheetDialogTheme">@style/CFBottomSheetDialog</item>
        <item name="alertDialogTheme">@style/TDCashfreeDialog</item>
    </style>

    <style name="TDCashfreeDialog" parent="ThemeOverlay.MaterialComponents.Dialog.Alert">
        <item name="android:windowBackground">@android:color/transparent</item>
        <item name="android:windowMinWidthMajor">88%</item>
        <item name="android:windowMinWidthMinor">88%</item>
        <item name="android:backgroundDimAmount">0.55</item>
        <item name="colorPrimary">${TEAL}</item>
    </style>
</resources>
`,

  'drawable/td_cf_exit_card.xml': `<?xml version="1.0" encoding="utf-8"?>
${HEADER}
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <solid android:color="#FFFFFF" />
    <corners android:radius="28dp" />
</shape>
`,

  'drawable/td_cf_exit_primary.xml': `<?xml version="1.0" encoding="utf-8"?>
${HEADER}
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <gradient android:angle="315" android:startColor="#1A6A85" android:endColor="${TEAL}" />
    <corners android:radius="16dp" />
</shape>
`,

  'drawable/td_cf_exit_icon_bg.xml': `<?xml version="1.0" encoding="utf-8"?>
${HEADER}
<layer-list xmlns:android="http://schemas.android.com/apk/res/android">
    <item>
        <shape android:shape="oval"><solid android:color="#FBE9CC" /></shape>
    </item>
    <item android:bottom="9dp" android:left="9dp" android:right="9dp" android:top="9dp">
        <shape android:shape="oval"><solid android:color="#FDF3E3" /></shape>
    </item>
</layer-list>
`,

  // Material "error_outline".
  'drawable/td_cf_ic_exit.xml': `<?xml version="1.0" encoding="utf-8"?>
${HEADER}
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="34dp" android:height="34dp"
    android:viewportWidth="24" android:viewportHeight="24">
    <path android:fillColor="#D98A12"
        android:pathData="M11,15h2v2h-2zM11,7h2v6h-2zM11.99,2C6.47,2 2,6.48 2,12s4.47,10 9.99,10C17.52,22 22,17.52 22,12S17.52,2 11.99,2zM12,20c-4.42,0 -8,-3.58 -8,-8s3.58,-8 8,-8 8,3.58 8,8 -3.58,8 -8,8z" />
</vector>
`,

  'layout/cf_dialog_exit.xml': `<?xml version="1.0" encoding="utf-8"?>
${HEADER}
<androidx.appcompat.widget.LinearLayoutCompat xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:app="http://schemas.android.com/apk/res-auto"
    android:layout_width="match_parent"
    android:layout_height="wrap_content"
    android:background="@drawable/td_cf_exit_card"
    android:gravity="center_horizontal"
    android:orientation="vertical"
    android:paddingStart="24dp"
    android:paddingTop="28dp"
    android:paddingEnd="24dp"
    android:paddingBottom="16dp">

    <FrameLayout
        android:layout_width="84dp"
        android:layout_height="84dp"
        android:background="@drawable/td_cf_exit_icon_bg">

        <ImageView
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:layout_gravity="center"
            android:importantForAccessibility="no"
            android:src="@drawable/td_cf_ic_exit" />
    </FrameLayout>

    <androidx.appcompat.widget.AppCompatTextView
        android:id="@+id/tv_title"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:layout_marginTop="18dp"
        android:fontFamily="sans-serif-medium"
        android:gravity="center"
        android:text="@string/cf_exiting_payment"
        android:textSize="21sp"
        android:textStyle="bold" />

    <androidx.appcompat.widget.AppCompatTextView
        android:id="@+id/tv_message"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:layout_marginTop="8dp"
        android:alpha="0.65"
        android:gravity="center"
        android:lineSpacingExtra="3dp"
        android:text="@string/cf_are_you_sure_you_want_to_exit_payment"
        android:textSize="15sp" />

    <!-- Continue: our teal pill + white label, Cashfree's button on top. -->
    <FrameLayout
        android:layout_width="match_parent"
        android:layout_height="54dp"
        android:layout_marginTop="24dp"
        android:background="@drawable/td_cf_exit_primary">

        <TextView
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:layout_gravity="center"
            android:fontFamily="sans-serif-medium"
            android:importantForAccessibility="no"
            android:letterSpacing="0.03"
            android:text="@string/cf_cta_no"
            android:textColor="#FFFFFF"
            android:textSize="16sp"
            android:textStyle="bold" />

        <com.google.android.material.button.MaterialButton
            android:id="@+id/btn_no"
            style="@style/Widget.MaterialComponents.Button.TextButton"
            android:layout_width="match_parent"
            android:layout_height="match_parent"
            android:contentDescription="@string/cf_cta_no"
            android:insetTop="0dp"
            android:insetBottom="0dp"
            android:text=""
            app:cornerRadius="16dp"
            app:rippleColor="#33FFFFFF" />
    </FrameLayout>

    <!-- Leave: red label, Cashfree's button on top. -->
    <FrameLayout
        android:layout_width="match_parent"
        android:layout_height="48dp"
        android:layout_marginTop="6dp">

        <TextView
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:layout_gravity="center"
            android:fontFamily="sans-serif-medium"
            android:importantForAccessibility="no"
            android:text="@string/cf_cta_yes"
            android:textColor="#E5484D"
            android:textSize="15sp"
            android:textStyle="bold" />

        <com.google.android.material.button.MaterialButton
            android:id="@+id/btn_yes"
            style="@style/Widget.MaterialComponents.Button.TextButton"
            android:layout_width="match_parent"
            android:layout_height="match_parent"
            android:contentDescription="@string/cf_cta_yes"
            android:insetTop="0dp"
            android:insetBottom="0dp"
            android:text=""
            app:cornerRadius="16dp"
            app:rippleColor="#1AE5484D" />
    </FrameLayout>
</androidx.appcompat.widget.LinearLayoutCompat>
`,
};

// Cashfree ships a tablet copy of the dialog too; give tablets ours as well.
FILES['layout-sw600dp-v13/cf_dialog_exit.xml'] = FILES['layout/cf_dialog_exit.xml'];

/** Writes the files into an Android project's app/src/main/res. */
function writeCashfreeResources(androidRoot) {
  for (const [rel, content] of Object.entries(FILES)) {
    const file = path.join(androidRoot, 'app/src/main/res', rel);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
  }
}

module.exports = function withCashfreeCheckoutUi(config) {
  return withDangerousMod(config, [
    'android',
    async (cfg) => {
      writeCashfreeResources(cfg.modRequest.platformProjectRoot);
      return cfg;
    },
  ]);
};
module.exports.writeCashfreeResources = writeCashfreeResources;
