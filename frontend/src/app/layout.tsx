import type { Metadata } from "next";
import "./globals.css";
import { AppShell } from "@/components/Navbar";

export const metadata: Metadata = {
  title: "SignalPulse | Research & Opportunity Intelligence",
  description: "Automated consulting & regulatory intelligence platform",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-[#090b10] text-slate-100 antialiased">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
