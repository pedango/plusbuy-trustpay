"use client";

import Link from "next/link";
import { ShopNavLink } from "@/components/shop/ShopNavLink";
import { SignOutButton } from "@/components/shop/SignOutButton";

type SessionUser = { name: string; role: string };

export function SessionMenu({ initial }: { initial: SessionUser | null }) {
  const user = initial;

  if (!user) {
    return (
      <Link href="/login" className="shop-signin">
        Sign in
      </Link>
    );
  }

  return (
    <>
      <ShopNavLink href="/orders">Orders</ShopNavLink>
      {user.role === "MERCHANT" ? <ShopNavLink href="/merchant">Merchant</ShopNavLink> : null}
      {user.role === "TRUSTPAY_ADMIN" ? <ShopNavLink href="/trustpay/admin">OB Pay</ShopNavLink> : null}
      <span className="shop-account">
        <span className="shop-user">
          <span className="shop-avatar" aria-hidden>
            {user.name.trim().charAt(0).toUpperCase()}
          </span>
          <span className="shop-user-name">{user.name}</span>
        </span>
        <SignOutButton className="shop-signout" />
      </span>
    </>
  );
}
