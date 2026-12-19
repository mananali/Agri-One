import { useMemo, useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { WebView } from "react-native-webview";
import { getAdminUrl } from "../src/admin-url";
import { colors } from "../src/theme";

export function AdminMobilePortal({ token, onSignOut }: { token: string; onSignOut: () => void }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const signOutHandled = useRef(false);
  const adminUrl = useMemo(() => getAdminUrl(), []);
  const origin = useMemo(() => new URL(adminUrl).origin, [adminUrl]);
  const authScript = useMemo(() => `if (window.location.origin === ${JSON.stringify(origin)} && window.sessionStorage.getItem("agri-one-app-auth-bootstrap") !== ${JSON.stringify(token)}) { window.sessionStorage.setItem("agri-one-access-token", ${JSON.stringify(token)}); window.sessionStorage.setItem("agri-one-app-auth-bootstrap", ${JSON.stringify(token)}); } true;`, [origin, token]);
  const finishSignOut = () => {
    if (signOutHandled.current) return;
    signOutHandled.current = true;
    onSignOut();
  };
  const isMobileLogoutFallback = (url: string) => {
    try {
      const destination = new URL(url);
      return destination.origin === origin && destination.pathname === "/login" && destination.searchParams.has("agriOneMobileLogout");
    } catch { return false; }
  };

  return <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
    {error ? <View style={styles.message}><Text style={styles.title}>Admin dashboard unavailable</Text><Text style={styles.detail}>Check your connection and reopen the workspace.</Text><Text style={styles.url}>{adminUrl}</Text></View> : <>
      <WebView
        source={{ uri: adminUrl }}
        originWhitelist={["http://*", "https://*"]}
        javaScriptEnabled
        domStorageEnabled
        sharedCookiesEnabled
        injectedJavaScriptBeforeContentLoaded={authScript}
        onMessage={(event) => {
          try {
            if (JSON.parse(event.nativeEvent.data)?.type === "agri-one-admin-logout") finishSignOut();
          } catch { /* Ignore messages not sent by the admin logout bridge. */ }
        }}
        onShouldStartLoadWithRequest={(request) => {
          if (isMobileLogoutFallback(request.url)) { finishSignOut(); return false; }
          return true;
        }}
        onNavigationStateChange={(navigation) => { if (isMobileLogoutFallback(navigation.url)) finishSignOut(); }}
        onLoadStart={() => { setLoading(true); setError(false); }}
        onLoadEnd={() => setLoading(false)}
        onError={() => { setLoading(false); setError(true); }}
        onHttpError={(event) => { if (event.nativeEvent.statusCode >= 500) { setLoading(false); setError(true); } }}
        style={styles.webview}
      />
      {loading && <View style={styles.loading}><ActivityIndicator color={colors.green}/><Text style={styles.detail}>Opening your permitted admin workspace…</Text></View>}
    </>}
  </SafeAreaView>;
}

const styles = StyleSheet.create({ safe: { flex: 1, backgroundColor: "#F4F8F5" }, webview: { flex: 1, backgroundColor: "#F4F8F5" }, loading: { ...StyleSheet.absoluteFillObject, alignItems: "center", justifyContent: "center", gap: 13, backgroundColor: "#F4F8F5" }, message: { flex: 1, justifyContent: "center", alignItems: "center", padding: 28, gap: 12 }, title: { color: "#173B28", fontSize: 20, fontWeight: "800", textAlign: "center" }, detail: { color: "#66766C", fontSize: 14, textAlign: "center" }, url: { color: colors.green, fontSize: 12, textAlign: "center" } });
