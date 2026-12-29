import type { ConfigContext, ExpoConfig } from "expo/config";
import { withAndroidManifest } from "expo/config-plugins";

const withAndroidCleartextTraffic = (config: ExpoConfig, enabled: boolean): ExpoConfig =>
  withAndroidManifest(config, config => {
    const application = config.modResults.manifest.application?.[0];
    if (application) {
      if (enabled) application.$["android:usesCleartextTraffic"] = "true";
      else delete application.$["android:usesCleartextTraffic"];
    }
    return config;
  });

export default ({ config }: ConfigContext): ExpoConfig => {
  const isDevelopment = process.env.APP_ENV ? process.env.APP_ENV === "development" : process.env.NODE_ENV === "development";
  const plugins = [
    ...(config.plugins ?? []),
    "expo-font",
    "expo-image",
    "expo-sharing",
    "expo-status-bar",
    "expo-web-browser",
    [withAndroidCleartextTraffic, isDevelopment],
    ...(process.env.SENTRY_ORG && process.env.SENTRY_PROJECT && process.env.SENTRY_AUTH_TOKEN
      ? [["@sentry/react-native/expo", {
          organization: process.env.SENTRY_ORG,
          project: process.env.SENTRY_PROJECT,
          url: process.env.SENTRY_URL ?? "https://sentry.io/",
        }] as NonNullable<ExpoConfig["plugins"]>[number]]
      : []),
  ] as ExpoConfig["plugins"];

  return { ...config, name: config.name ?? "Agri-One", slug: config.slug ?? "agri-one", plugins };
};
