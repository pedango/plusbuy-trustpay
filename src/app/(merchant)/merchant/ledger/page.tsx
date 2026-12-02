import Link from "next/link";
import { trustpayClient } from "@/lib/trustpay-client";
import { formatGhs } from "@/lib/money";
import { LedgerStatement } from "./LedgerStatement";

export const dynamic = "force-dynamic";

type Range = "all" | "today" | "7d" | "month" | "custom";
type Direction = "all" | "debit" | "credit";

const ranges: Array<[Range, string]> = [
  ["all", "All"],
  ["today", "Today"],
  ["7d", "Last 7 days"],
  ["month", "This month"],
  ["custom", "Custom"],
];

function accraParts(date: Date): { y: number; m: number; d: number } {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Accra",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const value = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  return { y: value("year"), m: value("month"), d: value("day") };
}

/** Ghana is UTC+0 all year, so an Accra calendar day starts at UTC midnight. */
function accraStart(y: number, m: number, d: number): Date {
  return new Date(Date.UTC(y, m - 1, d));
}

function dayInput(value?: string): Date | undefined {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const [y, m, d] = value.split("-").map(Number);
  if (!y || !m || !d) return undefined;
  return accraStart(y, m, d);
}

function bounds(range: Range, from?: string, to?: string): { from?: string; to?: string } {
  const today = accraParts(new Date());
  const startToday = accraStart(today.y, today.m, today.d);
  const startTomorrow = accraStart(today.y, today.m, today.d + 1);
  if (range === "today") return { from: startToday.toISOString(), to: startTomorrow.toISOString() };
  if (range === "7d") {
    return { from: accraStart(today.y, today.m, today.d - 6).toISOString(), to: startTomorrow.toISOString() };
  }
  if (range === "month") {
    return {
      from: accraStart(today.y, today.m, 1).toISOString(),
      to: accraStart(today.y, today.m + 1, 1).toISOString(),
    };
  }
  if (range === "custom") {
    let start = dayInput(from);
    const endDay = dayInput(to);
    let end = endDay ? accraStart(endDay.getUTCFullYear(), endDay.getUTCMonth() + 1, endDay.getUTCDate() + 1) : undefined;
    if (start && end && start >= end) {
      const swap = accraStart(end.getUTCFullYear(), end.getUTCMonth() + 1, end.getUTCDate() - 1);
      end = accraStart(start.getUTCFullYear(), start.getUTCMonth() + 1, start.getUTCDate() + 1);
      start = swap;
    }
    return { from: start?.toISOString(), to: end?.toISOString() };
  }
  return {};
}

