import { AgriText as Text } from "./AgriText";
import { useState } from "react";
import { Image, ImageBackground, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, Field } from "./Controls";
import { useAppStore } from "../src/store";
import { colors } from "../src/theme";

export function AuthPanel({ mode, audience = "retailer" }: { mode: "login" | "register"; audience?: "retailer" | "workforce" }) {
  const { signIn, register } = useAppStore();
  const { next } = useLocalSearchParams<{ next?: string }>();
  const [name, setName] = useState("");
  const [organizationName, setOrganizationName] = useState("");
  const [accountType, setAccountType] = useState<"RETAILER" | "SUPPLIER">("RETAILER");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const isRegister = mode === "register";
  const isWorkforceLogin = !isRegister && audience === "workforce";

  async function submit() {
    setError("");
    if (!email.trim()) { setError(isRegister ? "Enter your business email address." : "Enter your email or login ID."); return; }
    if (isRegister && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { setError("Enter a valid business email address."); return; }
    if (!password.trim()) { setError("Enter your password."); return; }
    if (isRegister && name.trim().length < 2) { setError("Enter your name."); return; }
    if (isRegister && organizationName.trim().length < 2) { setError("Enter your business name."); return; }
    if (isRegister && password.length < 12) { setError("Use a password with at least 12 characters."); return; }
    const normalizedPhone = phone.trim().replace(/[\s()-]/g, "");
    if (isRegister && normalizedPhone && !/^\+?[1-9]\d{7,14}$/.test(normalizedPhone)) { setError("Enter a valid phone number, including country code if needed."); return; }
    setBusy(true);
    try {
      if (isRegister) await register({ name: name.trim(), organizationName: organizationName.trim(), email: email.trim(), phone: normalizedPhone || undefined, password, accountType });
      else await signIn(email.trim(), password, isWorkforceLogin ? ["SUPPLIER", "ADMIN", "WAREHOUSE", "DELIVERY", "FINANCE", "SUPPORT"] : undefined);
      router.replace(isWorkforceLogin ? "/workspace" : !isRegister && next === "checkout" ? "/checkout" : "/(tabs)");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not access your account."); }
    finally { setBusy(false); }
  }

  return <ImageBackground source={require("../assets/images/products/pesticide-field.webp")} resizeMode="cover" imageStyle={styles.backgroundImage} style={styles.background}><View pointerEvents="none" style={[styles.photoTint, isWorkforceLogin && styles.workforcePhotoTint]}/><SafeAreaView style={styles.safe} edges={["top", "bottom"]}><KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.scroll, isWorkforceLogin && styles.workforceScroll]}>
    <Pressable onPress={() => router.back()} style={[styles.back, isWorkforceLogin && styles.workforceBack]}><Text style={styles.backText}>{isWorkforceLogin ? "←  Back" : "‹  Back"}</Text></Pressable>
    <View style={[styles.brand, isWorkforceLogin && styles.workforceBrand]}><View style={styles.brandRow}><Image accessibilityLabel="Agri-One logo" source={require("../assets/images/agri-one-logo-transparent.png")} resizeMode="contain" style={[styles.brandMark, isWorkforceLogin && styles.workforceBrandMark]}/><Text style={[styles.brandName, isWorkforceLogin && styles.workforceBrandName]}><Text style={styles.brandAgri}>Agri-</Text><Text style={styles.brandOne}>One</Text></Text></View><View style={isWorkforceLogin ? styles.portalBadge : undefined}><Text style={[styles.brandSubtitle, isWorkforceLogin && styles.workforceBrandSubtitle]}>{isWorkforceLogin ? "SUPPLIER & ADMIN PORTAL" : "Welcome to Retailer Wholesale App"}</Text></View></View>
    {isWorkforceLogin && <View style={styles.workforceWelcome}><Text style={styles.workforceWelcomeTitle}>Welcome back</Text><Text style={styles.workforceWelcomeText}>Sign in to your Agri-One workspace</Text></View>}
    {!isWorkforceLogin && <View style={styles.intro}><Text style={styles.eyebrow}>{isRegister ? "BUSINESS ACCOUNT" : "SECURE BUSINESS ACCESS"}</Text><Text style={styles.title}>{isRegister ? "Join Agri-One" : "Welcome back"}</Text><Text style={styles.subtitle}>{isRegister ? "Create a retailer or supplier account to get started." : "Sign in to access your Agri-One workspace."}</Text></View>}
    <View style={[styles.form, isWorkforceLogin && styles.workforceForm]}>
      {isRegister && <><Text style={styles.label}>I am joining as</Text><View style={styles.roles}>{(["RETAILER", "SUPPLIER"] as const).map(role => <Pressable key={role} onPress={() => setAccountType(role)} style={[styles.role, accountType === role && styles.roleSelected]}><Text style={[styles.roleText, accountType === role && styles.roleTextSelected]}>{role === "RETAILER" ? "Retailer" : "Supplier"}</Text></Pressable>)}</View><Field label="Your name" placeholder="Name" autoCapitalize="words" value={name} onChangeText={setName}/><Field label={accountType === "RETAILER" ? "Store / business name" : "Supplier company name"} placeholder="Your business" autoCapitalize="words" value={organizationName} onChangeText={setOrganizationName}/><Field label="Phone number" placeholder="+91 98765 43210" keyboardType="phone-pad" value={phone} onChangeText={setPhone}/></>}
      <Field label={isRegister ? "Business email" : isWorkforceLogin ? "Admin or supplier login ID" : "Business email or login ID"} placeholder={isRegister ? "you@business.com" : isWorkforceLogin ? "Enter your admin or supplier ID" : "Admin or you@business.com"} autoCapitalize="none" keyboardType={isRegister ? "email-address" : "default"} autoComplete={isRegister ? "email" : "username"} value={email} onChangeText={setEmail}/>
      <View style={styles.passwordRow}><View style={{ flex: 1 }}><Field label="Password" placeholder={isRegister ? "At least 12 characters" : "Enter your password"} secureTextEntry={!visible} autoComplete={isRegister ? "new-password" : "current-password"} value={password} onChangeText={setPassword}/></View><Pressable onPress={() => setVisible(value => !value)} style={styles.show}><Text style={styles.showText}>{visible ? "Hide" : "Show"}</Text></Pressable></View>
      {isRegister && <Text style={styles.reviewNote}>{accountType === "RETAILER" ? "Your retailer business needs verification before checkout is enabled." : "Your supplier business needs verification before listings can go live."}</Text>}
      {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
      <Button title={isRegister ? `Create ${accountType.toLowerCase()} account` : isWorkforceLogin ? "Sign in to workspace" : "Sign in"} onPress={submit} loading={busy}/>
    </View>
    {!isWorkforceLogin && <View style={styles.footer}><Text style={styles.footerText}>{isRegister ? "Already have an account?" : "New to Agri-One?"}</Text><Pressable onPress={() => router.replace(isRegister ? "/login" : "/register")}><Text style={styles.footerLink}>{isRegister ? "Sign in" : "Create an account"}</Text></Pressable></View>}
  </ScrollView></KeyboardAvoidingView></SafeAreaView></ImageBackground>;
}

const styles = StyleSheet.create({ background: { flex: 1, backgroundColor: "#BFE8F5" }, backgroundImage: { width: "100%", height: "100%" }, photoTint: { ...StyleSheet.absoluteFillObject, backgroundColor: "#FFFFFF55" }, workforcePhotoTint: { backgroundColor: "#F3FAF5F2" }, safe: { flex: 1, backgroundColor: "transparent" }, scroll: { flexGrow: 1, paddingHorizontal: 22, paddingBottom: 28 }, workforceScroll: { justifyContent: "flex-start", paddingTop: 8, paddingBottom: 26 }, workforceBack: { marginTop: 0, marginLeft: -4, paddingVertical: 8 }, back: { marginTop: 4, alignSelf: "flex-start", paddingVertical: 10, paddingRight: 12 }, backText: { color: colors.greenDark, fontSize: 13, fontWeight: "800" }, brand: { marginTop: 10, alignItems: "center" }, workforceBrand: { marginTop: 18 }, brandRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 }, brandMark: { width: 45, height: 40 }, workforceBrandMark: { width: 40, height: 36 }, brandName: { fontSize: 42, lineHeight: 48, fontWeight: "900", fontStyle: "italic", letterSpacing: -2.3 }, workforceBrandName: { fontSize: 29, lineHeight: 36, letterSpacing: -1.4 }, brandAgri: { color: "#08742F" }, brandOne: { color: "#F07800" }, brandSubtitle: { marginTop: 3, color: "#146235", fontSize: 14, fontWeight: "800", letterSpacing: .2, textAlign: "center" }, portalBadge: { marginTop: 9, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20, backgroundColor: "#E4F3E9", borderWidth: 1, borderColor: "#D2E9D9" }, workforceBrandSubtitle: { marginTop: 0, color: "#087443", fontSize: 10, fontWeight: "900", letterSpacing: 1.15 }, workforceWelcome: { alignItems: "center", marginTop: 22, marginBottom: 17 }, workforceWelcomeTitle: { color: "#183A28", fontSize: 23, lineHeight: 29, fontWeight: "900", letterSpacing: -.4 }, workforceWelcomeText: { marginTop: 4, color: "#617268", fontSize: 13, lineHeight: 19, textAlign: "center" }, intro: { marginTop: 28, marginBottom: 18, padding: 18, borderWidth: 1, borderColor: "#D6EADB", borderRadius: 18, backgroundColor: "#FFFFFFE8" }, workforceIntro: { marginTop: 22, borderColor: "#CFE5D5", backgroundColor: "#FFFFFFF5", shadowColor: "#154C2B", shadowOpacity: .08, shadowRadius: 14, elevation: 3 }, eyebrow: { color: colors.green, fontSize: 9, fontWeight: "800", letterSpacing: 1.4 }, title: { marginTop: 10, color: colors.dark, fontSize: 31, fontWeight: "900", letterSpacing: -1 }, subtitle: { marginTop: 7, color: colors.muted, fontSize: 13, lineHeight: 19 }, form: { gap: 16, padding: 20, borderWidth: 1, borderColor: "#D9E9DE", borderRadius: 22, backgroundColor: "#FFFFFFF2", shadowColor: "#154C2B", shadowOffset: { width: 0, height: 9 }, shadowOpacity: .16, shadowRadius: 18, elevation: 6 }, workforceForm: { gap: 15, padding: 22, borderColor: "#DCE9DF", borderRadius: 24, backgroundColor: "#FFFFFF", shadowColor: "#153D27", shadowOffset: { width: 0, height: 10 }, shadowOpacity: .13, shadowRadius: 20, elevation: 7 }, label: { marginBottom: -8, color: colors.dark, fontSize: 12, fontWeight: "700" }, roles: { flexDirection: "row", gap: 9 }, role: { flex: 1, paddingVertical: 13, alignItems: "center", borderRadius: 10, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white }, roleSelected: { borderColor: colors.green, backgroundColor: colors.greenTint }, roleText: { color: colors.muted, fontWeight: "700", fontSize: 12 }, roleTextSelected: { color: colors.green }, passwordRow: { flexDirection: "row", alignItems: "flex-end" }, show: { height: 48, marginLeft: 8, paddingHorizontal: 9, alignItems: "center", justifyContent: "center" }, showText: { color: colors.green, fontSize: 11, fontWeight: "800" }, reviewNote: { color: colors.muted, fontSize: 10, lineHeight: 15 }, error: { padding: 11, borderRadius: 9, backgroundColor: "#FFF0ED", color: colors.red, fontSize: 11, lineHeight: 16 }, footer: { marginTop: 20, flexDirection: "row", justifyContent: "center", gap: 5, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 14, backgroundColor: "#FFFFFFD9", alignSelf: "center" }, workforceFooter: { backgroundColor: "#FFFFFFF2", borderWidth: 1, borderColor: "#D9E9DE", marginTop: 15, paddingVertical: 12, paddingHorizontal: 16 }, footerText: { color: colors.muted, fontSize: 11 }, footerLink: { color: colors.green, fontSize: 11, fontWeight: "800" } });
