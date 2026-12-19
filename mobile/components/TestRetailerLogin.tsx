import { useEffect, useRef, useState } from "react";
import { Image, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, useWindowDimensions, View, type TextInputInstance } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { StatusBar } from "expo-status-bar";
import { SymbolView } from "expo-symbols";
import { router } from "expo-router";
import { useAppStore } from "../src/store";
import { ApiRequestError, apiRequest } from "../src/api";

const TEST_RETAILER_PHONE = (process.env.EXPO_PUBLIC_TEST_RETAILER_PHONE ?? "").replace(/\D/g, "").slice(0, 10);
const flagSpokeAngles = Array.from({ length: 12 }, (_, index) => index * 30);

function phoneAuthError(cause: unknown, fallback: string) {
  if (cause instanceof ApiRequestError && cause.status === 503) {
    return "Phone sign-in is not set up yet. Ask the Agri-One administrator to enable SMS verification.";
  }
  return cause instanceof Error ? cause.message : fallback;
}

function IndiaFlag() {
  return <View accessibilityLabel="India" style={styles.flag}>
    <View style={styles.flagSaffron}/>
    <View style={styles.flagWhite}>
      <View style={styles.flagChakra}>
        {flagSpokeAngles.map(angle => <View key={angle} style={[styles.flagSpoke, { transform: [{ rotate: `${angle}deg` }] }]}/>)}
      </View>
    </View>
    <View style={styles.flagGreen}/>
  </View>;
}

