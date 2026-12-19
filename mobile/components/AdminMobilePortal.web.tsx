import { useEffect } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { getAdminUrl } from "../src/admin-url";

export function AdminMobilePortal({ token }: { token: string; onSignOut: () => void }) {
  const adminUrl = getAdminUrl();
  useEffect(() => {
    const destination = new URL(adminUrl);
    const returnUrl = new URL("/login?logout=1", window.location.origin);
    destination.searchParams.set("agriOneAppReturnUrl", returnUrl.toString());
    if (token) destination.hash = new URLSearchParams({ agriOneAppToken: token }).toString();
    window.location.replace(destination.toString());
  }, [adminUrl, token]);
  return <View style={styles.screen}><ActivityIndicator color="#087443"/><Text style={styles.copy}>Opening your permitted Agri-One workspace…</Text></View>;
}

const styles = StyleSheet.create({ screen: { flex: 1, alignItems: "center", justifyContent: "center", padding: 28, backgroundColor: "#F4F8F5" }, copy: { marginTop: 12, color: "#66766C", fontSize: 14, textAlign: "center", lineHeight: 21 } });
