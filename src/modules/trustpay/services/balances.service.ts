import type { TrustPayContext } from "@/modules/trustpay/context";
import { buildStatement, filterStatement, type StatementTxnType } from "@/modules/trustpay/domain/statement";

export type MerchantBalance = {
  escrowMinor: number;
  availableMinor: number;
  withdrawnMinor: number;
  feesPaidMinor: number;
  pendingEscrowCount: number;
  currency: "GHS";
};

async function sumAccount(
  ctx: TrustPayContext,
  merchantId: string,
  account: "ESCROW" | "MERCHANT_AVAILABLE" | "MERCHANT_WITHDRAWN" | "TRUSTPAY_REVENUE",
): Promise<number> {
  const agg = await ctx.db.tpLedgerEntry.aggregate({
    where: { merchantId, account },
    _sum: { amountMinor: true },
  });
  return agg._sum.amountMinor ?? 0;
}

/** Derive merchant balances from the immutable ledger. */
export async function getMerchantBalance(
  ctx: TrustPayContext,
  merchantId: string,
): Promise<MerchantBalance> {
  const [escrowMinor, availableMinor, withdrawnMinor, feesPaidMinor, pendingEscrowCount] =
    await Promise.all([
      sumAccount(ctx, merchantId, "ESCROW"),
      sumAccount(ctx, merchantId, "MERCHANT_AVAILABLE"),
      sumAccount(ctx, merchantId, "MERCHANT_WITHDRAWN"),
      sumAccount(ctx, merchantId, "TRUSTPAY_REVENUE"),
      ctx.db.tpPayment.count({
        where: { merchantId, status: { in: ["HELD", "DISPUTED"] } },
      }),
    ]);

  return {
    escrowMinor,
    availableMinor,
    withdrawnMinor,
    feesPaidMinor,
    pendingEscrowCount,
    currency: "GHS",
  };
}

export async function listLedger(
  ctx: TrustPayContext,
  merchantId: string,
  opts: {
    limit?: number;
    cursor?: string;
    from?: Date;
    to?: Date;
    direction?: "debit" | "credit";
    q?: string;
  } = {},
): Promise<{
  items: Array<{
    id: string;
    type: StatementTxnType;
    memo: string | null;
    amountMinor: number;
    createdAt: string;
    paymentId: string | null;
    paymentStatus: string | null;
    reference: string | null;
    availableDeltaMinor: number;
    escrowDeltaMinor: number;
    feeMinor: number;
    availableAfterMinor: number;
  }>;
  nextCursor: string | null;
  truncated: boolean;
  summary: {
    availableMinor: number;
    escrowMinor: number;
    creditMinor: number;
    debitMinor: number;
    count: number;
  };
}> {
  const limit = Math.min(Math.max(opts.limit ?? 20, 1), 500);
  const txns = await ctx.db.tpLedgerTxn.findMany({
    where: { merchantId },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    include: {
      entries: true,
      payment: { select: { reference: true, status: true } },
    },
  });

  const statement = buildStatement(
    txns.map((txn) => ({
      id: txn.id,
      type: txn.type,
      memo: txn.memo,
      createdAt: txn.createdAt,
      paymentId: txn.paymentId,
      paymentReference: txn.payment?.reference ?? null,
      paymentStatus: txn.payment?.status ?? null,
      entries: txn.entries.map((entry) => ({ account: entry.account, amountMinor: entry.amountMinor })),
    })),
  );
  const matched = filterStatement(statement, {
    from: opts.from,
    to: opts.to,
    direction: opts.direction,
    q: opts.q,
  });
  const newestFirst = [...matched].reverse();
  const cursorAt = opts.cursor ? new Date(opts.cursor).getTime() : null;
  const afterCursor =
    cursorAt == null ? newestFirst : newestFirst.filter((row) => new Date(row.createdAt).getTime() < cursorAt);
  const items = afterCursor.slice(0, limit);
  const last = items[items.length - 1];

  return {
    items,
    nextCursor: afterCursor.length > limit && last ? last.createdAt : null,
    truncated: matched.length > items.length,
    summary: {
      availableMinor: statement[statement.length - 1]?.availableAfterMinor ?? 0,
      escrowMinor: statement.reduce((sum, row) => sum + row.escrowDeltaMinor, 0),
      creditMinor: matched.reduce((sum, row) => sum + Math.max(0, row.availableDeltaMinor), 0),
      debitMinor: matched.reduce((sum, row) => sum + Math.max(0, -row.availableDeltaMinor), 0),
      count: matched.length,
    },
  };
}
