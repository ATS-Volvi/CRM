/**
 * Capacitor configuration for wrapping the dedicated Inspector bundle (`npm run build:mobile`).
 * Ready for `npx cap add ios && npx cap add android && npx cap sync` once Xcode / Android Studio are installed.
 */
const config = {
  appId: 'com.nexus.fieldinspector',
  appName: 'Nexus Inspect',
  webDir: 'dist-mobile',
  server: {
    androidScheme: 'https',
    iosScheme: 'capacitor',
  },
  plugins: {
    SplashScreen: {
      launchAutoHide: true,
      backgroundColor: '#163832',
    },
  },
};

export default config;
