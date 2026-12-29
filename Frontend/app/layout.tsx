import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import "./agri.css";
import "./responsive.css";
import "./phase6.css";
import { QueryProvider } from "@/components/QueryProvider";

export const metadata: Metadata = {
  title: "Agri-One | Smart Farming Solutions",
  description:
    "Shop trusted agricultural products, grow your business, and find support for every season with Agri-One.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body><QueryProvider>{children}</QueryProvider></body>
    </html>
  );
}
