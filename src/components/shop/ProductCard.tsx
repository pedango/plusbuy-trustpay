import Link from "next/link";
import { formatGhs } from "@/lib/money";
import { AddToCartButton } from "@/components/shop/AddToCartButton";
import { ProductMedia } from "@/components/shop/ProductMedia";

export type ProductCardData = {
  id: string;
  name: string;
  priceMinor: number;
  stock: number;
  colorHex: string;
  imageUrl?: string | null;
};

export function ProductCard({ product }: { product: ProductCardData }) {
  const inStock = product.stock > 0;

  return (
    <article className="product-card">
      <Link href={`/products/${product.id}`} className="product-card-link">
        <span className="product-card-media">
          <ProductMedia
            imageUrl={product.imageUrl}
            colorHex={product.colorHex}
            name={product.name}
            fit="contain"
            placeholderLabel
            className="h-full w-full"
          />
        </span>
        <h2 className="product-card-name" title={product.name}>
          {product.name}
        </h2>
      </Link>
      <p className={inStock ? "product-card-stock" : "product-card-stock is-out"}>
        {inStock ? `${product.stock} in stock` : "Out of stock"}
      </p>
      <p className="product-card-price">{formatGhs(product.priceMinor)}</p>
      <AddToCartButton
        wide
        productId={product.id}
        name={product.name}
        priceMinor={product.priceMinor}
        colorHex={product.colorHex}
        imageUrl={product.imageUrl}
        stock={product.stock}
      />
    </article>
  );
}
