import { useEffect } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import type { ErrorBoundaryProps } from "expo-router";
import { AgriText } from "./AgriText";
import { colors } from "../src/theme";

export function AppErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => {
    if (__DEV__) console.error("Mobile route error:", error);
  }, [error]);

  return (
    <View style={styles.container} accessibilityRole="alert">
      <AgriText variant="mainHeading">App ta load holo na</AgriText>
      <AgriText style={styles.message}>
        Abar try koro. Problem thakle developer-ke ei error ta dekhao.
      </AgriText>
      {__DEV__ ? <AgriText selectable style={styles.detail}>{error.message}</AgriText> : null}
      <Pressable accessibilityRole="button" onPress={() => void retry()} style={styles.button}>
        <AgriText style={styles.buttonLabel}>Abar try koro</AgriText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: "center", gap: 14, padding: 24, backgroundColor: colors.canvas },
  message: { color: colors.muted, lineHeight: 22 },
  detail: { color: colors.red, fontSize: 12 },
  button: { alignSelf: "flex-start", borderRadius: 10, paddingHorizontal: 16, paddingVertical: 11, backgroundColor: colors.green },
  buttonLabel: { color: colors.white, fontWeight: "700" },
});
