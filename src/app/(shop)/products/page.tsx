import Link from "next/link";
import { Search } from "lucide-react";
import { prisma } from "@/lib/db";
import { ProductCard } from "@/components/shop/ProductCard";

export const dynamic = "force-dynamic";

export default async function ProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q } = await searchParams;
  const query = q?.trim() ?? "";
  const products = await prisma.product.findMany({
    where: {
      active: true,
      ...(query ? { name: { contains: query, mode: "insensitive" } } : {}),
    },
    orderBy: { name: "asc" },
  });

  return (
    <div>
      <div className="shop-head">
        <div>
          <h1 className="shop-title">Products</h1>
          <p className="shop-meta">
            {query ? (
              <>
                {products.length} match{products.length === 1 ? "" : "es"} for “{query}” ·{" "}
                <Link href="/products">Clear search</Link>
              </>
            ) : (
              `${products.length} listed · Escrow-protected checkout via OB Pay`
            )}
          </p>
        </div>
        <form action="/products" className="plp-search" role="search">
          <Search aria-hidden />
          <input
            name="q"
            type="search"
            defaultValue={query}
            placeholder="Search products"
            aria-label="Search products"
          />
        </form>
      </div>

      {products.length === 0 ? (
        <p className="shop-empty">
          {query ? `No products match “${query}”.` : "No products yet. Seed the database to load the demo catalog."}
        </p>
      ) : (
        <div className="product-grid">
          {products.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      )}
    </div>
  );
}
