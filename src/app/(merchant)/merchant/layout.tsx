import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { SignOutButton } from "@/components/shop/SignOutButton";
import { getSession } from "@/lib/session";
import { MerchantNav } from "./MerchantNav";

export const dynamic = "force-dynamic";

export default async function MerchantLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();

  return (
    <div className="merchant-shell">
      <aside className="merchant-side">
        <div className="merchant-brand">
          <Link href="/merchant" aria-label="Merchant overview" className="merchant-logo">
            <BrandLogo brand="plusbuy" size="sm" />
          </Link>
          <p className="merchant-powered">
            Powered by <BrandLogo brand="trustpay" size="sm" />
          </p>
        </div>

        {session ? (
          <div className="merchant-store">
            <p className="merchant-store-name">{session.name}</p>
            <p className="merchant-store-email">{session.email}</p>
          </div>
        ) : null}

        <MerchantNav />

        <div className="merchant-side-foot">
          <Link href="/products" className="merchant-storefront" title="View storefront">
            <ExternalLink aria-hidden />
            <span>View storefront</span>
          </Link>
          <SignOutButton className="merchant-signout" icon />
        </div>
      </aside>
      <div className="merchant-main">{children}</div>
    </div>
  );
}
