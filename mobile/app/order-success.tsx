import { Redirect, useLocalSearchParams } from "expo-router";
import { OrderSuccessContent } from "../components/OrderSuccess";

export default function OrderSuccessScreen() {
  const { orderId } = useLocalSearchParams<{ orderId?: string }>();
  if (typeof orderId !== "string" || !/^\d{5}$/.test(orderId)) return <Redirect href="/(tabs)"/>;
  return <OrderSuccessContent orderId={orderId}/>;
}
