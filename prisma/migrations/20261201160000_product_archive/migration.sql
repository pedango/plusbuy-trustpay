-- Soft archive for products that historical orders still reference.
ALTER TABLE "Product" ADD COLUMN "archivedAt" TIMESTAMP(3);
