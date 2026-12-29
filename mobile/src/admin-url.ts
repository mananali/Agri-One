import Constants from "expo-constants";
import { Platform } from "react-native";

const productionAdminUrl = "https://agri-one.in/admin";
const configuredAdminUrl = process.env.EXPO_PUBLIC_ADMIN_URL?.trim();

export function getAdminUrl() {
  let url: URL;
  try { url = new URL(configuredAdminUrl || productionAdminUrl); }
  catch { url = new URL(productionAdminUrl); }
  if (!__DEV__) {
    if (url.hostname === "localhost" || url.hostname === "127.0.0.1" || url.hostname.startsWith("10.") || url.hostname.startsWith("192.168.")) return productionAdminUrl;
    return url.toString();
  }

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
