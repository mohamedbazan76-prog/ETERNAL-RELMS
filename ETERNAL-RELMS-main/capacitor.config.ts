/**
 * Android APK/AAB Packaging Configuration (Capacitor-compatible).
 * Run `npx cap add android && npm run build && npx cap sync android`
 * to wrap Eternal Realms into a native Android WebView APK/AAB.
 */
const config = {
  appId: 'com.eternalrealms.mmorpg',
  appName: 'Eternal Realms',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    cleartext: false,
  },
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
    backgroundColor: '#0d1117',
  },
};

export default config;
