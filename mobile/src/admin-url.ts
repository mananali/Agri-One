import Constants from "expo-constants";
import { Platform } from "react-native";

const configuredAdminUrl = process.env.EXPO_PUBLIC_ADMIN_URL?.trim() || "http://localhost:3000/admin";

export function getAdminUrl() {
  const url = new URL(configuredAdminUrl);
  if (!__DEV__) return url.toString();

  let activeHost: string | undefined;
  if (Platform.OS === "web" && typeof window !== "undefined") activeHost = window.location.hostname;
  else if (Constants.expoConfig?.hostUri) {
    try { activeHost = new URL(`http://${Constants.expoConfig.hostUri}`).hostname; } catch { activeHost = undefined; }
  }

  if (activeHost && !activeHost.endsWith(".exp.direct") && !activeHost.endsWith(".expo.dev")) {
    url.hostname = Platform.OS === "android" && ["localhost", "127.0.0.1"].includes(activeHost) ? "10.0.2.2" : activeHost;
    url.port = "3000";
    url.protocol = "http:";
  }
  return url.toString();
}
