import type { Metadata } from "next";
import { EB_Garamond, Public_Sans } from "next/font/google";
import Toaster from "@/components/Toast";
import "./globals.css";

const publicSans = Public_Sans({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const garamond = EB_Garamond({
  variable: "--font-serif",
  subsets: ["latin"],
  style: ["normal", "italic"],
});

export const metadata: Metadata = {
  title: "Proofread",
  description: "Share your Substack drafts for suggestions and comments, then sync the edits back.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${publicSans.variable} ${garamond.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col bg-[#FAF6EB] text-[#232019]">
        {children}
        <Toaster />
      </body>
    </html>
  );
}