export function TestRetailerLogin({ verificationPhoneNumber }: { verificationPhoneNumber?: string } = {}) {
  const { signInWithTestPhone } = useAppStore();
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const cardWidth = Math.min(Math.max(screenWidth - 44, 0), 560);
  const [phoneNumber, setPhoneNumber] = useState(verificationPhoneNumber ?? TEST_RETAILER_PHONE);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [verified, setVerified] = useState(false);
  const [showVerification, setShowVerification] = useState(Boolean(verificationPhoneNumber));
  const [otpSent, setOtpSent] = useState(false);
  const [verificationCode, setVerificationCode] = useState("");
  const [secondsRemaining, setSecondsRemaining] = useState(60);
  const verificationInput = useRef<TextInputInstance | null>(null);

  useEffect(() => {
    if (!verificationPhoneNumber) return;
    if (__DEV__) {
      setOtpSent(true);
      setSecondsRemaining(60);
      return;
    }
    let cancelled = false;
    setBusy(true);
    setError("");
    void apiRequest<{ sent: boolean }>("/auth/phone-otp/send", null, { method: "POST", body: JSON.stringify({ phoneNumber: verificationPhoneNumber }) })
      .then(() => {
        if (!cancelled) { setOtpSent(true); setSecondsRemaining(60); }
      })
      .catch(cause => {
        if (!cancelled) setError(phoneAuthError(cause, "Could not send the verification code."));
      })
      .finally(() => { if (!cancelled) setBusy(false); });
    return () => { cancelled = true; };
  }, [verificationPhoneNumber]);

  useEffect(() => {
    if (!showVerification || secondsRemaining <= 0) return;
    const timer = setTimeout(() => setSecondsRemaining(seconds => Math.max(0, seconds - 1)), 1000);
    return () => clearTimeout(timer);
  }, [secondsRemaining, showVerification]);

  async function continueToApp() {
    setError("");
    if (!acceptedTerms) { setError("Please agree to the Terms & Privacy Policy to continue."); return; }
    if (!/^\d{10}$/.test(phoneNumber)) { setError("Enter a valid 10-digit mobile number."); return; }
    if (phoneNumber === TEST_RETAILER_PHONE) {
      setBusy(true);
      try {
        await signInWithTestPhone(phoneNumber);
        router.replace("/(tabs)");
      } catch (cause) {
        setError(phoneAuthError(cause, "Sign-in could not be completed."));
      } finally {
        setBusy(false);
      }
      return;
    }
    router.push({ pathname: "/phone-verification", params: { phoneNumber } });
  }

  async function verifyCode() {
    setError("");
    if (verificationCode.length !== 6) { setError("Enter the 6-digit verification code."); return; }
    if (__DEV__) {
      setBusy(true);
      try {
        await signInWithTestPhone(phoneNumber);
        setVerified(true);
        router.replace("/complete-kyc");
      } catch (cause) {
        setError(phoneAuthError(cause, "Demo sign-in could not be completed."));
      } finally {
        setBusy(false);
      }
      return;
    }
    setBusy(true);
    try {
      await apiRequest<{ verified: boolean }>("/auth/phone-otp/verify", null, { method: "POST", body: JSON.stringify({ phoneNumber, code: verificationCode }) });
      setVerified(true);
    } catch (cause) {
      setError(phoneAuthError(cause, "That verification code could not be checked."));
    } finally {
      setBusy(false);
    }
  }

  async function resendCode() {
    setError("");
    if (__DEV__) {
      setSecondsRemaining(60);
      return;
    }
    setBusy(true);
    try {
      await apiRequest<{ sent: boolean }>("/auth/phone-otp/resend", null, { method: "POST", body: JSON.stringify({ phoneNumber }) });
      setSecondsRemaining(60);
    } catch (cause) {
      setError(phoneAuthError(cause, "Could not resend the verification code."));
    } finally {
      setBusy(false);
    }
  }

  async function retryInitialSend() {
    setError("");
    if (__DEV__) {
      setOtpSent(true);
      setSecondsRemaining(60);
      return;
    }
    setBusy(true);
    try {
      await apiRequest<{ sent: boolean }>("/auth/phone-otp/send", null, { method: "POST", body: JSON.stringify({ phoneNumber }) });
      setOtpSent(true);
      setSecondsRemaining(60);
    } catch (cause) {
      setError(phoneAuthError(cause, "Could not send the verification code."));
    } finally {
      setBusy(false);
    }
  }

  function changeNumber() {
    if (verificationPhoneNumber) { router.back(); return; }
    setShowVerification(false);
    setVerificationCode("");
    setVerified(false);
    setOtpSent(false);
    setError("");
  }

  return <View style={styles.screen}>
    <LinearGradient
      pointerEvents="none"
      colors={["#EAF8ED", "#D8F2DE", "#D2F0D9"]}
      locations={[0, 0.72, 1]}
      style={[styles.heroBackground, { height: Math.max(screenHeight * 0.47, 340) }]}
    />
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      <StatusBar style="dark" />
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <View style={[styles.content, { width: screenWidth, paddingTop: screenHeight < 700 ? 8 : 16, paddingBottom: screenHeight < 700 ? 4 : 10 }]}>
            <View style={[styles.brandMarkWrap, screenHeight < 700 && styles.brandMarkWrapCompact]}>
              <Image accessibilityLabel="Agri-One logo" source={require("../assets/images/agri-one-logo-transparent.png")} resizeMode="contain" style={styles.brandMark} />
            </View>

            <View style={[styles.welcomeIntro, screenHeight < 700 && styles.welcomeIntroCompact]}>
              <Text style={styles.welcomeTitle} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>Welcome to <Text style={styles.brandName}>Agri-One</Text></Text>
              <View style={styles.welcomeSubtitleRow}>
                <LinearGradient colors={["#F28A00", "#EA3434"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.subtitleDash}/>
                <Text style={styles.welcomeSubtitle} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}><Text style={styles.subtitleOrange}>Retailer </Text><Text style={styles.subtitleRed}>Wholesale App</Text></Text>
                <LinearGradient colors={["#EA3434", "#F28A00"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.subtitleDash}/>
              </View>
            </View>

            <View style={[styles.card, showVerification && styles.verificationCard, { width: cardWidth }, screenHeight < 700 && styles.cardCompact]}>
              {showVerification ? <>
                <Text style={styles.verificationTitle}>Verify Your Number</Text>
                {!__DEV__ && <>
                  <Text style={styles.verificationHint}>{otpSent ? "Enter the 6-digit code sent to" : "OTP has not been sent"}</Text>
                  <Text style={styles.verificationPhone}>+91 {phoneNumber}</Text>
                </>}
                {otpSent && <>
                <Pressable accessibilityLabel="Enter 6-digit verification code" onPress={() => verificationInput.current?.focus()} style={styles.codeBoxes}>
                  {Array.from({ length: 6 }, (_, index) => <View key={index} style={[styles.codeBox, index === verificationCode.length && styles.codeBoxCurrent]}><Text style={styles.codeDigit}>{verificationCode[index] ?? ""}</Text></View>)}
                </Pressable>
                <TextInput
                  ref={verificationInput}
                  accessibilityLabel="6-digit verification code"
                  value={verificationCode}
                  onChangeText={value => { setVerificationCode(value.replace(/\D/g, "").slice(0, 6)); setError(""); }}
                  keyboardType="number-pad"
                  textContentType="oneTimeCode"
                  autoComplete="sms-otp"
                  maxLength={6}
                  style={styles.hiddenCodeInput}
                />
                <View style={styles.otpActions}>
                  <Pressable disabled={secondsRemaining > 0 || busy} onPress={() => void resendCode()}>
                    <Text style={[styles.resendText, secondsRemaining > 0 && styles.resendDisabled]}>{secondsRemaining > 0 ? `Resend in 00:${String(secondsRemaining).padStart(2, "0")} ⟳` : "Resend code ⟳"}</Text>
                  </Pressable>
                  <Pressable onPress={changeNumber}><Text style={styles.changeNumberText}>Change Number</Text></Pressable>
                </View>
                {verified && <Text accessibilityRole="alert" style={styles.verifiedMessage}>Phone number verified successfully.</Text>}
                </>}
                {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
                {!otpSent && <Pressable onPress={changeNumber} style={{ alignSelf: "flex-end", marginTop: 12 }}><Text style={styles.changeNumberText}>Change Number</Text></Pressable>}
                {!otpSent && <Pressable accessibilityRole="button" onPress={() => verificationPhoneNumber ? void retryInitialSend() : void continueToApp()} disabled={busy} style={({ pressed }) => [styles.continueButton, busy && styles.continueDisabled, pressed && styles.pressed]}>
                  <LinearGradient colors={["#079342", "#007D37"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.buttonGradient}>
                    <Text style={styles.continueText}>{busy ? "Please wait…" : "Try again"}</Text>
                  </LinearGradient>
                </Pressable>}
                {otpSent && <>
                <Pressable accessibilityRole="button" onPress={() => void verifyCode()} disabled={busy || verified} style={({ pressed }) => [styles.continueButton, styles.verifyButton, busy && styles.continueDisabled, pressed && styles.pressed]}>
                  <LinearGradient colors={["#079342", "#007D37"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.buttonGradient}>
                    <Text style={styles.continueText}>{busy ? "Please wait…" : verified ? "Verified" : "Verify"}</Text>
                  </LinearGradient>
                </Pressable>
                </>}
              </> : <>
              <Text style={styles.fieldLabel}>Mobile Number</Text>
              <View style={styles.phoneField}>
                <View style={styles.countryCodeBox}>
                  <View style={styles.countryCodeContent}>
                    <IndiaFlag/>
                    <Text style={styles.countryCode}>+91</Text>
                  </View>
                </View>
                <View style={styles.phoneInputWrap}>
                  <SymbolView name={{ ios: "phone.fill", android: "call", web: "call" }} size={20} tintColor="#89968E" />
                  <TextInput
                    accessibilityLabel="10-digit mobile number"
                    value={phoneNumber}
                    onChangeText={(value) => { setPhoneNumber(value.replace(/\D/g, "").slice(0, 10)); setError(""); }}
                    placeholder="Phone Number"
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

              <View style={styles.termsRow}>
                <Pressable accessibilityRole="checkbox" accessibilityLabel="Agree to Terms of Use" accessibilityState={{ checked: acceptedTerms }} onPress={() => { setAcceptedTerms(value => !value); setError(""); }} style={[styles.checkbox, acceptedTerms && styles.checkboxChecked]}>
                  {acceptedTerms && <Text style={styles.checkboxTick}>✓</Text>}
                </Pressable>
                <View style={styles.termsCopy}>
                  <Text style={styles.termsText}>I agree to our </Text>
                  <Text accessibilityRole="link" onPress={() => router.push("/info/terms")} style={[styles.termsText, styles.termsLink]}>Terms</Text>
                  <Text style={[styles.termsText, styles.termsLink]}> &amp; </Text>
                  <Text accessibilityRole="link" onPress={() => router.push("/info/privacy")} style={[styles.termsText, styles.termsLink]}>Privacy Policy</Text>
                </View>
              </View>

              {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}

              <Pressable
                accessibilityRole="button"
                onPress={() => void continueToApp()}
                disabled={busy}
                style={({ pressed }) => [styles.continueButton, busy && styles.continueDisabled, pressed && styles.pressed]}
              >
                <LinearGradient colors={["#079342", "#007D37"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.buttonGradient}>
                  <Text style={styles.continueText}>{busy ? "Signing in…" : "Continue  →"}</Text>
                </LinearGradient>
              </Pressable>
              </>}
            </View>

            {!showVerification && <Pressable accessibilityRole="button" onPress={() => router.push("/account-login")} style={[styles.accountLoginLink, screenHeight < 700 && styles.accountLoginLinkCompact]}>
              <Text style={styles.accountLoginText}>Supplier or admin? <Text style={styles.accountLoginStrong}>Sign in with login ID</Text></Text>
            </Pressable>}
          </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  </View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, overflow: "hidden", backgroundColor: "#FFFFFF" },
  heroBackground: { position: "absolute", top: 0, left: -32, right: -32, borderBottomLeftRadius: 150, borderBottomRightRadius: 150 },
  safe: { flex: 1 },
  flex: { flex: 1 },
  content: { flex: 1, alignItems: "center", justifyContent: "space-evenly", paddingHorizontal: 22 },
  brandMarkWrap: { width: 110, height: 110, alignItems: "center", justifyContent: "center" },
  brandMarkWrapCompact: { width: 82, height: 82 },
  brandMark: { width: 104, height: 104 },
  welcomeIntro: { alignItems: "center", marginTop: 19, marginBottom: 22, paddingHorizontal: 8 },
  welcomeIntroCompact: { marginTop: 8, marginBottom: 8 },
  welcomeTitle: { color: "#087D46", fontSize: 29, lineHeight: 37, fontWeight: "800", textAlign: "center", letterSpacing: -0.4 },
  brandName: { color: "#087D46", fontSize: 31, fontWeight: "900", letterSpacing: -0.6 },
  welcomeSubtitleRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, marginTop: 12 },
  subtitleDash: { width: 23, height: 2, borderRadius: 2 },
  welcomeSubtitle: { flexShrink: 1, color: "#53685B", fontSize: 18, lineHeight: 25, fontWeight: "800", textAlign: "center" },
  subtitleOrange: { color: "#F28A00" },
  subtitleRed: { color: "#EA3434" },
  card: { paddingHorizontal: 25, paddingTop: 26, paddingBottom: 27, borderRadius: 30, backgroundColor: "#FFFFFF", shadowColor: "#17482C", shadowOffset: { width: 0, height: 9 }, shadowOpacity: 0.13, shadowRadius: 20, elevation: 7 },
  cardCompact: { paddingTop: 20, paddingBottom: 20 },
  verificationCard: { paddingHorizontal: 24, paddingTop: 28, paddingBottom: 28 },
  verificationTitle: { color: "#078252", fontSize: 24, lineHeight: 31, fontWeight: "800", textAlign: "center" },
  verificationHint: { marginTop: 20, color: "#858585", fontSize: 16, lineHeight: 23, textAlign: "center" },
  verificationPhone: { color: "#858585", fontSize: 16, lineHeight: 24, textAlign: "center" },
  codeBoxes: { marginTop: 45, flexDirection: "row", justifyContent: "space-between", gap: 7 },
  codeBox: { flex: 1, height: 74, alignItems: "center", justifyContent: "center", borderWidth: 1.5, borderColor: "#E3E3E3", borderRadius: 17, backgroundColor: "#F7F7F7" },
  codeBoxCurrent: { borderColor: "#D5E5DB" },
  codeDigit: { color: "#18251E", fontSize: 24, fontWeight: "700" },
  hiddenCodeInput: { position: "absolute", width: 1, height: 1, opacity: 0, left: 0, top: 0 },
  otpActions: { marginTop: 48, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  resendText: { color: "#707C74", fontSize: 14, fontWeight: "600" },
  resendDisabled: { color: "#A3A8A5" },
  changeNumberText: { color: "#267647", fontSize: 15, fontWeight: "800" },
  verifiedMessage: { width: "100%", marginTop: 12, color: "#078252", fontSize: 14, fontWeight: "700", textAlign: "center" },
  verifyButton: { marginTop: 72, minHeight: 76, borderRadius: 21 },
  fieldLabel: { marginBottom: 17, color: "#202923", fontSize: 21, fontWeight: "800" },
  phoneField: { width: "100%", minHeight: 58, flexDirection: "row", alignItems: "center", borderWidth: 1.4, borderColor: "#E0E5E1", borderRadius: 17, backgroundColor: "#FBFCFB" },
  countryCodeBox: { height: 46, minWidth: 106, flexDirection: "row", alignItems: "center", justifyContent: "center", borderRightWidth: 1, borderRightColor: "#E6EAE7" },
  countryCodeContent: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  countryCode: { color: "#27372E", fontSize: 16, fontWeight: "700" },
  flag: { width: 20, height: 13, overflow: "hidden", borderWidth: StyleSheet.hairlineWidth, borderColor: "#D4DAD6", borderRadius: 2 },
  flagSaffron: { flex: 1, backgroundColor: "#FF9933" },
  flagWhite: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: "#FFFFFF" },
  flagGreen: { flex: 1, backgroundColor: "#138808" },
  flagChakra: { width: 4, height: 4, alignItems: "center", justifyContent: "center", borderWidth: StyleSheet.hairlineWidth, borderColor: "#000080", borderRadius: 3 },
  flagSpoke: { position: "absolute", width: 3, height: StyleSheet.hairlineWidth, backgroundColor: "#000080" },
  phoneInputWrap: { minWidth: 0, flex: 1, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12 },
  phoneInput: { minWidth: 0, flex: 1, paddingVertical: 9, color: "#202822", fontSize: 16, lineHeight: 22, outlineWidth: 0, outlineColor: "transparent" },
  termsRow: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: 13, marginTop: 22 },
  termsCopy: { flex: 1, flexDirection: "row", flexWrap: "wrap", alignItems: "center" },
  checkbox: { width: 24, height: 24, alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: "#535D57", borderRadius: 5, backgroundColor: "#FFFFFF" },
  checkboxChecked: { borderColor: "#07843C", backgroundColor: "#07843C" },
  checkboxTick: { color: "#FFFFFF", fontSize: 16, lineHeight: 19, fontWeight: "900" },
  termsText: { color: "#78827C", fontSize: 13, lineHeight: 19 },
  termsLink: { color: "#087D46", fontWeight: "800", textDecorationLine: "underline" },
  error: { width: "100%", marginTop: 9, color: "#B42318", fontSize: 13, lineHeight: 19 },
  continueButton: { width: "100%", minHeight: 62, marginTop: 21, overflow: "hidden", borderRadius: 18, shadowColor: "#007F36", shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.2, shadowRadius: 9, elevation: 4 },
  buttonGradient: { flex: 1, minHeight: 62, alignItems: "center", justifyContent: "center", borderRadius: 18 },
  continueDisabled: { opacity: 0.86 },
  continueText: { color: "#FFFFFF", fontSize: 21, fontWeight: "900", letterSpacing: 0.1 },
  accountLoginLink: { marginTop: 20, paddingVertical: 10, paddingHorizontal: 12 },
  accountLoginLinkCompact: { marginTop: 4, paddingVertical: 5 },
  accountLoginText: { color: "#53685B", fontSize: 13, fontWeight: "600", textAlign: "center" },
  accountLoginStrong: { color: "#087D46", fontWeight: "900", textDecorationLine: "underline" },
  pressed: { opacity: 0.85, transform: [{ scale: 0.995 }] },
});
