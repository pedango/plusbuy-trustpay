import { describe, expect, it } from "vitest";
import { LOW_STOCK_AT, removalForProduct, stockLevel } from "@/modules/shop/domain/catalogue";

describe("product catalogue", () => {
  it("keeps the existing low-stock threshold of 5", () => {
    expect(LOW_STOCK_AT).toBe(5);
    expect(stockLevel(0)).toBe("out");
    expect(stockLevel(1)).toBe("low");
    expect(stockLevel(5)).toBe("low");
    expect(stockLevel(6)).toBe("ok");
  });

  it("deletes only products with no order lines", () => {
    expect(removalForProduct(0)).toBe("delete");
    expect(removalForProduct(1)).toBe("archive");
  });
});
