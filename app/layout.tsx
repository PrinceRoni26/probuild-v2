import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Geist_Mono, Inter, Montserrat } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { FormValidation } from "@/components/app/FormValidation";
import "./globals.css";

// Inter for body text, tables and forms (even-width numbers for money columns).
const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
// Montserrat for headings — echoes the Prodisenyo wordmark.
const montserrat = Montserrat({ variable: "--font-montserrat", subsets: ["latin"], weight: ["500", "600", "700"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "ProBuild", template: "%s · ProBuild" },
  description: "Prodisenyo Builders Corp — project, estimate and purchasing system",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${montserrat.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full bg-background text-foreground">
        {children}
        <Toaster position="top-right" />
        <FormValidation />
      </body>
    </html>
  );
}
