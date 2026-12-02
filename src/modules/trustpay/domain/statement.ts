export type StatementTxnType = "HOLD" | "RELEASE" | "REFUND" | "WITHDRAWAL";

export type StatementSource = {
  id: string;
  type: StatementTxnType;
  memo: string | null;
  createdAt: Date;
  paymentId: string | null;
  paymentReference: string | null;
  paymentStatus: string | null;
  entries: Array<{ account: string; amountMinor: number }>;
};

export type StatementRow = {
  id: string;
  type: StatementTxnType;
  memo: string | null;
  createdAt: string;
  paymentId: string | null;
  paymentStatus: string | null;
  reference: string | null;
  /** First merchant-facing leg, kept for the existing overview list. */
  amountMinor: number;
  /** Signed effect on MERCHANT_AVAILABLE. Positive credits the wallet. */
  availableDeltaMinor: number;
  /** Signed effect on ESCROW. */
  escrowDeltaMinor: number;
  /** Platform fee posted to TRUSTPAY_REVENUE. Never enters the available balance. */
  feeMinor: number;
  /** MERCHANT_AVAILABLE balance after this transaction. */
  availableAfterMinor: number;
};

const FACING_ACCOUNTS = ["MERCHANT_AVAILABLE", "ESCROW", "MERCHANT_WITHDRAWN", "BUYER_REFUNDED"];

function sumAccount(entries: StatementSource["entries"], account: string): number {
  return entries.reduce((sum, entry) => (entry.account === account ? sum + entry.amountMinor : sum), 0);
}

function referenceOf(txn: StatementSource): string | null {
  if (txn.paymentReference) return txn.paymentReference;
  if (!txn.memo) return null;
  const payout = /^Payout\s+(\S+)$/.exec(txn.memo);
  if (payout?.[1]) return payout[1];
  const tagged = /^(?:Partial refund|Hold|Release|Refund)\s+(\S+)$/.exec(txn.memo);
  return tagged?.[1] ?? null;
}

/**
 * Chronological available-balance statement.
 * Holds and refunds move escrow only, so their available delta is zero.
 * A release credits the net; the fee stays with OB Pay. A payout debits available.
 */
export function buildStatement(txns: StatementSource[]): StatementRow[] {
  const ordered = [...txns].sort(
    (a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id),
  );
  let available = 0;

  return ordered.map((txn) => {
    const availableDeltaMinor = sumAccount(txn.entries, "MERCHANT_AVAILABLE");
    const escrowDeltaMinor = sumAccount(txn.entries, "ESCROW");
    const feeMinor = sumAccount(txn.entries, "TRUSTPAY_REVENUE");
    available += availableDeltaMinor;
    const facing =
      txn.entries.find((entry) => FACING_ACCOUNTS.includes(entry.account)) ?? txn.entries[0];

    return {
      id: txn.id,
      type: txn.type,
      memo: txn.memo,
      createdAt: txn.createdAt.toISOString(),
      paymentId: txn.paymentId,
      paymentStatus: txn.paymentStatus,
      reference: referenceOf(txn),
      amountMinor: facing?.amountMinor ?? 0,
      availableDeltaMinor,
      escrowDeltaMinor,
      feeMinor,
      availableAfterMinor: available,
    };
  });
}

export function filterStatement(
  rows: StatementRow[],
  filter: { from?: Date; to?: Date; direction?: "debit" | "credit"; q?: string },
): StatementRow[] {
  const q = filter.q?.trim().toLowerCase();
  return rows.filter((row) => {
    const at = new Date(row.createdAt).getTime();
    if (filter.from && at < filter.from.getTime()) return false;
    if (filter.to && at >= filter.to.getTime()) return false;
    if (filter.direction === "debit" && row.availableDeltaMinor >= 0) return false;
    if (filter.direction === "credit" && row.availableDeltaMinor <= 0) return false;
    if (!q) return true;
    const haystack = [row.reference, row.memo, row.id, row.type].filter(Boolean).join(" ").toLowerCase();
    return haystack.includes(q);
  });
}
