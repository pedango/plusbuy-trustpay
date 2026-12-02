"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, ClipboardList, LayoutDashboard, Package, Wallet } from "lucide-react";

const links = [
  { href: "/merchant", label: "Overview", icon: LayoutDashboard, exact: true },
  { href: "/merchant/orders", label: "Orders", icon: ClipboardList },
  { href: "/merchant/ledger", label: "Ledger", icon: BookOpen },
  { href: "/merchant/payouts", label: "Payouts", icon: Wallet },
  { href: "/merchant/products", label: "Products", icon: Package },
];

export function MerchantNav() {
  const pathname = usePathname();

  return (
    <nav className="merchant-nav" aria-label="Merchant">
      {links.map((link) => {
        const active = link.exact ? pathname === link.href : pathname.startsWith(link.href);
        const Icon = link.icon;
        return (
          <Link
            key={link.href}
            href={link.href}
            className="merchant-nav-link"
            aria-current={active ? "page" : undefined}
            title={link.label}
          >
            <Icon aria-hidden />
            <span>{link.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