export default async function LedgerPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; direction?: string; range?: string; from?: string; to?: string }>;
}) {
  const params = await searchParams;
  const q = params.q?.trim() ?? "";
  const direction: Direction = params.direction === "debit" || params.direction === "credit" ? params.direction : "all";
  const range: Range = ranges.some(([id]) => id === params.range) ? (params.range as Range) : "all";
  const window = bounds(range, params.from, params.to);

  const href = (patch: Partial<{ q: string; direction: Direction; range: Range; from: string; to: string }>) => {
    const next = {
      q,
      direction,
      range,
      from: params.from ?? "",
      to: params.to ?? "",
      ...patch,
    };
    if (next.range !== "custom") {
      next.from = "";
      next.to = "";
    }
    const query = new URLSearchParams();
    if (next.q) query.set("q", next.q);
    if (next.direction !== "all") query.set("direction", next.direction);
    if (next.range !== "all") query.set("range", next.range);
    if (next.from) query.set("from", next.from);
    if (next.to) query.set("to", next.to);
    const text = query.toString();
    return text ? `/merchant/ledger?${text}` : "/merchant/ledger";
  };

  let ledger: Awaited<ReturnType<typeof trustpayClient.listLedger>> | null = null;
  let unavailable = false;
  try {
    ledger = await trustpayClient.listLedger({
      limit: 500,
      from: window.from,
      to: window.to,
      direction: direction === "all" ? undefined : direction,
      q: q || undefined,
    });
  } catch {
    unavailable = true;
  }

  const summary = ledger?.summary;

  return (
    <div className="stmt">
      <div className="merchant-head">
        <h1 className="merchant-title">Ledger</h1>
        <p className="merchant-meta">Available balance statement for your OB Pay wallet</p>
      </div>

      {unavailable || !ledger || !summary ? (
        <p className="stmt-empty">The ledger could not be loaded. Refresh the page to try again.</p>
      ) : (
        <>
          <section className="stmt-balance" aria-label="Account balance">
            <div>
              <p className="stmt-kicker">Available balance</p>
              <p className="stmt-amount">{formatGhs(summary.availableMinor)}</p>
              <p className="stmt-sub">Ready to withdraw. This is not money still held in escrow.</p>
            </div>
            <dl className="stmt-side">
              <div>
                <dt>Held in escrow</dt>
                <dd>{formatGhs(summary.escrowMinor)}</dd>
              </div>
              <div>
                <dt>Credits in this view</dt>
                <dd className="is-credit">{formatGhs(summary.creditMinor)}</dd>
              </div>
              <div>
                <dt>Debits in this view</dt>
                <dd className="is-debit">{formatGhs(summary.debitMinor)}</dd>
              </div>
            </dl>
          </section>

          <div className="stmt-filters">
            <div className="merchant-filters" role="navigation" aria-label="Transaction direction">
              {(["all", "credit", "debit"] as const).map((id) => (
                <Link
                  key={id}
                  href={href({ direction: id })}
                  className="merchant-filter"
                  aria-current={direction === id ? "page" : undefined}
                >
                  {id === "all" ? "All transactions" : id === "credit" ? "Credits" : "Debits"}
                </Link>
              ))}
            </div>
            <div className="merchant-filters" role="navigation" aria-label="Date range">
              {ranges.map(([id, label]) => (
                <Link
                  key={id}
                  href={href({ range: id })}
                  className="merchant-filter"
                  aria-current={range === id ? "page" : undefined}
                >
                  {label}
                </Link>
              ))}
            </div>
            {range === "custom" ? (
              <form action="/merchant/ledger" className="stmt-dates">
                {q ? <input type="hidden" name="q" value={q} /> : null}
                {direction !== "all" ? <input type="hidden" name="direction" value={direction} /> : null}
                <input type="hidden" name="range" value="custom" />
                <label>
                  From
                  <input type="date" name="from" defaultValue={params.from ?? ""} />
                </label>
                <label>
                  To
                  <input type="date" name="to" defaultValue={params.to ?? ""} />
                </label>
                <button type="submit" className="stmt-export">
                  Apply
                </button>
              </form>
            ) : null}
            <form action="/merchant/ledger" className="stmt-search" role="search">
              {direction !== "all" ? <input type="hidden" name="direction" value={direction} /> : null}
              {range !== "all" ? <input type="hidden" name="range" value={range} /> : null}
              {range === "custom" && params.from ? <input type="hidden" name="from" value={params.from} /> : null}
              {range === "custom" && params.to ? <input type="hidden" name="to" value={params.to} /> : null}
              <input
                type="search"
                name="q"
                defaultValue={q}
                placeholder="Search description, reference or ID"
                aria-label="Search transactions"
              />
              <button type="submit" className="stmt-export">
                Search
              </button>
            </form>
          </div>

          <p className="stmt-count">
            <strong>{summary.count}</strong> {summary.count === 1 ? "transaction" : "transactions"}
            {direction === "all"
              ? ". Debits and credits are movements of the available balance. Holds and refunds stay in escrow and appear under All."
              : direction === "credit"
                ? " credited to the available balance."
                : " debited from the available balance."}
          </p>

          <LedgerStatement
            rows={ledger.items.map((row) => ({
              id: row.id,
              type: row.type,
              memo: row.memo ?? null,
              createdAt: row.createdAt,
              paymentStatus: row.paymentStatus,
              reference: row.reference,
              availableDeltaMinor: row.availableDeltaMinor,
              escrowDeltaMinor: row.escrowDeltaMinor,
              feeMinor: row.feeMinor,
              availableAfterMinor: row.availableAfterMinor,
            }))}
            truncated={ledger.truncated}
          />
        </>
      )}
    </div>
  );
}
