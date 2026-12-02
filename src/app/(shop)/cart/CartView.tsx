"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, Lock, Minus, Plus, ShieldCheck, ShoppingBag, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { formatGhs } from "@/lib/money";
import { ProductMedia } from "@/components/shop/ProductMedia";

type CartItem = {
  productId: string;
  name: string;
  priceMinor: number;
  quantity: number;
  colorHex?: string;
  imageUrl?: string | null;
};

const CART_KEY = "pb_cart";

function readCart(): CartItem[] {
  const raw = localStorage.getItem(CART_KEY);
  return raw ? (JSON.parse(raw) as CartItem[]) : [];
}

export function CartView({ stockById }: { stockById: Record<string, number> }) {
  const router = useRouter();
  const [items, setItems] = useState<CartItem[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [summaryVisible, setSummaryVisible] = useState(false);
  const summaryPayRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setItems(readCart());
    setLoaded(true);
    const onStorage = (event: StorageEvent) => {
      if (event.key === CART_KEY) setItems(readCart());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const hasItems = items.length > 0;

  useEffect(() => {
    const node = summaryPayRef.current;
    if (!node) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry) setSummaryVisible(entry.isIntersecting);
    }, {
      rootMargin: "0px 0px -88px 0px",
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasItems]);

  const update = useCallback((fn: (cart: CartItem[]) => CartItem[]) => {
    const next = fn(readCart());
    localStorage.setItem(CART_KEY, JSON.stringify(next));
    window.dispatchEvent(new Event("pb-cart"));
    setItems(next);
  }, []);

  function setQuantity(productId: string, quantity: number) {
    update((cart) => cart.map((row) => (row.productId === productId ? { ...row, quantity } : row)));
  }

  function remove(item: CartItem) {
    const index = items.findIndex((row) => row.productId === item.productId);
    update((cart) => cart.filter((row) => row.productId !== item.productId));
    toast(`${item.name} removed from cart`, {
      action: {
        label: "Undo",
        onClick: () =>
          update((cart) => {
            if (cart.some((row) => row.productId === item.productId)) return cart;
            const next = [...cart];
            next.splice(Math.min(index, next.length), 0, item);
            return next;
          }),
      },
    });
  }

  const total = items.reduce((sum, item) => sum + item.priceMinor * item.quantity, 0);
  const count = items.reduce((sum, item) => sum + item.quantity, 0);
  const blocked = items.some((item) => item.quantity > (stockById[item.productId] ?? 0));

  async function checkout() {
    setBusy(true);
    try {
      const res = await fetch("/api/shop/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: items.map((item) => ({ productId: item.productId, quantity: item.quantity })),
        }),
      });
      const body = (await res.json()) as { error?: string; data?: { checkoutUrl: string } };
      if (!res.ok || !body.data) {
        toast.error(body.error ?? "Checkout failed");
        if (res.status === 401) router.push("/login?next=/cart");
        return;
      }
      localStorage.removeItem(CART_KEY);
      window.location.href = body.data.checkoutUrl;
    } finally {
      setBusy(false);
    }
  }

  const payDisabled = busy || items.length === 0 || blocked;
  const payLabel = busy ? (
    <>
      <Loader2 className="cart-spin" aria-hidden /> Starting checkout…
    </>
  ) : (
    <>
      <Lock aria-hidden /> Pay with OB Pay
    </>
  );

  return (
    <div className={items.length > 0 ? "cart has-bar" : "cart"}>
      <div className="shop-head">
        <div>
          <h1 className="shop-title">Cart</h1>
          <p className="shop-meta">
            {!loaded ? (
              "Loading your cart…"
            ) : count === 0 ? (
              "Your cart is empty"
            ) : (
              <>
                <strong>{count}</strong> {count === 1 ? "item" : "items"} · Secure escrow checkout with OB Pay
              </>
            )}
          </p>
        </div>
        {items.length > 0 ? (
          <Link href="/products" className="shop-btn">
            Continue shopping
          </Link>
        ) : null}
      </div>

      {!loaded ? null : items.length === 0 ? (
        <div className="shop-empty cart-empty">
          <ShoppingBag aria-hidden />
          <div>
            <p className="cart-empty-title">Your cart is empty</p>
            <p>Browse the catalogue and add something you like.</p>
          </div>
          <Link href="/products" className="shop-btn shop-btn-primary">
            Browse products
          </Link>
        </div>
      ) : (
        <div className="cart-layout">
          <section className="cart-panel" aria-label="Cart items">
            <ul className="cart-items">
              {items.map((item) => {
                const stock = stockById[item.productId];
                const available = stock ?? 0;
                const over = item.quantity > available;
                return (
                  <li key={item.productId} className="cart-item">
                    <Link href={`/products/${item.productId}`} className="cart-item-media" tabIndex={-1}>
                      <ProductMedia
                        imageUrl={item.imageUrl}
                        colorHex={item.colorHex ?? "#CBD5E1"}
                        name={item.name}
                        fit="contain"
                        className="h-full w-full"
                      />
                    </Link>

                    <div className="cart-item-info">
                      <Link href={`/products/${item.productId}`} className="cart-item-name" title={item.name}>
                        {item.name}
                      </Link>
                      <p className="cart-item-unit">{formatGhs(item.priceMinor)} each</p>
                      {stock === undefined ? (
                        <p className="cart-item-note is-error">No longer available. Remove it to check out.</p>
                      ) : over ? (
                        <p className="cart-item-note is-error">
                          {available === 0 ? "Out of stock." : `Only ${available} in stock.`} Reduce the quantity to
                          check out.
                        </p>
                      ) : item.quantity === available ? (
                        <p className="cart-item-note">Only {available} in stock</p>
                      ) : null}
                      <button type="button" className="cart-item-remove" onClick={() => remove(item)}>
                        <Trash2 aria-hidden /> Remove
                        <span className="sr-only"> {item.name}</span>
                      </button>
                    </div>

                    <div className="cart-stepper" role="group" aria-label={`Quantity for ${item.name}`}>
                      <button
                        type="button"
                        aria-label={`Decrease quantity of ${item.name}`}
                        disabled={item.quantity <= 1}
                        onClick={() => setQuantity(item.productId, item.quantity - 1)}
                      >
                        <Minus aria-hidden />
                      </button>
                      <output aria-live="polite" aria-label={`Quantity ${item.quantity}`}>
                        {item.quantity}
                      </output>
                      <button
                        type="button"
                        aria-label={`Increase quantity of ${item.name}`}
                        disabled={item.quantity >= available}
                        onClick={() => setQuantity(item.productId, item.quantity + 1)}
                      >
                        <Plus aria-hidden />
                      </button>
                    </div>

                    <p className="cart-item-total">{formatGhs(item.priceMinor * item.quantity)}</p>
                  </li>
                );
              })}
            </ul>
          </section>

          <aside className="cart-aside">
            <div className="cart-summary">
              <h2 className="cart-summary-title">Order summary</h2>
              <dl className="cart-summary-rows">
                <div>
                  <dt>
                    Subtotal · {count} {count === 1 ? "item" : "items"}
                  </dt>
                  <dd>{formatGhs(total)}</dd>
                </div>
                <div className="cart-summary-total">
                  <dt>Total</dt>
                  <dd>{formatGhs(total)}</dd>
                </div>
              </dl>
              <button
                ref={summaryPayRef}
                type="button"
                className="cart-pay"
                disabled={payDisabled}
                onClick={checkout}
              >
                {payLabel}
              </button>
              {blocked ? (
                <p className="cart-summary-hint">Update the highlighted items to continue.</p>
              ) : null}
            </div>

            <div className="cart-escrow">
              <ShieldCheck aria-hidden />
              <div>
                <p className="cart-escrow-title">Protected by escrow</p>
                <p>
                  OB Pay holds your payment securely. The merchant is paid once you confirm your item has arrived,
                  or automatically when the protection period ends.
                </p>
              </div>
            </div>
          </aside>
        </div>
      )}

      {items.length > 0 ? (
        <div className={summaryVisible ? "cart-bar is-hidden" : "cart-bar"} aria-hidden={summaryVisible}>
          <div className="cart-bar-total">
            <span>Total</span>
            <strong>{formatGhs(total)}</strong>
          </div>
          <button
            type="button"
            className="cart-pay"
            disabled={payDisabled}
            onClick={checkout}
            tabIndex={summaryVisible ? -1 : 0}
          >
            {payLabel}
          </button>
        </div>
      ) : null}
    </div>
  );
}
