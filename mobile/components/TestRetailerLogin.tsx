import { useState } from "react";
import { ImageBackground, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { StatusBar } from "expo-status-bar";
import { SymbolView } from "expo-symbols";
import { router } from "expo-router";
import { useAppStore } from "../src/store";
import { colors } from "../src/theme";

const TEST_RETAILER_PHONE = (process.env.EXPO_PUBLIC_TEST_RETAILER_PHONE ?? "").replace(/\D/g, "").slice(0, 10);

export function TestRetailerLogin() {
  const { signInWithTestPhone } = useAppStore();
  const { width: screenWidth } = useWindowDimensions();
  const cardWidth = Math.min(Math.max(screenWidth - 36, 0), 600);
  const brandWidth = Math.min(Math.max(screenWidth - 56, 0), 660);
  const [phoneNumber, setPhoneNumber] = useState(TEST_RETAILER_PHONE);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function continueToApp() {
    setError("");
    if (!/^\d{10}$/.test(phoneNumber)) { setError("Enter a valid 10-digit mobile number."); return; }
    setBusy(true);
    try {
      await signInWithTestPhone(phoneNumber);
      router.replace("/(tabs)");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Test login could not be completed.");
    } finally { setBusy(false); }
  }

  return <ImageBackground source={require("../assets/images/products/pesticide-field.webp")} resizeMode="cover" imageStyle={styles.backgroundImage} style={styles.background}>
    <View pointerEvents="none" style={styles.photoTint} />
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      <StatusBar style="dark" />
      <KeyboardAvoidingView style={[styles.flex, { width: screenWidth }]} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.scroll}>
          <View style={[styles.brandBlock, { width: brandWidth }]}>
            <View style={styles.brandNameRow}>
              <Text style={styles.brandAgri}>Agri</Text>
              <Text style={styles.brandDash}>-</Text>
              <Text style={styles.brandOne}>One</Text>
            </View>
            <View style={styles.brandRuleRow}>
              <View style={styles.brandRule} />
              <Text style={styles.brandTagline}>Retailer Wholesale App</Text>
              <View style={styles.brandRule} />
            </View>
          </View>

          <View style={[styles.card, { width: cardWidth }]}>
            <View style={styles.rolePill}>
              <SymbolView name={{ ios: "storefront.fill", android: "storefront", web: "storefront" }} size={27} tintColor="#FFFFFF" />
              <Text style={styles.rolePillText}>RETAILER LOGIN</Text>
            </View>

            <Text style={styles.welcomeTitle}>
              <Text style={styles.welcomeGreen}>Welcome </Text>
              <Text style={styles.welcomeOrange}>Back!</Text>
            </Text>
            <Text style={styles.subtitle}>Login to manage your shop and orders.</Text>
            <View style={styles.divider} />

            <View style={styles.fieldLabelRow}>
              <SymbolView name={{ ios: "iphone", android: "smartphone", web: "smartphone" }} size={27} tintColor={colors.green} />
              <Text style={styles.fieldLabel}>Mobile Number</Text>
            </View>
            <View style={styles.phoneField}>
              <View style={styles.countryCodeBox}><Text style={styles.countryCode}>+91</Text></View>
              <TextInput
                accessibilityLabel="10-digit mobile number"
                value={phoneNumber}
                onChangeText={(value) => { setPhoneNumber(value.replace(/\D/g, "").slice(0, 10)); setError(""); }}
                placeholder="Enter Mobile Number"
                placeholderTextColor="#929A96"
                keyboardType="number-pad"
                textContentType="telephoneNumber"
                autoComplete="tel-national"
                maxLength={10}
                returnKeyType="go"
                onSubmitEditing={() => { if (phoneNumber.length === 10 && !busy) void continueToApp(); }}
                style={styles.phoneInput}
              />
            </View>
            {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}

            <Pressable
              accessibilityRole="button"
              onPress={() => void continueToApp()}
              disabled={busy}
              style={({ pressed }) => [styles.continueButton, busy && styles.continueDisabled, pressed && styles.pressed]}
            >
              <LinearGradient colors={["#0CA33F", "#00823B"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.buttonGradient}>
                <Text style={styles.continueText}>{busy ? "Signing in…" : "Continue  →"}</Text>
              </LinearGradient>
            </Pressable>

            <View style={styles.securityRow}>
              <View style={styles.securityRule} />
              <SymbolView name={{ ios: "checkmark.shield.fill", android: "verified_user", web: "verified_user" }} size={31} tintColor={colors.green} />
              <Text style={styles.securityText}>Secure Access for Registered Retailers</Text>
              <View style={styles.securityRule} />
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  </ImageBackground>;
}

const styles = StyleSheet.create({
  background: { flex: 1, minHeight: "100%", backgroundColor: "#BFE8F5" },
  backgroundImage: { width: "100%", height: "100%" },
  safe: { flex: 1, minHeight: "100%" },
  flex: { flex: 1 },
  photoTint: { ...StyleSheet.absoluteFillObject, backgroundColor: "#FFFFFF14" },
  scroll: { flexGrow: 1, alignItems: "center", paddingHorizontal: 0, paddingTop: 60, paddingBottom: 28 },
  brandBlock: { alignItems: "center", marginTop: 32, marginBottom: 54 },
  brandNameRow: { flexDirection: "row", alignItems: "baseline", justifyContent: "center" },
  brandAgri: { color: "#08742F", fontSize: 56, lineHeight: 62, fontWeight: "900", fontStyle: "italic", letterSpacing: -3 },
  brandDash: { color: "#08742F", fontSize: 52, lineHeight: 62, fontWeight: "900", fontStyle: "italic", letterSpacing: -2 },
  brandOne: { color: "#F07800", fontSize: 56, lineHeight: 62, fontWeight: "900", fontStyle: "italic", letterSpacing: -3 },
  brandRuleRow: { width: "95%", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 12, marginTop: 2 },
  brandRule: { flex: 1, height: 2, backgroundColor: "#168244" },
  brandTagline: { color: "#146235", fontSize: 18, fontWeight: "800", letterSpacing: .2 },
  card: { paddingHorizontal: 24, paddingTop: 16, paddingBottom: 18, alignItems: "center", borderRadius: 32, backgroundColor: "#FFFFFF", shadowColor: "#154C2B", shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.2, shadowRadius: 20, elevation: 8 },
  rolePill: { minHeight: 42, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, paddingHorizontal: 23, borderRadius: 30, backgroundColor: "#07893D", shadowColor: "#087A37", shadowOffset: { width: 0, height: 5 }, shadowOpacity: 0.25, shadowRadius: 8, elevation: 4 },
  rolePillText: { color: "#FFFFFF", fontSize: 17, fontWeight: "900", letterSpacing: .4 },
  welcomeTitle: { marginTop: 20, color: colors.greenDark, fontSize: 39, lineHeight: 48, fontWeight: "900", textAlign: "center", letterSpacing: -.9 },
  welcomeGreen: { color: "#087C38" },
  welcomeOrange: { color: "#EF7900" },
  subtitle: { marginTop: 5, color: "#53615A", fontSize: 17, lineHeight: 24, textAlign: "center" },
  divider: { width: "100%", height: 1, marginTop: 20, marginBottom: 16, backgroundColor: "#B9DDBF" },
  fieldLabelRow: { width: "100%", flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 8 },
  fieldLabel: { color: "#146235", fontSize: 18, fontWeight: "800" },
  phoneField: { width: "100%", minHeight: 54, flexDirection: "row", alignItems: "center", borderWidth: 1.5, borderColor: "#72C486", borderRadius: 20, backgroundColor: "#FFFFFF" },
  countryCodeBox: { height: 52, minWidth: 76, alignItems: "center", justifyContent: "center", borderRightWidth: 1, borderRightColor: "#B5DCC0" },
  countryCode: { color: "#087443", fontSize: 19, fontWeight: "800" },
  phoneInput: { flex: 1, minWidth: 0, paddingHorizontal: 13, paddingVertical: 10, color: "#202822", fontSize: 19, lineHeight: 25 },
  error: { width: "100%", marginTop: 9, color: "#B42318", fontSize: 13 },
  continueButton: { width: "100%", minHeight: 58, marginTop: 16, overflow: "hidden", borderRadius: 32, shadowColor: "#007F36", shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.25, shadowRadius: 9, elevation: 4 },
  buttonGradient: { flex: 1, minHeight: 58, alignItems: "center", justifyContent: "center", borderRadius: 32 },
  continueDisabled: { opacity: .86 },
  continueText: { color: "#FFFFFF", fontSize: 22, fontWeight: "900", letterSpacing: .1 },
  securityRow: { width: "100%", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 9, marginTop: 18 },
  securityRule: { flex: 1, height: 1, backgroundColor: "#9BCFA4" },
  securityText: { color: "#44544A", fontSize: 12, fontWeight: "600", textAlign: "center" },
  pressed: { opacity: .85, transform: [{ scale: .995 }] },
});
