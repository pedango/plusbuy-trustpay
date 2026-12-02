import { describe, expect, it } from "vitest";
import { recipeHold, recipeRefund, recipeRelease, recipeWithdrawal } from "@/modules/trustpay/domain/ledger";
import { buildStatement, filterStatement, type StatementSource } from "@/modules/trustpay/domain/statement";

function txn(partial: {
  id: string;
  type: StatementSource["type"];
  memo: string | null;
  createdAt: Date;
  entries: StatementSource["entries"];
  paymentId?: string | null;
  paymentReference?: string | null;
  paymentStatus?: string | null;
}): StatementSource {
  return {
    id: partial.id,
    type: partial.type,
    memo: partial.memo,
    createdAt: partial.createdAt,
    entries: partial.entries,
    paymentId: partial.paymentId ?? null,
    paymentReference: partial.paymentReference ?? null,
    paymentStatus: partial.paymentStatus ?? null,
  };
}

describe("available-balance statement", () => {
  const hold = txn({
    id: "txn_hold",
    type: "HOLD",
    memo: "Hold PB-1",
    createdAt: new Date("2026-11-01T10:00:00.000Z"),
    paymentReference: "PB-1",
    paymentStatus: "HELD",
    entries: recipeHold(12_000),
  });
  const release = txn({
    id: "txn_release",
    type: "RELEASE",
    memo: "Release PB-1",
    createdAt: new Date("2026-11-02T10:00:00.000Z"),
    paymentReference: "PB-1",
    paymentStatus: "RELEASED",
    entries: recipeRelease(12_000, 180, 11_820),
  });
  const payout = txn({
    id: "txn_payout",
    type: "WITHDRAWAL",
    memo: "Payout pout_1",
    createdAt: new Date("2026-11-03T10:00:00.000Z"),
    entries: recipeWithdrawal(5_000),
  });
  const refund = txn({
    id: "txn_refund",
    type: "REFUND",
    memo: "Partial refund PB-2",
    createdAt: new Date("2026-11-04T10:00:00.000Z"),
    paymentReference: "PB-2",
    entries: recipeRefund(2_000),
  });

  const rows = buildStatement([payout, hold, refund, release]);

  it("keeps holds and refunds out of the available balance", () => {
    const held = rows.find((row) => row.id === "txn_hold");
    const returned = rows.find((row) => row.id === "txn_refund");
    expect(held).toMatchObject({ availableDeltaMinor: 0, escrowDeltaMinor: 12_000, availableAfterMinor: 0, reference: "PB-1" });
    expect(returned).toMatchObject({ availableDeltaMinor: 0, escrowDeltaMinor: -2_000, reference: "PB-2" });
  });

  it("credits the net on release and leaves the fee out of the wallet", () => {
    const row = rows.find((item) => item.id === "txn_release");
    expect(row).toMatchObject({
      availableDeltaMinor: 11_820,
      escrowDeltaMinor: -12_000,
      feeMinor: 180,
      availableAfterMinor: 11_820,
      amountMinor: -12_000,
    });
  });

  it("debits a payout and carries the running available balance", () => {
    const row = rows.find((item) => item.id === "txn_payout");
    expect(row).toMatchObject({ availableDeltaMinor: -5_000, reference: "pout_1", availableAfterMinor: 6_820 });
    expect(rows[rows.length - 1]?.availableAfterMinor).toBe(6_820);
    expect(rows.reduce((sum, item) => sum + item.availableDeltaMinor, 0)).toBe(6_820);
  });

  it("filters credits, debits and references without changing balances", () => {
    expect(filterStatement(rows, { direction: "credit" }).map((row) => row.id)).toEqual(["txn_release"]);
    expect(filterStatement(rows, { direction: "debit" }).map((row) => row.id)).toEqual(["txn_payout"]);
    expect(filterStatement(rows, { q: "pb-2" }).map((row) => row.id)).toEqual(["txn_refund"]);
    expect(
      filterStatement(rows, { from: new Date("2026-11-03T00:00:00.000Z"), to: new Date("2026-11-04T00:00:00.000Z") }).map(
        (row) => row.id,
      ),
    ).toEqual(["txn_payout"]);
  });
});
