import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/sonner";
import { ThemeProvider } from "next-themes";
import { LanguageProvider } from "@/components/LanguageProvider";
import { AccentInit } from "@/components/AccentInit";
import { MockPanel } from "@/components/MockPanel";
// Accent is initialized globally to persist selections across sessions.

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "Jalna First Sports Event",
    template: "%s | Jalna First Sports Event",
  },
  applicationName: "Jalna First Sports Event",
  description: "Sports registration, athlete entries, fixtures, results and organizer tools for Jalna First Sports Event.",
  icons: {
    icon: [
      { url: "/MyJalna.png", type: "image/png" },
    ],
    shortcut: "/MyJalna.png",
    apple: "/MyJalna.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        <ThemeProvider
          attribute="class"
          defaultTheme="dark"
          storageKey="my-jalna-theme"
          enableSystem={false}
          disableTransitionOnChange
        >
          <AccentInit />
          <LanguageProvider>{children}</LanguageProvider>
          <Toaster position="top-center" />
          {process.env.NEXT_PUBLIC_CARNIVAL_MOCK === "1" && <MockPanel />}
        </ThemeProvider>
      </body>
    </html>
  );
}
