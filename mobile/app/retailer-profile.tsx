import { AgriText as Text, AgriTextInput as TextInput } from "../components/AgriText";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useFocusEffect } from "expo-router";
import { SymbolView } from "expo-symbols";
import * as DocumentPicker from "expo-document-picker";
import { Button, Panel } from "../components/Controls";
import { apiRequest, type ComplianceDocument, type RetailerBusinessProfile } from "../src/api";
import { useAppStore } from "../src/store";
import { colors } from "../src/theme";

const blank: RetailerBusinessProfile = { gstin: "", businessLicenseNumber: "", panNumber: "", bankAccountName: "", bankAccountNumber: "", bankIfsc: "", verificationStatus: "PENDING", isLocked: false };
type PickedLicense = { uri: string; name: string; mimeType: string; file?: Blob };

export default function RetailerProfileScreen() {
  const { token, user, organization, updateProfile } = useAppStore();
  const [profile, setProfile] = useState(blank);
  const [shopName, setShopName] = useState(organization?.name ?? "");
  const [licenseFile, setLicenseFile] = useState<PickedLicense | null>(null);
  const [hasSubmittedLicense, setHasSubmittedLicense] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => { setShopName(organization?.name ?? ""); }, [organization?.name]);

  const load = useCallback(async () => {
    if (!token) { setLoading(false); return; }
    setLoading(true);
    setError("");
    try {
      const [businessProfile, documents] = await Promise.all([
        apiRequest<RetailerBusinessProfile>("/auth/me/retailer-profile", token),
        apiRequest<ComplianceDocument[]>("/auth/me/documents", token).catch(() => [] as ComplianceDocument[]),
      ]);
      setProfile(businessProfile);
      setHasSubmittedLicense(documents.some(document => document.documentType === "LICENSE" && document.reviewStatus !== "REJECTED"));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "KYC details could not be loaded.");
    } finally { setLoading(false); }
  }, [token]);

  const refreshStatus = useCallback(async () => {
    if (!token) return;
    try {
      const latest = await apiRequest<RetailerBusinessProfile>("/auth/me/retailer-profile", token);
      setProfile(current => ({ ...current, verificationStatus: latest.verificationStatus, isLocked: latest.isLocked }));
    } catch { /* Keep the last status until the API responds. */ }
  }, [token]);

  useFocusEffect(useCallback(() => {
    void load();
    const timer = setInterval(() => void refreshStatus(), 30_000);
    return () => clearInterval(timer);
  }, [load, refreshStatus]));

  const kycDetailsComplete = Boolean(shopName.trim() && profile.gstin.trim() && (profile.businessLicenseNumber.trim() || hasSubmittedLicense));
  const kycApproved = profile.verificationStatus === "APPROVED" && kycDetailsComplete;

  const chooseLicense = async () => {
    setError("");
    try {
      const result = await DocumentPicker.getDocumentAsync({ type: ["application/pdf", "image/jpeg", "image/png"], copyToCacheDirectory: true, multiple: false });
      if (result.canceled || !result.assets[0]) return;
      const asset = result.assets[0];
      if (asset.size && asset.size > 8 * 1024 * 1024) { setError("Choose a PDF, JPG, or PNG file under 8 MB."); return; }
      const extension = asset.name.toLowerCase().split(".").pop();
      const mimeType = asset.mimeType ?? (extension === "pdf" ? "application/pdf" : extension === "png" ? "image/png" : "image/jpeg");
      if (!["application/pdf", "image/jpeg", "image/png"].includes(mimeType)) { setError("Choose a PDF, JPG, or PNG business license."); return; }
      setLicenseFile({ uri: asset.uri, name: asset.name, mimeType, ...(asset.file ? { file: asset.file } : {}) });
    } catch (cause) { setError(cause instanceof Error ? cause.message : "The license file could not be selected."); }
  };

  const save = async () => {
    if (!token) return;
    const cleanShopName = shopName.trim();
    const gstin = profile.gstin.trim().toUpperCase();
    const licenseNumber = profile.businessLicenseNumber.trim().toUpperCase();
    if (cleanShopName.length < 2) { setError("Enter your shop name."); return; }
    if (!gstin) { setError("Enter your GST number."); return; }
    if (!/^[0-9A-Z]{15}$/.test(gstin)) { setError("GST number must contain 15 letters and numbers."); return; }
    if (licenseNumber && (licenseNumber.length < 2 || licenseNumber.length > 100)) { setError("Enter a valid license number."); return; }
    if (!licenseNumber && !licenseFile && !hasSubmittedLicense) { setError("Enter a license number or upload a license image/PDF."); return; }
    if (cleanShopName !== organization?.name && profile.isLocked) { setError("Approved KYC details are locked. Contact support to make a change."); return; }

    setSaving(true);
    setError("");
    setNotice("");
    try {
      if (cleanShopName !== organization?.name) {
        await updateProfile({ name: user?.name || "Agri-One Retailer", organizationName: cleanShopName, phone: user?.phone ?? null });
      }
      const profileChanges = { ...(gstin ? { gstin } : {}), ...(licenseNumber ? { businessLicenseNumber: licenseNumber } : {}) };
      if (Object.keys(profileChanges).length) {
        setProfile(await apiRequest<RetailerBusinessProfile>("/auth/me/retailer-profile", token, { method: "PATCH", body: JSON.stringify(profileChanges) }));
      }
      if (licenseFile) {
        const data = new FormData();
        data.append("documentType", "LICENSE");
        const extension = licenseFile.mimeType === "application/pdf" ? "pdf" : licenseFile.mimeType === "image/png" ? "png" : "jpg";
        const fileName = `business-license.${extension}`;
        if (licenseFile.file) data.append("file", licenseFile.file, fileName);
        else data.append("file", { uri: licenseFile.uri, name: fileName, type: licenseFile.mimeType } as unknown as Blob);
        await apiRequest<ComplianceDocument>("/auth/me/documents", token, { method: "POST", body: data });
        setLicenseFile(null);
        setHasSubmittedLicense(true);
      }
      setNotice("KYC details saved. Status: Pending admin review.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "KYC details could not be saved.");
    } finally { setSaving(false); }
  };

  if (!token) return <SafeAreaView style={styles.safe} edges={["top"]}><View style={styles.center}><Text style={styles.title}>Sign in to manage your KYC details</Text><Button title="Sign in" onPress={() => router.push("/login")}/></View></SafeAreaView>;

  return <SafeAreaView style={styles.safe} edges={["top"]}><ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
    <Pressable onPress={() => router.back()}><Text style={styles.back}>‹  Back to profile</Text></Pressable>
    <Text style={styles.title}>Retailer KYC Details</Text>
    <Text style={styles.subtitle}>Shop name, GST and license information.</Text>
    {loading ? <ActivityIndicator color={colors.green} style={{ marginTop: 30 }}/> : <>
      <View style={styles.sectionHead}><Text style={styles.section}>Shop &amp; identity</Text><Text style={styles.status}>{kycApproved ? "SUCCESSFUL KYC" : "KYC PENDING"}</Text></View>
      <Panel style={styles.form}>
        <Text style={styles.label}>SHOP NAME</Text>
        <TextInput value={shopName} onChangeText={setShopName} autoCapitalize="words" maxLength={120} editable={!profile.isLocked} placeholder="Enter shop name" style={styles.input}/>
        <Text style={styles.label}>GST NUMBER</Text>
        <TextInput value={profile.gstin} onChangeText={value => setProfile(current => ({ ...current, gstin: value }))} autoCapitalize="characters" maxLength={15} placeholder="Enter GST Number" style={styles.input}/>
        <Text style={styles.label}>LICENSE NUMBER <Text style={styles.optional}>(optional if uploading)</Text></Text>
        <View style={styles.licenseInputWrap}>
          <SymbolView name={{ ios: "doc.text.fill", android: "badge", web: "badge" }} size={19} tintColor={colors.greenDark}/>
          <TextInput value={profile.businessLicenseNumber} onChangeText={value => setProfile(current => ({ ...current, businessLicenseNumber: value }))} autoCapitalize="characters" maxLength={100} placeholder="Enter License Number" style={styles.licenseInput}/>
          <Pressable accessibilityRole="button" accessibilityLabel="Upload license image or PDF" disabled={saving || profile.isLocked} onPress={() => void chooseLicense()} style={[styles.uploadButton, licenseFile && styles.uploadButtonSelected]}>
            <SymbolView name={{ ios: "camera.fill", android: "add_a_photo", web: "add_a_photo" }} size={21} tintColor={colors.greenDark}/>
            <View style={styles.uploadPlus}><Text style={styles.uploadPlusText}>+</Text></View>
          </Pressable>
        </View>
        {!!licenseFile && <Text numberOfLines={1} style={styles.selectedLicense}>{licenseFile.name}</Text>}
        {!licenseFile && hasSubmittedLicense && <Text style={styles.selectedLicense}>License document submitted for review</Text>}
      </Panel>
      <Button title={saving ? "Saving…" : "Save KYC details"} loading={saving} disabled={profile.isLocked} onPress={() => void save()} style={{ marginTop: 16 }}/>
      <Text style={styles.reviewHint}>{kycApproved ? "Your KYC has been approved." : "Your KYC will show Successful KYC after all details are submitted and an admin approves them."}</Text>
    </>}
    {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
    {!!notice && <Text style={styles.notice}>{notice}</Text>}
  </ScrollView></SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.canvas }, content: { padding: 18, paddingBottom: 30 }, back: { color: colors.green, fontSize: 12, fontWeight: "800" },
  title: { marginTop: 12, color: colors.dark, fontSize: 23, fontWeight: "900" }, subtitle: { marginTop: 5, color: colors.muted, fontSize: 12 },
  sectionHead: { marginTop: 20, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }, section: { marginTop: 18, marginBottom: 9, color: colors.dark, fontSize: 15, fontWeight: "900" }, status: { color: colors.green, fontSize: 10, fontWeight: "900" },
  form: { gap: 8 }, label: { marginTop: 5, color: colors.muted, fontSize: 10, fontWeight: "900", letterSpacing: 0.5 }, optional: { color: colors.muted, fontSize: 9, fontWeight: "500" },
  input: { height: 48, paddingHorizontal: 11, borderWidth: 1, borderColor: colors.line, borderRadius: 10, color: colors.dark },
  licenseInputWrap: { minHeight: 50, paddingHorizontal: 11, flexDirection: "row", alignItems: "center", gap: 10, borderWidth: 1, borderColor: colors.line, borderRadius: 10, backgroundColor: colors.white },
  licenseInput: { minWidth: 0, flex: 1, height: 48, color: colors.dark, outlineWidth: 0, outlineColor: "transparent" },
  uploadButton: { position: "relative", width: 40, height: 38, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "#D5E9DA", borderRadius: 12, backgroundColor: "#F1F8F3" }, uploadButtonSelected: { backgroundColor: "#E4F5E9", borderColor: "#8BC8A0" },
  uploadPlus: { position: "absolute", top: 1, right: 2, width: 13, height: 13, alignItems: "center", justifyContent: "center", borderRadius: 7, backgroundColor: colors.green }, uploadPlusText: { color: colors.white, fontSize: 11, lineHeight: 13, fontWeight: "900" },
  selectedLicense: { marginTop: 1, marginLeft: 29, color: colors.green, fontSize: 11 }, reviewHint: { marginTop: 12, color: colors.muted, fontSize: 11, textAlign: "center" },
  error: { marginTop: 10, color: colors.red, fontSize: 11 }, notice: { marginTop: 10, color: colors.green, fontSize: 11, fontWeight: "800" }, center: { flex: 1, justifyContent: "center", padding: 24, gap: 18 },
});
