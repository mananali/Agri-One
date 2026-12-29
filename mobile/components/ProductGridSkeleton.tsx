import { StyleSheet, View } from "react-native";

export function ProductGridSkeleton({ columns = 2, count = 6 }: { columns?: number; count?: number }) {
  return <View style={styles.grid} accessibilityLabel="Loading products" accessibilityRole="progressbar">
    {Array.from({ length: count }, (_, index) => <View key={index} style={[styles.card, columns === 3 && styles.threeColumn]}>
      <View style={styles.image} />
      <View style={styles.line} />
      <View style={[styles.line, styles.shortLine]} />
      <View style={styles.price} />
    </View>)}
  </View>;
}

const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 12 },
  card: { width: "48.4%", minHeight: 215, padding: 9, borderWidth: 1, borderColor: "#E3ECE4", borderRadius: 15, backgroundColor: "#FFFFFF" },
  threeColumn: { width: "31.8%", minHeight: 164 },
  image: { height: 104, borderRadius: 10, backgroundColor: "#EDF3EE" },
  line: { height: 12, marginTop: 10, borderRadius: 6, backgroundColor: "#EDF3EE" },
  shortLine: { width: "65%", marginTop: 6 },
  price: { width: "45%", height: 18, marginTop: 10, borderRadius: 8, backgroundColor: "#E2EEE4" },
});
