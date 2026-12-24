import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.dulidanstudios.tv',
  appName: 'Dulidan TV',
  webDir: 'dist',
  backgroundColor: '#1a1f24',
  server: { androidScheme: 'https' },
  // Viele Sender laufen nur über http. Ohne das blockt die WebView sie als Mixed Content.
  android: { allowMixedContent: true },
};

export default config;
