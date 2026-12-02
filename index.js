/**
 * App entry. Wraps expo-router's entry so a few things are registered before
 * any screen exists.
 *
 * A push that arrives while the app is closed starts a headless JS run with no
 * screen at all. expo-router only loads src/app/_layout.tsx when it renders, so
 * anything registered there is missing in that run. The FCM background handler
 * used to live there, and a closed app therefore never handled the offer push:
 * no voice, no Mute button, only FCM's own notification (2026-11-30).
 */
import messaging from '@react-native-firebase/messaging';
import { Platform } from 'react-native';

import { NotificationManager } from './src/core/services/notification-manager';
// Defines the background location task. The OS can hand that task back in a
// process that never mounts a screen, so it must be defined here too.
import './src/core/services/location-tracker';

// Native only: on web there is no Firebase app, and this would throw.
if (Platform.OS !== 'web') {
  messaging().setBackgroundMessageHandler((message) =>
    NotificationManager.handleBackgroundMessage(message),
  );
}

import 'expo-router/entry';
