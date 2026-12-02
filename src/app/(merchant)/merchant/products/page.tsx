import { prisma } from "@/lib/db";
import { ProductCatalogue } from "./ProductCatalogue";

export const dynamic = "force-dynamic";

export default async function MerchantProductsPage() {
  const products = await prisma.product.findMany({
    where: { archivedAt: null },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      description: true,
      priceMinor: true,
      colorHex: true,
      imageUrl: true,
      stock: true,
      active: true,
    },
  });

  return <ProductCatalogue products={products} />;
}
