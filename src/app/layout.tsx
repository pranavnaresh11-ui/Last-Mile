import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Last Mile",
  description:
    "Checks that the life-saving instruction survives translation, inside phone-alert limits, and publishes how often its own checks miss.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col font-sans">{children}</body>
    </html>
  );
}
