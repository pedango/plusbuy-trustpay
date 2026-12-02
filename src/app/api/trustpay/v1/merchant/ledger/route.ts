import { z } from "zod";
import { getTrustPayContext } from "@/modules/trustpay/runtime";
import { TrustPayError } from "@/modules/trustpay/domain/errors";
import { listLedger } from "@/modules/trustpay/services/balances.service";
import { jsonError, jsonOk, requestIdFrom, requireMerchant } from "../../_lib/http";

const Query = z
  .object({
    limit: z.coerce.number().int().positive().max(500).optional(),
    cursor: z.string().datetime().optional(),
    from: z.string().datetime().optional(),
    to: z.string().datetime().optional(),
    direction: z.enum(["debit", "credit"]).optional(),
    q: z.string().trim().max(80).optional(),
  })
  .strict();

export async function GET(request: Request) {
  const requestId = requestIdFrom(request);
  try {
    const ctx = getTrustPayContext();
    const merchant = await requireMerchant(request, ctx);
    const url = new URL(request.url);
    const parsed = Query.safeParse({
      limit: url.searchParams.get("limit") ?? undefined,
      cursor: url.searchParams.get("cursor") ?? undefined,
      from: url.searchParams.get("from") ?? undefined,
      to: url.searchParams.get("to") ?? undefined,
      direction: url.searchParams.get("direction") ?? undefined,
      q: url.searchParams.get("q") ?? undefined,
    });
    if (!parsed.success) {
      throw new TrustPayError("validation_error", "Invalid ledger query");
    }
    const data = await listLedger(ctx, merchant.id, {
      limit: parsed.data.limit,
      cursor: parsed.data.cursor,
      from: parsed.data.from ? new Date(parsed.data.from) : undefined,
      to: parsed.data.to ? new Date(parsed.data.to) : undefined,
      direction: parsed.data.direction,
      q: parsed.data.q,
    });
    return jsonOk(requestId, data);
  } catch (error) {
    return jsonError(requestId, error);
  }
}
