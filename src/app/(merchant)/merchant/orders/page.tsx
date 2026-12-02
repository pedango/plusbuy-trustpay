import Link from "next/link";
import { prisma } from "@/lib/db";
import { formatClockTime, formatFullTimestamp, formatLongDate } from "@/lib/datetime";
import { formatGhs } from "@/lib/money";
import { OrderStatusBadge } from "@/components/shop/OrderStatusBadge";

export const dynamic = "force-dynamic";

const tabs = [
  ["all", "All", undefined],
  ["ship", "Ready for rider", "PAID_IN_ESCROW"],
  ["transit", "With rider", "SHIPPED"],
  ["done", "Completed", "COMPLETED"],
  ["dispute", "Disputed", "DISPUTED"],
  ["refund", "Refunded", "REFUNDED"],
] as const;

export default async function MerchantOrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const { tab } = await searchParams;
  const active = tabs.find(([id]) => id === tab) ?? tabs[0];
  const status = active[2];

  const [orders, grouped] = await Promise.all([
    prisma.order.findMany({
      where: status ? { status } : {},
      orderBy: { createdAt: "desc" },
      include: { buyer: true, items: true },
    }),
    prisma.order.groupBy({ by: ["status"], _count: { _all: true } }),
  ]);

  const countOf = (value: string) => grouped.find((row) => row.status === value)?._count._all ?? 0;
  const totalOrders = grouped.reduce((sum, row) => sum + row._count._all, 0);

  const stats = [
    { href: "/merchant/orders", label: "Total orders", value: totalOrders, current: active[0] === "all" },
    {
      href: "/merchant/orders?tab=ship",
      label: "Ready for rider",
      value: countOf("PAID_IN_ESCROW"),
      current: active[0] === "ship",
    },
    {
      href: "/merchant/orders?tab=done",
      label: "Completed",
      value: countOf("COMPLETED"),
      current: active[0] === "done",
    },
    {
      href: "/merchant/orders?tab=dispute",
      label: "Disputed",
      value: countOf("DISPUTED"),
      current: active[0] === "dispute",
    },
  ];

  return (
    <div>
      <div className="merchant-head">
        <h1 className="merchant-title">Orders</h1>
        <p className="merchant-meta">
          <strong>{orders.length}</strong>{" "}
          {active[0] === "all"
            ? orders.length === 1
              ? "order"
              : "orders"
            : `${active[1].toLowerCase()}`}
        </p>
      </div>

      <div className="merchant-stats">
        {stats.map((stat) => (
          <Link
            key={stat.label}
            href={stat.href}
            className="merchant-stat"
            aria-current={stat.current ? "page" : undefined}
          >
            <span className="merchant-stat-label">{stat.label}</span>
            <span className="merchant-stat-value">{stat.value}</span>
          </Link>
        ))}
      </div>

      <div className="merchant-filters" role="navigation" aria-label="Filter orders">
        {tabs.map(([id, label, tabStatus]) => {
          const current = active[0] === id;
          const count = tabStatus ? countOf(tabStatus) : totalOrders;
          return (
            <Link
              key={id}
              href={id === "all" ? "/merchant/orders" : `/merchant/orders?tab=${id}`}
              className="merchant-filter"
              aria-current={current ? "page" : undefined}
            >
              {label}
              <span className="merchant-filter-count">{count}</span>
            </Link>
          );
        })}
      </div>

      <div className="merchant-table-wrap">
        {orders.length === 0 ? (
          <p className="merchant-empty">Nothing in this view.</p>
        ) : (
          <table className="merchant-table">
            <thead>
              <tr>
                <th>Order</th>
                <th>Buyer</th>
                <th>Items</th>
                <th className="num">Total</th>
                <th>Status</th>
                <th>Placed</th>
                <th>
                  <span className="sr-only">Action</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {orders.map((order) => {
                const placed = order.createdAt;
                const full = formatFullTimestamp(placed);
                return (
                  <tr key={order.id}>
                    <td className="merchant-code">{order.code}</td>
                    <td>
                      <span className="merchant-buyer">{order.buyer.name}</span>
                      <span className="merchant-email" title={order.buyer.email}>
                        {order.buyer.email}
                      </span>
                    </td>
                    <td data-label="Items">
                      <ItemList items={order.items} />
                    </td>
                    <td className="num" data-label="Total">
                      {formatGhs(order.totalMinor)}
                    </td>
                    <td data-label="Status">
                      <OrderStatusBadge status={order.status} />
                    </td>
                    <td className="merchant-placed" data-label="Placed">
                      <time dateTime={placed.toISOString()} title={full}>
                        <span>{formatLongDate(placed)}</span>
                        <span>{formatClockTime(placed)}</span>
                      </time>
                    </td>
                    <td>
                      <Link href={`/merchant/orders/${order.id}`} className="merchant-manage">
                        Manage
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

function ItemList({ items }: { items: Array<{ nameSnapshot: string; quantity: number }> }) {
  const line = (item: { nameSnapshot: string; quantity: number }) => `${item.nameSnapshot} × ${item.quantity}`;
  const full = items.map(line).join(", ");

  if (items.length <= 2) {
    return <span className="merchant-items">{full}</span>;
  }

  return (
    <details className="merchant-items">
      <summary>
        <span>{items.slice(0, 2).map(line).join(", ")}</span>
        <span className="merchant-more">+{items.length - 2} more</span>
      </summary>
      <p>{full}</p>
    </details>
  );
}
