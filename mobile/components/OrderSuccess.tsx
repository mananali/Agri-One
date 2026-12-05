import { AgriText as Text } from "./AgriText";
import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withSequence, withSpring, withTiming } from "react-native-reanimated";
import { useEffect } from "react";
import { Pressable, StyleSheet, Text as NativeText, View, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export function OrderSuccessContent({ orderId }: { orderId: string }) {
  const { width } = useWindowDimensions();
  const iconSize = Math.min(width * 0.5, 204);
  const circleSize = iconSize * 0.77;
  const headingSize = Math.min(25, Math.max(18, width * 0.062));
  const checkScale = useSharedValue(0.4);
  const checkOpacity = useSharedValue(0);
  const titleScale = useSharedValue(0.65);
  const titleOpacity = useSharedValue(0);
  const checkStyle = useAnimatedStyle(() => ({
    opacity: checkOpacity.value,
    transform: [{ scale: checkScale.value }],
  }));
  const titleStyle = useAnimatedStyle(() => ({
    opacity: titleOpacity.value,
    transform: [{ scale: titleScale.value }],
  }));

  useEffect(() => {
    checkScale.value = withSequence(
      withTiming(1.12, { duration: 430, easing: Easing.out(Easing.cubic) }),
      withSpring(1, { damping: 8, stiffness: 180 }),
    );
    checkOpacity.value = withTiming(1, { duration: 320, easing: Easing.out(Easing.ease) });
    titleScale.value = withDelay(180, withSequence(
      withTiming(1.06, { duration: 390, easing: Easing.out(Easing.cubic) }),
      withSpring(1, { damping: 11, stiffness: 170 }),
    ));
    titleOpacity.value = withDelay(180, withTiming(1, { duration: 360, easing: Easing.out(Easing.ease) }));
  }, [checkOpacity, checkScale, titleOpacity, titleScale]);

  return <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
    <View style={styles.content}>
      <View style={styles.confirmation}>
        <View style={[styles.checkOuter, { width: iconSize, height: iconSize, borderRadius: iconSize / 2 }]}>
          <Animated.View style={[styles.checkCircle, { width: circleSize, height: circleSize, borderRadius: circleSize / 2 }, checkStyle]}>
            <NativeText accessibilityLabel="Success" style={[styles.check, { fontSize: circleSize * 0.75, lineHeight: circleSize * 0.9 }]}>✓</NativeText>
          </Animated.View>
        </View>
        <Animated.View style={titleStyle}>
          <Text style={[styles.heading, { fontSize: headingSize }]}>Order Successful</Text>
        </Animated.View>
        <View style={styles.orderIdRow}>
          <Text style={styles.orderIdLabel}>Your Order ID:</Text>
          <Text selectable style={styles.orderId}>{orderId}</Text>
        </View>
      </View>

      <Pressable
        accessibilityRole="button"
        onPress={() => router.replace("/(tabs)")}
        style={({ pressed }) => [styles.homeButton, pressed && styles.pressed]}>
        <SymbolView name={{ ios: "house.fill", android: "home", web: "home" }} size={30} tintColor="#FFFFFF" />
        <View style={styles.buttonDivider}/>
        <Text style={styles.homeButtonText}>Go to Home Page</Text>
      </Pressable>
    </View>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#FFFFFF" },
  content: { flex: 1, alignItems: "stretch", paddingHorizontal: 24, paddingTop: 16, paddingBottom: 14 },
  confirmation: { flex: 1, alignItems: "center", justifyContent: "center", paddingBottom: 24 },
  checkOuter: { alignItems: "center", justifyContent: "center", backgroundColor: "#F0FBF2" },
  checkCircle: { alignItems: "center", justifyContent: "center", borderWidth: 7, borderColor: "#E3F7E7", backgroundColor: "#08A52A" },
  check: { color: "#FFFFFF", fontWeight: "800", textAlign: "center" },
  heading: { marginTop: 31, color: "#079427", fontWeight: "900", textAlign: "center", letterSpacing: 0.25, textTransform: "capitalize" },
  orderIdRow: { maxWidth: "100%", marginTop: 23, flexDirection: "row", alignItems: "center", justifyContent: "center", flexWrap: "wrap", columnGap: 10, rowGap: 8 },
  orderIdLabel: { color: "#4D4D4D", fontSize: 16 },
  orderId: { maxWidth: "100%", paddingHorizontal: 14, paddingVertical: 8, overflow: "hidden", borderRadius: 24, backgroundColor: "#EAF8EC", color: "#078B27", fontSize: 17, fontWeight: "900", textAlign: "center" },
  homeButton: { width: "100%", minHeight: 64, paddingHorizontal: 24, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 20, borderRadius: 36, backgroundColor: "#08A52A" },
  buttonDivider: { width: 2, height: 34, backgroundColor: "rgba(255,255,255,0.9)" },
  homeButtonText: { color: "#FFFFFF", fontSize: 19, fontWeight: "800" },
  pressed: { opacity: 0.84, transform: [{ scale: 0.99 }] },
});
