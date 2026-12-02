import Link from "next/link";
import { ArrowRight, ArrowUp, Mail, MapPin, Phone } from "lucide-react";
import { prisma } from "@/lib/db";
import { formatGhs } from "@/lib/money";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { AddToCartButton } from "@/components/shop/AddToCartButton";
import { LandingHeader } from "@/components/shop/LandingHeader";
import { ProductMedia } from "@/components/shop/ProductMedia";

export const dynamic = "force-dynamic";

const steps = [
  {
    title: "Pay with OB Pay",
    body: "Your payment goes into OB Pay escrow, not straight to the seller.",
  },
  {
    title: "Seller confirms",
    body: "The seller sees your payment held in escrow, then hands the item to a rider.",
  },
  {
    title: "Track every step",
    body: "Follow your order from payment to delivery on your order page.",
  },
  {
    title: "Confirm and release",
    body: "Click Item received when it arrives. Only then is the seller paid.",
  },
];

const faqs = [
  {
    q: "When does the seller get paid?",
    a: "After you click Item received. Until then OB Pay holds the payment.",
  },
  {
    q: "Does the seller ship the item?",
    a: "The item is already in the shop. When an order comes in, the seller hands it to a rider.",
  },
  {
    q: "Is the payment prompt on my SIM?",
    a: "In this demo the prompt stays in the browser. No real money leaves the number you type.",
  },
];

export default async function HomePage() {
  const products = await prisma.product.findMany({
    where: { active: true },
    orderBy: { createdAt: "desc" },
    take: 4,
    select: {
      id: true,
      name: true,
      priceMinor: true,
      imageUrl: true,
      colorHex: true,
    },
  });

  return (
    <div className="store" id="top">
      <LandingHeader />

      <main>
        <section className="store-hero" aria-labelledby="hero-title">
          <div className="store-container">
            <div className="store-hero-copy">
              <p className="store-eyebrow">The PlusBuy experience</p>
              <h1 id="hero-title">
                <span>Shop Smart.</span>
                <span className="store-hero-accent">Pay Safe.</span>
              </h1>
              <p className="store-hero-lead">Discover quality products and enjoy secure payments with PlusBuy.</p>
              <Link href="/products" className="store-btn store-btn-primary">
                Start Shopping <ArrowRight aria-hidden />
              </Link>
            </div>
          </div>
        </section>

        <section className="store-section" aria-labelledby="featured-title">
          <div className="store-container">
            <div className="store-section-head">
              <h2 id="featured-title">Featured products</h2>
              <Link href="/products" className="store-link">
                View all <ArrowRight aria-hidden />
              </Link>
            </div>

            {products.length === 0 ? (
              <p className="store-empty">Products from the shop will show here.</p>
            ) : (
              <ul className="store-products">
                {products.map((product) => (
                  <li key={product.id} className="store-product">
                    <Link href={`/products/${product.id}`} className="store-product-link">
                      <span className="store-product-media">
                        <ProductMedia
                          imageUrl={product.imageUrl}
                          colorHex={product.colorHex}
                          name={product.name}
                          className="h-full w-full"
                        />
                      </span>
                      <span className="store-product-name">{product.name}</span>
                    </Link>
                    <p className="store-product-price">{formatGhs(product.priceMinor)}</p>
                    <AddToCartButton
                      pill
                      productId={product.id}
                      name={product.name}
                      priceMinor={product.priceMinor}
                      colorHex={product.colorHex}
                      imageUrl={product.imageUrl}
                    />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        <section id="how-it-works" className="store-section store-section-muted" aria-labelledby="how-title">
          <div className="store-container">
            <div className="store-section-head">
              <div>
                <h2 id="how-title">How buyer protection works</h2>
                <p className="store-section-lead">
                  PlusBuy sells items already in stock at the seller&apos;s shop. OB Pay holds your payment and
                  releases it to the seller only after you confirm delivery.
                </p>
              </div>
              <div className="store-powered">
                <span>Payments secured by</span>
                <BrandLogo brand="trustpay" size="md" />
              </div>
            </div>

            <ol className="store-steps">
              {steps.map((step, index) => (
                <li key={step.title}>
                  <span className="store-step-number" aria-hidden>
                    {index + 1}
                  </span>
                  <h3>{step.title}</h3>
                  <p>{step.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="faqs" className="store-section" aria-labelledby="faq-title">
          <div className="store-container store-faq">
            <div>
              <h2 id="faq-title">Frequently asked questions</h2>
              <p className="store-section-lead">
                Still need help? <a href="#contact">Contact the shop</a>.
              </p>
            </div>
            <div className="store-faq-list">
              {faqs.map((item) => (
                <details key={item.q}>
                  <summary>{item.q}</summary>
                  <p>{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="store-footer">
        <div className="store-container store-footer-main">
          <div className="store-footer-brand">
            <Link href="/#top" className="store-footer-logo" aria-label="PlusBuy home">
              <BrandLogo brand="plusbuy" size="md" />
            </Link>
            <p>Escrow-protected shopping, powered by OB Pay.</p>
          </div>

          <nav className="store-footer-nav" aria-label="Footer">
            <div>
              <h2>Shop</h2>
              <ul>
                <li>
                  <Link href="/products">All products</Link>
                </li>
                <li>
                  <Link href="/cart">Cart</Link>
                </li>
                <li>
                  <Link href="/orders">My orders</Link>
                </li>
              </ul>
            </div>
            <div>
              <h2>Help</h2>
              <ul>
                <li>
                  <a href="#how-it-works">How it works</a>
                </li>
                <li>
                  <a href="#faqs">FAQs</a>
                </li>
              </ul>
            </div>
          </nav>

          <div id="contact" className="store-footer-contact">
            <h2>Contact</h2>
            <ul>
              <li>
                <Mail aria-hidden />
                <a href="mailto:hello@plusbuy.demo">hello@plusbuy.demo</a>
              </li>
              <li>
                <Phone aria-hidden />
                <a href="tel:+233245550180">+233 24 555 0180</a>
              </li>
              <li>
                <MapPin aria-hidden />
                <span>12 Independence Avenue, Accra</span>
              </li>
            </ul>
          </div>
        </div>

        <div className="store-container store-footer-bottom">
          <p>© {new Date().getFullYear()} PlusBuy · Accra, Ghana</p>
          <a href="#top">
            Back to top <ArrowUp aria-hidden />
          </a>
        </div>
      </footer>
    </div>
  );
}
