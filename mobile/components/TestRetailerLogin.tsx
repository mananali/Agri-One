import { useState } from "react";
import { Image, ImageBackground, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { StatusBar } from "expo-status-bar";
import { SymbolView } from "expo-symbols";
import { router } from "expo-router";
import { useAppStore } from "../src/store";

const TEST_RETAILER_PHONE = (process.env.EXPO_PUBLIC_TEST_RETAILER_PHONE ?? "").replace(/\D/g, "").slice(0, 10);

export function TestRetailerLogin() {
  const { signInWithTestPhone } = useAppStore();
  const { width: screenWidth } = useWindowDimensions();
  const cardWidth = Math.min(Math.max(screenWidth - 36, 0), 600);
  const brandWidth = Math.min(Math.max(screenWidth - 56, 0), 660);
  const [phoneNumber, setPhoneNumber] = useState(TEST_RETAILER_PHONE);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function continueToApp() {
    setError("");
    if (!acceptedTerms) { setError("Please accept the Terms & Privacy Policy to continue."); return; }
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
              <Image accessibilityLabel="Agri-One logo" source={require("../assets/images/agri-one-logo-transparent.png")} resizeMode="contain" style={styles.brandMark} />
              <Text style={styles.brandAgri}>Agri</Text>
              <Text style={styles.brandDash}>-</Text>
              <Text style={styles.brandOne}>One</Text>
            </View>
          </View>

          <View style={[styles.welcomeIntro, { width: brandWidth }]}>
            <Text style={styles.welcomeTo}>Welcome to</Text>
            <Text style={styles.welcomeApp}>Retailer Wholesale App</Text>
            <Text style={styles.welcomeSubtitle}>India&apos;s trusted platform for farmers &amp; retailers</Text>
          </View>

          <View style={[styles.card, { width: cardWidth }]}>
            <Text style={styles.fieldLabel}>Mobile Number</Text>
            <View style={styles.phoneField}>
              <View style={styles.countryCodeBox}><Text style={styles.countryCode}>🇮🇳  +91</Text></View>
              <View style={styles.phoneInputWrap}>
                <SymbolView name={{ ios: "phone.fill", android: "call", web: "call" }} size={20} tintColor="#89968E" />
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
            </View>
            <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: acceptedTerms }} onPress={() => { setAcceptedTerms((value) => !value); setError(""); }} style={styles.termsRow}>
              <View style={[styles.checkbox, acceptedTerms && styles.checkboxChecked]}>{acceptedTerms && <Text style={styles.checkboxTick}>✓</Text>}</View>
              <Text style={styles.termsText}>I agree to our <Text style={styles.termsLink}>Terms &amp; Privacy Policy</Text></Text>
            </Pressable>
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

          </View>
          <Pressable accessibilityRole="button" onPress={() => router.push("/account-login")} style={styles.accountLoginLink}>
            <Text style={styles.accountLoginText}>Supplier or admin? <Text style={styles.accountLoginStrong}>Sign in with login ID</Text></Text>
          </Pressable>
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
  scroll: { flexGrow: 1, alignItems: "center", paddingHorizontal: 0, paddingTop: 24, paddingBottom: 24 },
  brandBlock: { alignItems: "center", marginTop: 14 },
  brandNameRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 2 },
  brandMark: { width: 48, height: 44, marginRight: 5 },
  brandAgri: { color: "#08742F", fontSize: 48, lineHeight: 56, fontWeight: "900", fontStyle: "italic", letterSpacing: -3 },
  brandDash: { color: "#08742F", fontSize: 44, lineHeight: 56, fontWeight: "900", fontStyle: "italic", letterSpacing: -2 },
  brandOne: { color: "#F07800", fontSize: 48, lineHeight: 56, fontWeight: "900", fontStyle: "italic", letterSpacing: -3 },
  welcomeIntro: { alignItems: "center", marginTop: 42, marginBottom: 38, paddingHorizontal: 8 },
  welcomeTo: { color: "#087D46", fontSize: 26, lineHeight: 32, fontWeight: "800", textAlign: "center" },
  welcomeApp: { color: "#087D46", fontSize: 29, lineHeight: 35, fontWeight: "900", letterSpacing: -.6, textAlign: "center" },
  welcomeSubtitle: { maxWidth: 320, marginTop: 11, color: "#435F50", fontSize: 15, lineHeight: 22, textAlign: "center" },
  card: { paddingHorizontal: 25, paddingTop: 30, paddingBottom: 32, alignItems: "stretch", borderRadius: 31, backgroundColor: "#FFFFFF", shadowColor: "#154C2B", shadowOffset: { width: 0, height: 12 }, shadowOpacity: .2, shadowRadius: 24, elevation: 9 },
  fieldLabel: { marginBottom: 13, color: "#202923", fontSize: 21, fontWeight: "800" },
  phoneField: { width: "100%", minHeight: 60, flexDirection: "row", alignItems: "center", borderWidth: 1.5, borderColor: "#D7E0DA", borderRadius: 17, backgroundColor: "#FCFDFC" },
  countryCodeBox: { height: 56, minWidth: 97, flexDirection: "row", alignItems: "center", justifyContent: "center", borderRightWidth: 1, borderRightColor: "#E1E8E3" },
  countryCode: { color: "#27372E", fontSize: 17, fontWeight: "700" },
  phoneInputWrap: { minWidth: 0, flex: 1, flexDirection: "row", alignItems: "center", gap: 9, paddingHorizontal: 12 },
  phoneInput: { minWidth: 0, flex: 1, paddingVertical: 12, color: "#202822", fontSize: 17, lineHeight: 23 },
  termsRow: { minHeight: 46, flexDirection: "row", alignItems: "center", gap: 12, marginTop: 19 },
  checkbox: { width: 23, height: 23, alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: "#57615B", borderRadius: 5, backgroundColor: "#FFFFFF" },
  checkboxChecked: { borderColor: "#07843C", backgroundColor: "#07843C" },
  checkboxTick: { color: "#FFFFFF", fontSize: 16, lineHeight: 19, fontWeight: "900" },
  termsText: { flex: 1, color: "#78827C", fontSize: 13, lineHeight: 19 },
  termsLink: { color: "#07843C", fontWeight: "800", textDecorationLine: "underline" },
  error: { width: "100%", marginTop: 9, color: "#B42318", fontSize: 13 },
  continueButton: { width: "100%", minHeight: 60, marginTop: 18, overflow: "hidden", borderRadius: 18, shadowColor: "#007F36", shadowOffset: { width: 0, height: 6 }, shadowOpacity: .25, shadowRadius: 9, elevation: 4 },
  buttonGradient: { flex: 1, minHeight: 60, alignItems: "center", justifyContent: "center", borderRadius: 18 },
  continueDisabled: { opacity: .86 },
  continueText: { color: "#FFFFFF", fontSize: 21, fontWeight: "900", letterSpacing: .1 },
  accountLoginLink: { marginTop: 18, paddingVertical: 10, paddingHorizontal: 12 },
  accountLoginText: { color: "#FFFFFF", fontSize: 13, fontWeight: "600", textAlign: "center" },
  accountLoginStrong: { color: "#FFFFFF", fontWeight: "900", textDecorationLine: "underline" },
  pressed: { opacity: .85, transform: [{ scale: .995 }] },
});
