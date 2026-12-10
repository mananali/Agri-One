import { AgriText as Text, AgriTextInput as TextInput } from "../components/AgriText";
import { useEffect, useState } from "react";
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import * as DocumentPicker from "expo-document-picker";
import { useAppStore } from "../src/store";
import { useProfilePhotoSource } from "../src/use-profile-photo-source";

type BusinessEntityType = "PROPRIETOR" | "PRIVATE_LIMITED" | "PARTNERSHIP";
type PickedProfilePhoto = { uri: string; name: string; mimeType: string; file?: Blob; size?: number };
const entityTypes = [
  { key: "PROPRIETOR", label: "Proprietor", icon: "person.fill" },
  { key: "PRIVATE_LIMITED", label: "Pvt Limited", icon: "building.2.fill" },
  { key: "PARTNERSHIP", label: "Partnership", icon: "person.2.fill" },
] as const;

export default function AccountDetailsScreen() {
  const { token, user, organization, updateProfile, uploadProfilePhoto, loadingSession } = useAppStore();
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phone, setPhone] = useState(user?.phone ?? "");
  const [businessEntityType, setBusinessEntityType] = useState<BusinessEntityType | null>(organization?.businessEntityType ?? null);
  const [pickedPhoto, setPickedPhoto] = useState<PickedProfilePhoto | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const parts = (user?.name ?? "").trim().split(/\s+/).filter(Boolean);
    setFirstName(parts.length > 1 ? parts.slice(0, -1).join(" ") : parts[0] ?? "");
    setLastName(parts.length > 1 ? parts[parts.length - 1] : "");
    setPhone(user?.phone ?? "");
    setBusinessEntityType(organization?.businessEntityType ?? null);
  }, [user, organization]);

  const initials = [firstName.trim().split(/\s+/)[0], lastName.trim()].filter(Boolean).map(part => part[0]?.toUpperCase()).join("") || "AG";
  const photoSource = useProfilePhotoSource(user?.profilePhotoUrl, token, pickedPhoto?.uri);

  const choosePhoto = async () => {
    setError("");
    try {
      const result = await DocumentPicker.getDocumentAsync({ type: ["image/jpeg", "image/png", "image/webp"], copyToCacheDirectory: true, multiple: false });
      if (result.canceled || !result.assets[0]) return;
      const asset = result.assets[0];
      if (asset.size && asset.size > 5 * 1024 * 1024) {
        setError("Choose a JPG, PNG, or WebP photo under 5 MB.");
        return;
      }
      const extension = asset.name.toLowerCase().split(".").pop();
      const mimeType = asset.mimeType ?? (extension === "png" ? "image/png" : extension === "webp" ? "image/webp" : "image/jpeg");
      if (!["image/jpeg", "image/png", "image/webp"].includes(mimeType)) {
        setError("Choose a JPG, PNG, or WebP photo.");
        return;
      }
      setPickedPhoto({ uri: asset.uri, name: asset.name, mimeType, ...(asset.file ? { file: asset.file } : {}), size: asset.size });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Photo could not be selected.");
    }
  };

  const save = async () => {
    const fullName = [firstName.trim(), lastName.trim()].filter(Boolean).join(" ");
    if (fullName.length < 2) {
      setError("Enter your first and last name.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await updateProfile({
        name: fullName,
        phone: phone.trim() || null,
        ...(businessEntityType ? { businessEntityType } : {}),
      });
      if (pickedPhoto) await uploadProfilePhoto(pickedPhoto);
      router.back();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Profile could not be saved.");
    } finally {
      setSaving(false);
    }
  };

  if (loadingSession) return <SafeAreaView style={styles.safe}><ActivityIndicator color="#087443" /></SafeAreaView>;
  if (!token) return <SafeAreaView style={styles.safe}><Text style={styles.heading}>Sign in to edit your profile</Text><Pressable onPress={() => router.push("/login")} style={styles.saveButton}><Text style={styles.saveButtonText}>Sign in</Text></Pressable></SafeAreaView>;

  return <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
    <View style={styles.header}>
      <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={() => router.back()} style={styles.backButton}>
        <SymbolView name={{ ios: "chevron.left", android: "arrow_back", web: "arrow_back" }} size={22} tintColor="#15251C" />
      </Pressable>
      <View><Text style={styles.title}>Edit Profile</Text><Text style={styles.subtitle}>Keep your details up to date</Text></View>
    </View>

    <ScrollView style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <View style={styles.photoSection}>
        <Pressable accessibilityRole="button" accessibilityLabel="Change profile photo" disabled={saving} onPress={() => void choosePhoto()} style={({ pressed }) => [styles.photoFrame, pressed && styles.photoPressed]}>
          {photoSource ? <Image source={photoSource} style={styles.photoImage} resizeMode="cover" /> : <Text style={styles.photoInitials}>{initials}</Text>}
          <View style={styles.cameraBadge}><SymbolView name={{ ios: "camera.fill", android: "photo_camera", web: "photo_camera" }} size={20} tintColor="#FFFFFF" /></View>
        </Pressable>
        <Pressable accessibilityRole="button" disabled={saving} onPress={() => void choosePhoto()}><Text style={styles.changePhoto}>Change photo</Text></Pressable>
        <Text style={styles.photoHint}>JPG, PNG or WebP · Up to 5 MB</Text>
      </View>

      <View style={styles.nameLabels}><Text style={styles.nameLabel}>FIRST NAME</Text><Text style={styles.nameLabel}>LAST NAME</Text></View>
      <View style={styles.nameRow}>
        <TextInput value={firstName} onChangeText={setFirstName} style={styles.nameInput} autoCapitalize="words" returnKeyType="next" />
        <TextInput value={lastName} onChangeText={setLastName} style={styles.nameInput} autoCapitalize="words" returnKeyType="done" accessibilityLabel="Last name" />
      </View>

      <Text style={styles.label}>MOBILE NUMBER</Text>
      <View style={styles.phoneField}>
        <TextInput value={phone} onChangeText={setPhone} editable={!user?.phoneVerified} style={[styles.phoneInput, user?.phoneVerified && styles.verifiedPhoneInput]} keyboardType="phone-pad" />
        {user?.phoneVerified && <View style={styles.verifiedBadge}><SymbolView name={{ ios: "checkmark", android: "check", web: "check" }} size={15} tintColor="#078252" /><Text style={styles.verifiedText}>Verified</Text></View>}
      </View>

      <Text style={styles.label}>EMAIL <Text style={styles.optional}>(optional)</Text></Text>
      <View style={styles.emailField}><Text style={styles.emailText}>{user?.email ?? ""}</Text></View>

      {!!organization && <>
        <View style={styles.sectionDivider} />
        <Text style={styles.sectionHeading}>Business Entity Type</Text>
        <View style={styles.entityRow}>
          {entityTypes.map(item => {
            const selected = businessEntityType === item.key;
            return <Pressable key={item.key} accessibilityRole="button" accessibilityState={{ selected }} disabled={saving || organization.verificationStatus === "APPROVED"} onPress={() => setBusinessEntityType(item.key)} style={[styles.entityOption, selected && styles.entitySelected]}>
              <SymbolView name={{ ios: item.icon, android: item.key === "PROPRIETOR" ? "person" : item.key === "PRIVATE_LIMITED" ? "business" : "groups", web: item.key === "PROPRIETOR" ? "person" : item.key === "PRIVATE_LIMITED" ? "business" : "groups" }} size={25} tintColor={selected ? "#087443" : "#929A94"} />
              <Text style={[styles.entityText, selected && styles.entityTextSelected]}>{item.label}</Text>
            </Pressable>;
          })}
        </View>
      </>}
      {!!error && <Text style={styles.error}>{error}</Text>}
    </ScrollView>

    <View style={styles.footer}>
      <Pressable accessibilityRole="button" disabled={saving} onPress={() => void save()} style={({ pressed }) => [styles.saveButton, saving && styles.saveDisabled, pressed && !saving && styles.photoPressed]}>
        {saving ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.saveButtonText}>Save Changes</Text>}
      </Pressable>
    </View>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#FFFFFF", paddingHorizontal: 17 },
  header: { height: 68, flexShrink: 0, flexDirection: "row", alignItems: "center", borderBottomWidth: 1, borderBottomColor: "#E4ECE5", backgroundColor: "#FFFFFF", zIndex: 2 },
  backButton: { width: 42, height: 42, marginRight: 11, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "#E5ECE7", borderRadius: 23 },
  title: { color: "#171B19", fontSize: 21, lineHeight: 26, fontWeight: "900", letterSpacing: -0.4 },
  subtitle: { marginTop: 1, color: "#6F7771", fontSize: 12 },
  scroll: { flex: 1 },
  content: { paddingBottom: 20 },
  photoSection: { alignItems: "center", paddingTop: 15, paddingBottom: 10 },
  photoFrame: { width: 116, height: 116, position: "relative", alignItems: "center", justifyContent: "center", borderRadius: 60, backgroundColor: "#087443" },
  photoImage: { width: 116, height: 116, borderRadius: 60, backgroundColor: "#E9F3EC" },
  photoInitials: { color: "#FFFFFF", fontSize: 32, fontWeight: "900" },
  cameraBadge: { position: "absolute", right: -2, bottom: 0, width: 36, height: 36, alignItems: "center", justifyContent: "center", borderWidth: 3, borderColor: "#FFFFFF", borderRadius: 20, backgroundColor: "#07823F" },
  photoPressed: { opacity: 0.84 },
  changePhoto: { marginTop: 8, color: "#087443", fontSize: 14, fontWeight: "700" },
  photoHint: { marginTop: 3, color: "#8A928D", fontSize: 10 },
  nameLabels: { marginTop: 10, flexDirection: "row", gap: 10, minWidth: 0 },
  nameLabel: { flex: 1, minWidth: 0, color: "#78817B", fontSize: 11, fontWeight: "800", letterSpacing: 0.8 },
  label: { marginTop: 10, color: "#78817B", fontSize: 11, fontWeight: "800", letterSpacing: 0.8 },
  nameRow: { width: "100%", minWidth: 0, marginTop: 7, flexDirection: "row", gap: 10 },
  nameInput: { flex: 1, flexGrow: 1, flexShrink: 1, flexBasis: 0, width: 0, minWidth: 0, height: 54, paddingHorizontal: 12, borderWidth: 1, borderColor: "#E4E7E5", borderRadius: 14, color: "#272C28", backgroundColor: "#FFFFFF", fontSize: 16 },
  phoneField: { minHeight: 54, marginTop: 7, paddingHorizontal: 12, flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderWidth: 1, borderColor: "#E4E7E5", borderRadius: 14, backgroundColor: "#FAFAFA" },
  phoneInput: { flex: 1, height: 50, paddingHorizontal: 0, color: "#303632", backgroundColor: "transparent", fontSize: 16 },
  verifiedPhoneInput: { color: "#5F665F" },
  verifiedBadge: { minHeight: 30, paddingHorizontal: 9, flexDirection: "row", alignItems: "center", gap: 4, borderWidth: 1, borderColor: "#B6E1D0", borderRadius: 20, backgroundColor: "#F1FAF6" },
  verifiedText: { color: "#078252", fontSize: 12, fontWeight: "800" },
  optional: { color: "#999F9A", fontSize: 13, fontWeight: "500", letterSpacing: 0 },
  emailField: { minHeight: 54, marginTop: 7, paddingHorizontal: 12, justifyContent: "center", borderWidth: 1, borderColor: "#E4E7E5", borderRadius: 14, backgroundColor: "#FFFFFF" },
  emailText: { color: "#303632", fontSize: 16 },
  sectionDivider: { height: 1, marginTop: 18, marginBottom: 16, backgroundColor: "#E9ECEA" },
  sectionHeading: { color: "#171B19", fontSize: 15, fontWeight: "800" },
  entityRow: { marginTop: 11, flexDirection: "row", gap: 9 },
  entityOption: { flex: 1, minWidth: 0, minHeight: 84, alignItems: "center", justifyContent: "center", gap: 6, borderWidth: 1, borderColor: "#E4E7E5", borderRadius: 14, backgroundColor: "#FFFFFF" },
  entitySelected: { borderColor: "#A8D7BB", backgroundColor: "#F3FAF5" },
  entityText: { color: "#707873", fontSize: 12, fontWeight: "600", textAlign: "center" },
  entityTextSelected: { color: "#087443", fontWeight: "700" },
  error: { marginTop: 14, color: "#B94A36", fontSize: 13 },
  footer: { flexShrink: 0, paddingTop: 9, paddingBottom: 4, borderTopWidth: 1, borderTopColor: "#F0F0F0", backgroundColor: "#FFFFFF" },
  saveButton: { minHeight: 52, alignItems: "center", justifyContent: "center", borderRadius: 13, backgroundColor: "#087443" },
  saveDisabled: { opacity: 0.65 },
  saveButtonText: { color: "#FFFFFF", fontSize: 16, fontWeight: "800" },
  heading: { marginTop: 40, textAlign: "center", color: "#203A2B", fontSize: 18, fontWeight: "800" },
});
