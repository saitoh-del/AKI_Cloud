import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "AI営業マン",
  description: "営業担当を支える社内向け AI アシスタント",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ja" className="h-full antialiased">
      <body className="h-full flex flex-col">
        <header className="border-b border-neutral-200 bg-white">
          <nav className="mx-auto flex max-w-5xl items-center gap-6 px-4 py-3">
            <Link href="/" className="text-lg font-bold text-accent">
              AI営業マン
            </Link>
            <Link href="/" className="text-sm text-neutral-700 hover:text-accent">
              相談する
            </Link>
            <Link href="/documents" className="text-sm text-neutral-700 hover:text-accent">
              社内資料
            </Link>
          </nav>
        </header>
        <main className="flex-1 min-h-0">{children}</main>
      </body>
    </html>
  );
}
