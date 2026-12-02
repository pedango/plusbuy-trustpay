/** Matches the merchant catalogue's existing low-stock rule. */
export const LOW_STOCK_AT = 5;

export type StockLevel = "out" | "low" | "ok";

export function stockLevel(stock: number): StockLevel {
  if (stock <= 0) return "out";
  if (stock <= LOW_STOCK_AT) return "low";
  return "ok";
}

/**
 * Order lines keep their own name and price snapshot, but the product row is
 * still required by the order item. Referenced products are archived.
 */
export function removalForProduct(orderItemCount: number): "delete" | "archive" {
  return orderItemCount > 0 ? "archive" : "delete";
}
