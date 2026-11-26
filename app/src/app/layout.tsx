import type { Metadata, Viewport } from "next";
import { Alfa_Slab_One, Bricolage_Grotesque, Doto } from "next/font/google";
import { Nav } from "@/components/Nav";
import { CoatFilters } from "@/components/Portrait";
import { ChainProvider } from "@/lib/wallet";
import "./globals.css";

const alfa = Alfa_Slab_One({ weight: "400", subsets: ["latin"], variable: "--font-alfa" });
const bricolage = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-bricolage" });
const doto = Doto({ subsets: ["latin"], variable: "--font-doto" });

export const metadata: Metadata = {
  metadataBase: new URL("https://quantlings.vercel.app"),
  title: "Quantlings: breed a trader, race it on the live market",
  description:
    "Creatures whose DNA is a trading strategy, racing on a live price feed inside a MagicBlock Ephemeral Rollup on Solana.",
  openGraph: {
    title: "Quantlings",
    description: "Breed a trader. Race it on the live market.",
    images: ["/art/og.jpg"],
  },
};

export const viewport: Viewport = { themeColor: "#0e3b2b" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${alfa.variable} ${bricolage.variable} ${doto.variable}`}>
      <body className="flex min-h-dvh flex-col">
        <CoatFilters />
        <ChainProvider>
          <Nav />
          <main className="flex-1">{children}</main>
          <footer className="border-t border-hedge px-4 py-6 text-sm text-chalk">
            <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-2">
              <p>Runs on Solana devnet with MagicBlock Ephemeral Rollups. Devnet SOL has no value.</p>
              <a
                className="link"
                href="https://explorer.solana.com/address/Lpv4K8Yb6EqKd5dFqF6dwnbNvGSqiceqPLLe3NYDc45?cluster=devnet"
                target="_blank"
                rel="noreferrer"
              >
                View the program
              </a>
            </div>
          </footer>
        </ChainProvider>
      </body>
    </html>
  );
}
