import "./globals.css";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Providers } from "./providers";

export const metadata: Metadata = {
  title: "Garboard · ENSv2 Reactive Auto-Renewal",
  description:
    "On-chain ENSv2 auto-renewal on Ethereum Sepolia triggered by Reactive Network Cron1000 ticks within owner-defined spend caps.",
};

export default function RootLayout({ children }: { readonly children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
