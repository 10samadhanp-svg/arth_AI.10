import type { Metadata } from "next";
import {
  Anek_Devanagari,
  Anek_Gujarati,
  Anek_Kannada,
  Anek_Latin,
  Source_Code_Pro,
} from "next/font/google";
import { ServiceWorkerRegister } from "@/components/offline/sw-register";
import { AuthSessionSync } from "@/components/features/auth/auth-session-sync";
import "./globals.css";

const anekLatin = Anek_Latin({
  variable: "--font-anek-latin",
  subsets: ["latin"],
  display: "swap",
});

const anekDevanagari = Anek_Devanagari({
  variable: "--font-anek-devanagari",
  subsets: ["devanagari"],
  display: "swap",
});

const anekGujarati = Anek_Gujarati({
  variable: "--font-anek-gujarati",
  subsets: ["gujarati"],
  display: "swap",
});

const anekKannada = Anek_Kannada({
  variable: "--font-anek-kannada",
  subsets: ["kannada"],
  display: "swap",
});

const sourceCodePro = Source_Code_Pro({
  variable: "--font-source-code-pro",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "ArthAI",
  description: "Multilingual visual learning studio for Computer Engineering learners (18+).",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${anekLatin.variable} ${anekDevanagari.variable} ${anekGujarati.variable} ${anekKannada.variable} ${sourceCodePro.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-surface font-sans text-ink flex flex-col">
        <ServiceWorkerRegister />
        <AuthSessionSync />
        {children}
      </body>
    </html>
  );
}
