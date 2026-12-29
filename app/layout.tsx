import type { Metadata } from "next";
import {
  Commissioner,
  Mona_Sans,
  Noto_Sans_Devanagari,
  Noto_Sans_Gujarati,
  Noto_Sans_Kannada,
  Source_Code_Pro,
} from "next/font/google";
import { ServiceWorkerRegister } from "@/components/offline/sw-register";
import { AuthSessionSync } from "@/components/features/auth/auth-session-sync";
import "./globals.css";

const monaSans = Mona_Sans({
  variable: "--font-mona-sans",
  subsets: ["latin"],
  display: "swap",
});

const commissioner = Commissioner({
  variable: "--font-commissioner",
  subsets: ["latin"],
  display: "swap",
});

const sourceCodePro = Source_Code_Pro({
  variable: "--font-source-code-pro",
  subsets: ["latin"],
  display: "swap",
});

const notoDevanagari = Noto_Sans_Devanagari({
  variable: "--font-noto-devanagari",
  subsets: ["devanagari"],
  display: "swap",
});

const notoGujarati = Noto_Sans_Gujarati({
  variable: "--font-noto-gujarati",
  subsets: ["gujarati"],
  display: "swap",
});

const notoKannada = Noto_Sans_Kannada({
  variable: "--font-noto-kannada",
  subsets: ["kannada"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "ArthAI",
  description: "Multilingual visual learning studio for Computer Engineering students.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${monaSans.variable} ${commissioner.variable} ${sourceCodePro.variable} ${notoDevanagari.variable} ${notoGujarati.variable} ${notoKannada.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-surface font-sans text-ink flex flex-col">
        <ServiceWorkerRegister />
        <AuthSessionSync />
        {children}
      </body>
    </html>
  );
}
