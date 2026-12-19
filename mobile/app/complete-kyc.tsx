import { useEffect, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, StyleSheet, TextInput, useWindowDimensions, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { SymbolView } from "expo-symbols";
import * as DocumentPicker from "expo-document-picker";
import { router } from "expo-router";
import { AgriText as Text } from "../components/AgriText";
import { apiRequest, type ComplianceDocument, type RetailerBusinessProfile } from "../src/api";
import { useAppStore } from "../src/store";

type PickedLicense = { uri: string; name: string; mimeType: string; file?: Blob; size?: number };

export default function CompleteKycScreen() {
  const { token, user, organization, updateProfile } = useAppStore();
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const compact = screenWidth < 700 || screenHeight < 850;
  const [shopName, setShopName] = useState("");
  const [gstin, setGstin] = useState("");
  const [licenseNumber, setLicenseNumber] = useState("");
  const [license, setLicense] = useState<PickedLicense | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!token) { setLoading(false); return; }
    let active = true;
    void apiRequest<RetailerBusinessProfile>("/auth/me/retailer-profile", token).then(profile => {
      if (!active) return;
      setGstin(profile.gstin ?? "");
      setLicenseNumber(profile.businessLicenseNumber ?? "");
    }).catch(() => undefined).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [token]);

  const skip = () => router.replace("/(tabs)");

  const chooseLicense = async () => {
    setError("");
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ["application/pdf", "image/jpeg", "image/png"],
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (result.canceled || !result.assets[0]) return;
      const asset = result.assets[0];
      if (asset.size && asset.size > 8 * 1024 * 1024) {
        setError("Choose a PDF, JPG, or PNG file under 8 MB.");
        return;
      }
      const extension = asset.name.toLowerCase().split(".").pop();
      const mimeType = asset.mimeType ?? (extension === "pdf" ? "application/pdf" : extension === "png" ? "image/png" : "image/jpeg");
      if (!["application/pdf", "image/jpeg", "image/png"].includes(mimeType)) {
        setError("Choose a PDF, JPG, or PNG business license.");
        return;
      }
      setLicense({ uri: asset.uri, name: asset.name, mimeType, ...(asset.file ? { file: asset.file } : {}), size: asset.size });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The license file could not be selected.");
    }
  };

  const complete = async () => {
    if (!token) { router.replace("/login"); return; }
    const cleanShopName = shopName.trim();
    const cleanGstin = gstin.trim().toUpperCase();
    const cleanLicenseNumber = licenseNumber.trim().toUpperCase();
    if (cleanShopName.length < 2) { setError("Enter your shop name."); return; }
    if (!cleanGstin) { setError("Enter your GST number."); return; }
    if (!/^[0-9A-Z]{15}$/.test(cleanGstin)) { setError("GST number must contain 15 letters and numbers."); return; }
    if (cleanLicenseNumber.length === 1) { setError("Enter a valid license number."); return; }
    if (cleanLicenseNumber.length > 100) { setError("License number must be 100 characters or fewer."); return; }
    if (!cleanLicenseNumber && !license) { setError("Enter a license number or upload a license image/PDF."); return; }
    setBusy(true);
    setError("");
    try {
      if (organization?.verificationStatus !== "APPROVED") {
        await updateProfile({ name: user?.name || "Agri-One Retailer", organizationName: cleanShopName, phone: user?.phone ?? null });
      }
      if (cleanGstin || cleanLicenseNumber) {
        await apiRequest<RetailerBusinessProfile>("/auth/me/retailer-profile", token, { method: "PATCH", body: JSON.stringify({ ...(cleanGstin ? { gstin: cleanGstin } : {}), ...(cleanLicenseNumber ? { businessLicenseNumber: cleanLicenseNumber } : {}) }) });
      }
      if (license) {
        const data = new FormData();
        data.append("documentType", "LICENSE");
        const extension = license.mimeType === "application/pdf" ? "pdf" : license.mimeType === "image/png" ? "png" : "jpg";
        const safeName = `business-license.${extension}`;
        if (license.file) data.append("file", license.file, safeName);
        else data.append("file", { uri: license.uri, name: safeName, type: license.mimeType } as unknown as Blob);
        await apiRequest<ComplianceDocument>("/auth/me/documents", token, { method: "POST", body: data });
      }
      router.replace("/(tabs)");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Your verification details could not be submitted.");
    } finally {
      setBusy(false);
    }
  };

  return <View style={styles.screen}>
    <LinearGradient pointerEvents="none" colors={["#E5F7E9", "#C4EFD0", "#F6FBF7"]} locations={[0, 0.57, 1]} style={[styles.heroBackground, { height: screenHeight * 0.59 }]}/>
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <View style={styles.pageContent}>
          <View style={[styles.topBar, compact && styles.topBarCompact]}>
            <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={() => router.back()} style={styles.backButton}>
              <SymbolView name={{ ios: "chevron.left", android: "arrow_back", web: "arrow_back" }} size={23} tintColor="#FFFFFF"/>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={skip} style={styles.skipButton}>
              <Text style={styles.skipText}>Skip</Text>
              <SymbolView name={{ ios: "chevron.right", android: "chevron_right", web: "chevron_right" }} size={18} tintColor="#17643D"/>
            </Pressable>
          </View>

          <View style={[styles.hero, compact && styles.heroCompact]}>
            <View style={[styles.logoBadge, compact && styles.logoBadgeCompact]}><SymbolView name={{ ios: "storefront.fill", android: "storefront", web: "storefront" }} size={compact ? 34 : 44} tintColor="#087D3D"/></View>
            <Text style={[styles.heroTitle, compact && styles.heroTitleCompact]}>Complete e-KYC</Text>
            <Text style={[styles.heroSubtitle, compact && styles.heroSubtitleCompact]}>Secure your account by providing{"\n"}business documents</Text>
            <View style={[styles.stepBadge, compact && styles.stepBadgeCompact]}><Text style={styles.stepText}>Step 2 of 2</Text></View>
          </View>

          <View style={[styles.card, compact && styles.cardCompact]}>
            <View style={[styles.roleBadge, compact && styles.roleBadgeCompact]}><SymbolView name={{ ios: "checkmark.seal.fill", android: "verified", web: "verified" }} size={19} tintColor="#078348"/><Text style={styles.roleText}>Retailer &amp; Distributor</Text></View>
            {loading ? <ActivityIndicator color="#078348" style={styles.loader}/> : <>
              <Text style={[styles.fieldLabel, compact && styles.fieldLabelCompact]}>Shop Name</Text>
              <View style={[styles.inputWrap, compact && styles.inputWrapCompact]}><SymbolView name={{ ios: "storefront", android: "storefront", web: "storefront" }} size={21} tintColor="#087D3D"/><TextInput accessibilityLabel="Shop Name" value={shopName} onChangeText={setShopName} placeholder="Enter Shop Name" placeholderTextColor="#A1A7A3" autoCapitalize="words" style={styles.input}/></View>

              <Text style={[styles.fieldLabel, compact && styles.fieldLabelCompact]}>GST Number</Text>
              <View style={[styles.inputWrap, compact && styles.inputWrapCompact]}><SymbolView name={{ ios: "checkmark.seal", android: "assignment_turned_in", web: "assignment_turned_in" }} size={21} tintColor="#087D3D"/><TextInput accessibilityLabel="GST Number" value={gstin} onChangeText={value => setGstin(value.replace(/[^0-9a-z]/gi, "").slice(0, 15).toUpperCase())} placeholder="Enter GST Number" placeholderTextColor="#A1A7A3" autoCapitalize="characters" maxLength={15} style={styles.input}/></View>

              <Text style={[styles.fieldLabel, compact && styles.fieldLabelCompact]}>License Number <Text style={styles.optional}>(optional if uploading)</Text></Text>
              <View style={[styles.inputWrap, compact && styles.inputWrapCompact]}>
                <SymbolView name={{ ios: "doc.text.fill", android: "badge", web: "badge" }} size={21} tintColor="#087D3D"/>
                <TextInput accessibilityLabel="License Number" value={licenseNumber} onChangeText={setLicenseNumber} placeholder="Enter License Number" placeholderTextColor="#A1A7A3" autoCapitalize="characters" style={styles.input}/>
                <Pressable accessibilityRole="button" accessibilityLabel={license ? "Change license image or PDF" : "Upload license image or PDF"} disabled={busy} onPress={() => void chooseLicense()} style={({ pressed }) => [styles.uploadIconButton, license && styles.uploadIconSelected, pressed && styles.pressed]}>
                  <SymbolView name={{ ios: "camera.fill", android: "add_a_photo", web: "add_a_photo" }} size={21} tintColor="#087D3D"/>
                  <View style={styles.cameraPlusBadge}><Text style={styles.cameraPlusText}>+</Text></View>
                </Pressable>
              </View>
              {!!license && <Text numberOfLines={1} style={styles.selectedFile}>{license.name}</Text>}

              {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
              <Pressable accessibilityRole="button" disabled={busy || loading} onPress={() => void complete()} style={({ pressed }) => [styles.completeButton, compact && styles.completeButtonCompact, (busy || loading) && styles.disabled, pressed && !busy && styles.pressed]}>
                {busy ? <ActivityIndicator color="#FFFFFF"/> : <><Text style={styles.completeText}>Complete Verification</Text><SymbolView name={{ ios: "checkmark.shield.fill", android: "verified_user", web: "verified_user" }} size={23} tintColor="#FFFFFF"/></>}
              </Pressable>
              <Text style={styles.secureNote}>Your data is encrypted and secure.</Text>
            </>}
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  </View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, overflow: "hidden", backgroundColor: "#F8FCF9" },
  safe: { flex: 1 },
  flex: { flex: 1 },
  heroBackground: { position: "absolute", top: 0, left: 0, right: 0, height: 470, borderBottomLeftRadius: 190, borderBottomRightRadius: 190 },
  pageContent: { flex: 1, paddingBottom: 8 },
  topBar: { height: 54, paddingHorizontal: 22, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  topBarCompact: { height: 42, paddingHorizontal: 12 },
  backButton: { width: 40, height: 40, alignItems: "center", justifyContent: "center", borderRadius: 22, backgroundColor: "#245C3D88" },
  skipButton: { minWidth: 100, minHeight: 42, paddingHorizontal: 17, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 9, borderRadius: 24, backgroundColor: "#FFFFFFB8" },
  skipText: { color: "#17643D", fontSize: 16, fontWeight: "800" },
  hero: { height: 252, paddingTop: 18, alignItems: "center" },
  heroCompact: { height: 190, paddingTop: 6 },
  logoBadge: { width: 78, height: 78, marginBottom: 9, alignItems: "center", justifyContent: "center", borderRadius: 23, backgroundColor: "#D5F2DC" },
  logoBadgeCompact: { width: 62, height: 62, marginBottom: 4, borderRadius: 19 },
  heroTitle: { marginTop: 3, color: "#07834A", fontSize: 29, lineHeight: 38, fontWeight: "900", textAlign: "center" },
  heroTitleCompact: { marginTop: 1, fontSize: 24, lineHeight: 29 },
  heroSubtitle: { marginTop: 3, color: "#3D6450", fontSize: 16, lineHeight: 23, textAlign: "center" },
  heroSubtitleCompact: { marginTop: 1, fontSize: 13, lineHeight: 17 },
  stepBadge: { zIndex: 2, minHeight: 44, marginTop: 21, paddingHorizontal: 26, alignItems: "center", justifyContent: "center", borderRadius: 25, backgroundColor: "#FFFFFF", shadowColor: "#19432B", shadowOpacity: 0.1, shadowRadius: 8, elevation: 2 },
  stepBadgeCompact: { minHeight: 36, marginTop: 10, paddingHorizontal: 22 },
  stepText: { color: "#277345", fontSize: 14, fontWeight: "800" },
  card: { flex: 1, marginTop: -2, marginHorizontal: 20, paddingHorizontal: 23, paddingTop: 31, paddingBottom: 22, borderRadius: 32, backgroundColor: "#FFFFFF", shadowColor: "#183D27", shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.13, shadowRadius: 17, elevation: 5 },
  cardCompact: { flex: 1, marginHorizontal: 32, paddingHorizontal: 12, paddingTop: 12, paddingBottom: 8, borderRadius: 25, backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: "#EDF2EE" },
  roleBadge: { minHeight: 47, alignSelf: "center", marginBottom: 20, paddingHorizontal: 19, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 9, borderWidth: 1, borderColor: "#C9EBD3", borderRadius: 26, backgroundColor: "#E8F7EC" },
  roleBadgeCompact: { minHeight: 36, marginBottom: 7, paddingHorizontal: 16, gap: 8 },
  roleText: { color: "#1B6036", fontSize: 15, fontWeight: "800" },
  loader: { marginVertical: 40 },
  fieldLabel: { marginBottom: 5, marginLeft: 12, color: "#315D43", fontSize: 13, fontWeight: "700" },
  fieldLabelCompact: { marginBottom: 4, marginLeft: 12, fontSize: 13 },
  optional: { color: "#8A978D", fontSize: 11, fontWeight: "500" },
  inputWrap: { minHeight: 60, marginBottom: 19, paddingHorizontal: 16, flexDirection: "row", alignItems: "center", gap: 14, borderWidth: 1, borderColor: "#E3E8E4", borderRadius: 17, backgroundColor: "#FFFFFF" },
  inputWrapCompact: { minHeight: 47, marginBottom: 7, paddingHorizontal: 13, gap: 12, borderRadius: 15 },
  input: { flex: 1, minWidth: 0, height: 56, color: "#27392D", fontSize: 16, outlineWidth: 0, outlineColor: "transparent" },
  uploadIconButton: { position: "relative", width: 42, height: 38, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "#D5E9DA", borderRadius: 12, backgroundColor: "#F1F8F3" },
  uploadIconSelected: { borderColor: "#8BC8A0", backgroundColor: "#E4F5E9" },
  cameraPlusBadge: { position: "absolute", top: 1, right: 2, width: 13, height: 13, alignItems: "center", justifyContent: "center", borderRadius: 7, backgroundColor: "#078348" },
  cameraPlusText: { color: "#FFFFFF", fontSize: 11, lineHeight: 13, fontWeight: "900" },
  selectedFile: { marginTop: -5, marginBottom: 9, marginLeft: 44, color: "#267247", fontSize: 11 },
  error: { marginTop: 11, color: "#C53930", fontSize: 13, lineHeight: 18 },
  completeButton: { minHeight: 66, marginTop: 22, paddingHorizontal: 18, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, borderRadius: 18, backgroundColor: "#07853C", shadowColor: "#07853C", shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.2, shadowRadius: 9, elevation: 4 },
  completeButtonCompact: { minHeight: 52, marginTop: 8, borderRadius: 16 },
  completeText: { color: "#FFFFFF", fontSize: 19, fontWeight: "900" },
  disabled: { opacity: 0.7 },
  pressed: { opacity: 0.86 },
  secureNote: { marginTop: 16, color: "#9BA19D", fontSize: 12, textAlign: "center" },
});
