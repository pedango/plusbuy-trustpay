import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { assertSameOrigin, authErrorResponse, requireMerchant } from "@/lib/authz";
import { requireSession } from "@/lib/session";
import { removalForProduct } from "@/modules/shop/domain/catalogue";

const ImageUrl = z
  .string()
  .max(700_000)
  .refine(
    (value) =>
      value.startsWith("data:image/jpeg;base64,") ||
      value.startsWith("data:image/png;base64,") ||
      value.startsWith("data:image/webp;base64,"),
    "Upload a JPEG, PNG, or WebP image",
  );

const PriceGhs = z
  .number()
  .positive()
  .max(50_000)
  .refine((value) => Math.abs(value * 100 - Math.round(value * 100)) < 1e-6, "Use at most two decimal places");

const PatchBody = z
  .object({
    id: z.string().min(1),
    name: z.string().trim().min(2).max(80).optional(),
    description: z.string().trim().min(3).max(500).optional(),
    priceGhs: PriceGhs.optional(),
    colorHex: z
      .string()
      .regex(/^#[0-9A-Fa-f]{6}$/)
      .optional(),
    stock: z.number().int().min(0).max(100_000).optional(),
    active: z.boolean().optional(),
    imageUrl: ImageUrl.optional(),
  })
  .strict()
  .refine(
    (input) =>
      input.name !== undefined ||
      input.description !== undefined ||
      input.priceGhs !== undefined ||
      input.colorHex !== undefined ||
      input.stock !== undefined ||
      input.active !== undefined ||
      input.imageUrl !== undefined,
    "Nothing to update",
  );

const CreateBody = z
  .object({
    name: z.string().trim().min(2).max(80),
    description: z.string().trim().min(3).max(500),
    priceGhs: PriceGhs,
    colorHex: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
    stock: z.number().int().min(0).max(100_000),
    imageUrl: ImageUrl,
  })
  .strict();

const DeleteBody = z.object({ id: z.string().min(1) }).strict();

function errorMessage(error: unknown, fallback: string): string {
  if (error instanceof z.ZodError) return error.issues[0]?.message ?? fallback;
  if (error instanceof Error && error.message && !error.message.startsWith("[")) return error.message;
  return fallback;
}

function isForeignKey(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003";
}

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const session = await requireSession();
    requireMerchant(session);
    const input = CreateBody.parse(await request.json());
    const product = await prisma.product.create({
      data: {
        name: input.name,
        description: input.description,
        priceMinor: Math.round(input.priceGhs * 100),
        colorHex: input.colorHex,
        imageUrl: input.imageUrl,
        stock: input.stock,
        active: true,
      },
    });
    return Response.json(
      {
        data: {
          id: product.id,
          name: product.name,
          description: product.description,
          priceMinor: product.priceMinor,
          colorHex: product.colorHex,
          imageUrl: product.imageUrl,
          stock: product.stock,
          active: product.active,
        },
      },
      { status: 201 },
    );
  } catch (error) {
    const auth = authErrorResponse(error);
    if (auth) return auth;
    return Response.json({ error: errorMessage(error, "Could not create product") }, { status: 422 });
  }
}

export async function PATCH(request: Request) {
  try {
    assertSameOrigin(request);
    const session = await requireSession();
    requireMerchant(session);
    const input = PatchBody.parse(await request.json());
    const existing = await prisma.product.findUnique({ where: { id: input.id } });
    if (!existing || existing.archivedAt) {
      return Response.json({ error: "This product is no longer in your catalogue" }, { status: 404 });
    }
    const product = await prisma.product.update({
      where: { id: input.id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.priceGhs !== undefined ? { priceMinor: Math.round(input.priceGhs * 100) } : {}),
        ...(input.colorHex !== undefined ? { colorHex: input.colorHex } : {}),
        ...(input.stock !== undefined ? { stock: input.stock } : {}),
        ...(input.active !== undefined ? { active: input.active } : {}),
        ...(input.imageUrl ? { imageUrl: input.imageUrl } : {}),
      },
    });
    return Response.json({
      data: {
        id: product.id,
        name: product.name,
        description: product.description,
        priceMinor: product.priceMinor,
        colorHex: product.colorHex,
        stock: product.stock,
        active: product.active,
      },
    });
  } catch (error) {
    const auth = authErrorResponse(error);
    if (auth) return auth;
    return Response.json({ error: errorMessage(error, "Could not update product") }, { status: 422 });
  }
}

export async function DELETE(request: Request) {
  try {
    assertSameOrigin(request);
    const session = await requireSession();
    requireMerchant(session);
    const input = DeleteBody.parse(await request.json());
    const existing = await prisma.product.findUnique({
      where: { id: input.id },
      include: { _count: { select: { items: true } } },
    });
    if (!existing) {
      return Response.json({ error: "Product not found" }, { status: 404 });
    }
    if (existing.archivedAt) {
      return Response.json({ data: { id: existing.id, removed: "archive" as const } });
    }

    const plan = removalForProduct(existing._count.items);
    if (plan === "delete") {
      try {
        await prisma.product.delete({ where: { id: existing.id } });
        return Response.json({ data: { id: existing.id, removed: "delete" as const } });
      } catch (error) {
        if (!isForeignKey(error)) throw error;
      }
    }

    await prisma.product.update({
      where: { id: existing.id },
      data: { active: false, archivedAt: new Date() },
    });
    return Response.json({ data: { id: existing.id, removed: "archive" as const } });
  } catch (error) {
    const auth = authErrorResponse(error);
    if (auth) return auth;
    return Response.json({ error: errorMessage(error, "Could not delete product") }, { status: 422 });
  }
}
