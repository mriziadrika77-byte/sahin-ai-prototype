import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Sahin AI — Prototype Sandbox v1.0",
  description:
    "Autonomous Payment Verification & Sales Auto-Recap Agent untuk UMKM Indonesia",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className="h-full antialiased">
      <body className="min-h-full flex flex-col font-sans bg-[#F8FAFC] text-slate-900">
        {children}
      </body>
    </html>
  );
}
