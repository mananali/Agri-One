import { useEffect } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { TestRetailerLogin } from "../components/TestRetailerLogin";

export default function PhoneVerificationScreen() {
  const { phoneNumber } = useLocalSearchParams<{ phoneNumber?: string }>();
  const normalizedPhone = (Array.isArray(phoneNumber) ? phoneNumber[0] : phoneNumber ?? "").replace(/\D/g, "").slice(0, 10);
  const validPhone = /^\d{10}$/.test(normalizedPhone);

  useEffect(() => { if (!validPhone) router.replace("/login"); }, [validPhone]);
  if (!validPhone) return null;

  return <TestRetailerLogin verificationPhoneNumber={normalizedPhone}/>;
}
