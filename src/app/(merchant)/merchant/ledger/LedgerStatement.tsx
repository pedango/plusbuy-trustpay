"use client";

import { useMemo, useState } from "react";
import { formatGhs } from "@/lib/money";
import { formatClockTime, formatFullTimestamp, formatShortDate } from "@/lib/datetime";

export type LedgerRow = {
  id: string;
  type: "HOLD" | "RELEASE" | "REFUND" | "WITHDRAWAL";
  memo: string | null;
  createdAt: string;
  paymentStatus: string | null;
  reference: string | null;
  availableDeltaMinor: number;
  escrowDeltaMinor: number;
  feeMinor: number;
  availableAfterMinor: number;
};

const PAGE_SIZE = 12;

const paymentStatusLabel: Record<string, string> = {
  INITIATED: "Checkout started",
  AWAITING_APPROVAL: "Awaiting approval",
  HELD: "Held in escrow",
  DISPUTED: "Disputed",
  RELEASED: "Released",
  REFUNDED: "Refunded",
  FAILED: "Failed",
  EXPIRED: "Expired",
};

function describe(row: LedgerRow): string {
  if (row.type === "HOLD") return "Escrow funds held";
  if (row.type === "RELEASE") return "Escrow funds released";
  if (row.type === "WITHDRAWAL") return "Payout";
  if (row.memo?.startsWith("Partial refund")) return "Partial refund";
  if (row.type === "REFUND") return "Customer refund";
  return row.type;
}

function movementNote(row: LedgerRow): string | null {
  if (row.availableDeltaMinor > 0 && row.feeMinor > 0) {
    return `OB Pay fee ${formatGhs(row.feeMinor)} was kept from escrow`;
  }
  if (row.availableDeltaMinor === 0 && row.escrowDeltaMinor > 0) {
    return `${formatGhs(row.escrowDeltaMinor)} moved into escrow`;
  }
  if (row.availableDeltaMinor === 0 && row.escrowDeltaMinor < 0) {
    return `${formatGhs(Math.abs(row.escrowDeltaMinor))} returned from escrow`;
  }
  return null;
}

function moneyOrDash(amount: number, kind: "debit" | "credit"): string {
  if (kind === "debit") return amount < 0 ? formatGhs(Math.abs(amount)) : "—";
  return amount > 0 ? formatGhs(amount) : "—";
}

