import type { Metadata, Viewport } from "next";
import { Inter, Plus_Jakarta_Sans, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/Providers";
import { Preloader } from "@/components/motion/Preloader";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"], display: "swap" });
const jakarta = Plus_Jakarta_Sans({ variable: "--font-jakarta", subsets: ["latin"], display: "swap", weight: ["500", "600", "700", "800"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || "https://smit-bootcamp.vercel.app"),
  title: { default: "SMIT BOOTCAMP — Learn. Build. Innovate.", template: "%s · SMIT BOOTCAMP" },
  description: "SMIT BOOTCAMP is a complete bootcamp platform: admissions, attendance, assignments, projects, certificates and career support.",
  applicationName: "SMIT BOOTCAMP",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, statusBarStyle: "default", title: "SMIT BOOTCAMP" },
  openGraph: {
    type: "website",
    siteName: "SMIT BOOTCAMP",
    title: "SMIT BOOTCAMP — Learn. Build. Innovate.",
    description: "Admissions, attendance, assignments, projects, verifiable certificates and career support in one platform.",
    url: "/",
    images: [{ url: "/icons/icon-512x512.png", width: 512, height: 512, alt: "SMIT BOOTCAMP" }],
  },
  twitter: {
    card: "summary",
    title: "SMIT BOOTCAMP — Learn. Build. Innovate.",
    description: "Bootcamp admissions, attendance, academics, projects and verifiable certificates.",
    images: ["/icons/icon-512x512.png"],
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "16x16 32x32 48x48", type: "image/x-icon" },
      { url: "/favicon.svg", type: "image/svg+xml" },
      { url: "/icons/icon-16x16.png", sizes: "16x16", type: "image/png" },
      { url: "/icons/icon-32x32.png", sizes: "32x32", type: "image/png" },
      { url: "/icons/icon-48x48.png", sizes: "48x48", type: "image/png" },
      { url: "/icons/icon-192x192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512x512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
    shortcut: ["/favicon.ico"],
  },
};

export const viewport: Viewport = {
  themeColor: "#1769E0",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${inter.variable} ${jakarta.variable} ${geistMono.variable} antialiased`}>
        <Providers>
          <Preloader />
          {children}
        </Providers>
      </body>
    </html>
  );
}
