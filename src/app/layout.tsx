import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-jakarta",
});

export const metadata: Metadata = {
  title: "My Home Care Log · Smart 90-Day Maintenance Tracker",
  description:
    "AI-native Home Care Log & Smart Maintenance Tracker companion inspired by Urban Company — helping households remember past services and surface timely 90-day cross-category reminders.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#E16956",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={jakarta.variable}>
      <body className="font-sans bg-[#F2F1EF] text-[#161616] antialiased selection:bg-[#FDEEEB] selection:text-[#C54E3C]">
        {children}
      </body>
    </html>
  );
}
