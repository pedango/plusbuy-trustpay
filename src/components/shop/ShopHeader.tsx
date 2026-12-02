import Link from "next/link";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { SessionMenu } from "@/components/shop/SessionMenu";
import { ShopNavLink } from "@/components/shop/ShopNavLink";
import { getSession } from "@/lib/session";

export async function ShopHeader() {
  const session = await getSession();
  return (
    <header className="shop-header">
      <div className="container-page shop-header-inner">
        <div className="shop-brand">
          <Link href="/" aria-label="PlusBuy home" className="shop-logo">
            <BrandLogo brand="plusbuy" size="md" />
          </Link>
          <p className="shop-tagline">Escrow-protected shopping</p>
        </div>
        <nav className="shop-nav" aria-label="Primary">
          <ShopNavLink href="/products">Shop</ShopNavLink>
          <ShopNavLink href="/cart">Cart</ShopNavLink>
          <SessionMenu initial={session ? { name: session.name, role: session.role } : null} />
        </nav>
      </div>
    </header>
  );
}
