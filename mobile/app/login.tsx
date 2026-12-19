import { useEffect, useRef } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { AuthPanel } from "../components/AuthPanel";
import { TestRetailerLogin } from "../components/TestRetailerLogin";
import { useAppStore } from "../src/store";

export default function LoginScreen() {
  const { logout } = useLocalSearchParams<{ logout?: string }>();
  const { loadingSession, signOut } = useAppStore();
  const handledLogout = useRef(false);

  useEffect(() => {
    if (logout !== "1" || loadingSession || handledLogout.current) return;
    handledLogout.current = true;
    void signOut().finally(() => router.replace("/login"));
  }, [loadingSession, logout, signOut]);

  return __DEV__ ? <TestRetailerLogin/> : <AuthPanel mode="login"/>;
}