function csvCell(value: string): string {
  return /[",\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

export function LedgerStatement({ rows, truncated }: { rows: LedgerRow[]; truncated: boolean }) {
  const [page, setPage] = useState(0);
  const [openId, setOpenId] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const safePage = Math.min(page, pages - 1);
  const visible = rows.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE);
  const open = useMemo(() => rows.find((row) => row.id === openId) ?? null, [rows, openId]);

  async function copyReference(reference: string) {
    await navigator.clipboard.writeText(reference);
    setCopied(reference);
    window.setTimeout(() => setCopied((current) => (current === reference ? null : current)), 1500);
  }

  function download() {
    const header = ["Date", "Time", "Description", "Reference", "Debit", "Credit", "Available balance"];
    const lines = rows.map((row) => {
      const at = new Date(row.createdAt);
      return [
        formatShortDate(at),
        formatClockTime(at),
        describe(row),
        row.reference ?? "",
        row.availableDeltaMinor < 0 ? (Math.abs(row.availableDeltaMinor) / 100).toFixed(2) : "",
        row.availableDeltaMinor > 0 ? (row.availableDeltaMinor / 100).toFixed(2) : "",
        (row.availableAfterMinor / 100).toFixed(2),
      ].map(csvCell).join(",");
    });
    const blob = new Blob([[header.join(","), ...lines].join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "plusbuy-ledger.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div>
      <div className="stmt-toolbar-end">
        <button type="button" className="stmt-export" onClick={download} disabled={rows.length === 0}>
          Download CSV
        </button>
      </div>

      <div className="stmt-wrap">
        {rows.length === 0 ? (
          <p className="stmt-empty">No transactions match this view.</p>
        ) : (
          <table className="stmt-table">
            <thead>
              <tr>
                <th>Date & time</th>
                <th>Description</th>
                <th>Reference</th>
                <th className="num">Debit</th>
                <th className="num">Credit</th>
                <th className="num">Balance</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((row) => {
                const at = new Date(row.createdAt);
                const note = movementNote(row);
                return (
                  <tr key={row.id}>
                    <td className="stmt-when" data-label="Date & time">
                      <button type="button" className="stmt-open" onClick={() => setOpenId(row.id)}>
                        <time dateTime={row.createdAt} title={formatFullTimestamp(at)}>
                          <span>{formatShortDate(at)}</span>
                          <span>{formatClockTime(at)}</span>
                        </time>
                      </button>
                    </td>
                    <td data-label="Description">
                      <button type="button" className="stmt-open stmt-desc" onClick={() => setOpenId(row.id)}>
                        <span>{describe(row)}</span>
                        {note ? <span className="stmt-note">{note}</span> : null}
                      </button>
                    </td>
                    <td data-label="Reference">
                      {row.reference ? (
                        <ReferenceCell
                          reference={row.reference}
                          copied={copied === row.reference}
                          onOpen={() => setOpenId(row.id)}
                          onCopy={() => copyReference(row.reference ?? "")}
                        />
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="num stmt-debit" data-label="Debit">
                      {moneyOrDash(row.availableDeltaMinor, "debit")}
                    </td>
                    <td className="num stmt-credit" data-label="Credit">
                      {moneyOrDash(row.availableDeltaMinor, "credit")}
                    </td>
                    <td className="num stmt-balance" data-label="Balance">
                      {formatGhs(row.availableAfterMinor)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {truncated ? (
        <p className="stmt-footnote">The latest 500 matching transactions are shown. Narrow the dates to see older ones.</p>
      ) : (
        <p className="stmt-footnote">
          Balance is your available balance after each transaction. Money held in escrow is not part of that balance.
        </p>
      )}

      {rows.length > PAGE_SIZE ? (
        <div className="stmt-pager">
          <button type="button" className="stmt-export" disabled={safePage === 0} onClick={() => setPage(safePage - 1)}>
            Previous
          </button>
          <span>
            {safePage + 1} of {pages}
          </span>
          <button
            type="button"
            className="stmt-export"
            disabled={safePage >= pages - 1}
            onClick={() => setPage(safePage + 1)}
          >
            Next
          </button>
        </div>
      ) : null}

      {open ? <LedgerDetail row={open} onClose={() => setOpenId(null)} /> : null}
    </div>
  );
}

function ReferenceCell({
  reference,
  copied,
  onOpen,
  onCopy,
}: {
  reference: string;
  copied: boolean;
  onOpen: () => void;
  onCopy: () => void;
}) {
  return (
    <span className="stmt-ref">
      <button type="button" className="stmt-ref-id" onClick={onOpen}>
        {reference}
      </button>
      <button type="button" className="stmt-copy" onClick={onCopy}>
        {copied ? "Copied" : "Copy"}
      </button>
    </span>
  );
}

function LedgerDetail({ row, onClose }: { row: LedgerRow; onClose: () => void }) {
  const at = new Date(row.createdAt);
  const lines = [
    ["Description", describe(row)],
    ["Transaction type", row.type],
    ["Debit", moneyOrDash(row.availableDeltaMinor, "debit")],
    ["Credit", moneyOrDash(row.availableDeltaMinor, "credit")],
    ["Available balance after", formatGhs(row.availableAfterMinor)],
    ["Reference", row.reference ?? "—"],
    ["Transaction ID", row.id],
    ["Date & time", `${formatShortDate(at)}, ${formatClockTime(at)}`],
    row.paymentStatus ? ["Payment status", paymentStatusLabel[row.paymentStatus] ?? row.paymentStatus] : null,
    row.escrowDeltaMinor !== 0
      ? ["Escrow movement", formatGhs(row.escrowDeltaMinor)]
      : null,
    row.feeMinor !== 0 ? ["OB Pay fee", formatGhs(row.feeMinor)] : null,
    row.memo ? ["Ledger memo", row.memo] : null,
  ].filter((line): line is [string, string] => line !== null);

  return (
    <div className="stmt-modal" role="presentation" onClick={onClose}>
      <div
        className="stmt-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="stmt-dialog-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="stmt-dialog-head">
          <h2 id="stmt-dialog-title">{describe(row)}</h2>
          <button type="button" className="stmt-export" onClick={onClose}>
            Close
          </button>
        </div>
        <dl className="stmt-detail">
          {lines.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}
