import Link from "next/link";

import { CartClinicWordmark } from "@/components/store-score/cart-clinic-wordmark";

const navLinkClass =
  "text-sm text-muted-foreground transition-colors hover:text-foreground";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-50 border-b border-border bg-muted/30 shadow-sm backdrop-blur-md">
      <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link
          href="/"
          className="font-heading text-sm font-semibold tracking-tight text-foreground transition-opacity hover:opacity-90"
        >
          <CartClinicWordmark />
        </Link>
        <nav className="flex items-center gap-6">
          <Link href="/" className={navLinkClass}>
            Audit
          </Link>
          <Link href="/dashboard" className={navLinkClass}>
            Dashboard
          </Link>
        </nav>
      </div>
    </header>
  );
}
