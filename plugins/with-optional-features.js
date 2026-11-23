/**
 * Marks hardware features the app can live without as optional, so Play does
 * not hide it from devices that lack them ("Required hardware feature
 * declarations are restricting your app's availability", vc12 / 1.0.10).
 *
 *  - android.hardware.screen.portrait: implied required by the portrait lock
 *    (app.json "orientation": "portrait"); the lock still works without it.
 *  - android.hardware.wifi: implied by a Wi-Fi permission a library declares;
 *    the app works on mobile data.
 *
 * tools:replace wins over a library manifest that asks for required="true".
 */
const { withAndroidManifest } = require('expo/config-plugins');

const OPTIONAL = ['android.hardware.screen.portrait', 'android.hardware.wifi'];

module.exports = function withOptionalFeatures(config) {
  return withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults.manifest;
    manifest.$['xmlns:tools'] = manifest.$['xmlns:tools'] || 'http://schemas.android.com/tools';
    const features = (manifest['uses-feature'] = manifest['uses-feature'] || []);
    for (const name of OPTIONAL) {
      const existing = features.find((f) => f.$['android:name'] === name);
      const attrs = {
        'android:name': name,
        'android:required': 'false',
        'tools:replace': 'android:required',
      };
      if (existing) existing.$ = { ...existing.$, ...attrs };
      else features.push({ $: attrs });
    }
    return cfg;
  });
};
