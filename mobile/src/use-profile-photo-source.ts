import { useEffect, useState } from "react";
import { Platform } from "react-native";
import { API_ORIGIN } from "./api";

export function useProfilePhotoSource(profilePhotoUrl?: string | null, token?: string | null, localUri?: string | null) {
  const [browserPhotoUri, setBrowserPhotoUri] = useState<string | null>(null);

  useEffect(() => {
    if (Platform.OS !== "web" || !profilePhotoUrl || !token) {
      setBrowserPhotoUri(null);
      return;
    }

    const controller = new AbortController();
    let objectUrl: string | null = null;
    void fetch(`${API_ORIGIN}${profilePhotoUrl}`, { headers: { Authorization: `Bearer ${token}` }, signal: controller.signal })
      .then(response => { if (!response.ok) throw new Error("Profile photo could not be loaded"); return response.blob(); })
      .then(blob => {
        objectUrl = URL.createObjectURL(blob);
        setBrowserPhotoUri(objectUrl);
      })
      .catch(() => { if (!controller.signal.aborted) setBrowserPhotoUri(null); });

    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [profilePhotoUrl, token]);

  if (localUri) return { uri: localUri };
  if (!profilePhotoUrl || !token) return undefined;
  if (Platform.OS === "web") return browserPhotoUri ? { uri: browserPhotoUri } : undefined;
  return { uri: `${API_ORIGIN}${profilePhotoUrl}`, headers: { Authorization: `Bearer ${token}` } };
}
