import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Auto-pipelining with Upstash Redis",
  description: "Commands sent at the same time share one HTTP request",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="bg-neutral-50 font-sans text-neutral-900 antialiased dark:bg-neutral-950 dark:text-neutral-100">
        {children}
      </body>
    </html>
  );
}
