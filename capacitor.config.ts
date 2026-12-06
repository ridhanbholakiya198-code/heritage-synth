import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.heritagesynth.app',
  appName: 'Heritage Synth',
  webDir: 'dist',
  backgroundColor: '#12100E',
  android: {
    allowMixedContent: false,
  },
};

export default config;
