import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/components/theme";
import { RoleProvider } from "@/contexts/RoleContext";
import UploadSweep from "@/components/UploadSweep";
import { Analytics } from '@vercel/analytics/next';

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Rhino Origin - Sistema de Formatos de Origen",
  description: "Sistema de generación de órdenes para la fabricación de vidrio automotriz",
};

// Zoom stays available (WCAG 1.4.4). Fields don't trigger iOS focus zoom
// because they are 16px on touch screens (globals.css).
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" className="dark">
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        <ThemeProvider>
          <RoleProvider>
            {children}
            <UploadSweep />
          </RoleProvider>
        </ThemeProvider>
        <Analytics />
      </body>
    </html>
  );
}
