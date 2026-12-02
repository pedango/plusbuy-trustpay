import { prisma } from "@/lib/db";
import { CartView } from "./CartView";

export const dynamic = "force-dynamic";

export default async function CartPage() {
  const products = await prisma.product.findMany({
    where: { active: true },
    select: { id: true, stock: true },
  });
  const stockById = Object.fromEntries(products.map((p) => [p.id, p.stock]));

  return <CartView stockById={stockById} />;
}
