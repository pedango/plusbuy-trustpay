import Link from "next/link";
import { redirect } from "next/navigation";
import { CalendarDays, Clock } from "lucide-react";
import { prisma } from "@/lib/db";
import { formatClockTime, formatFullTimestamp, formatLongDate } from "@/lib/datetime";
import { formatGhs } from "@/lib/money";
import { getSession } from "@/lib/session";
import { OrderStatusBadge } from "@/components/shop/OrderStatusBadge";

export const dynamic = "force-dynamic";

export default async function OrdersPage() {
  const session = await getSession();
  if (!session) redirect("/login?next=/orders");
  const orders = await prisma.order.findMany({
    where: session.role === "BUYER" ? { buyerId: session.sub } : {},
    orderBy: { createdAt: "desc" },
    include: { buyer: true, items: true },
  });

  const open = orders.filter((o) =>
    ["PENDING_PAYMENT", "PAID_IN_ESCROW", "SHIPPED", "DISPUTED"].includes(o.status),
  ).length;

  return (
    <div>
      <div className="shop-head">
        <div>
          <h1 className="shop-title">Orders</h1>
          <p className="shop-meta">
            <strong>{orders.length}</strong> {orders.length === 1 ? "order" : "orders"} ·{" "}
            <strong>{open}</strong> open or awaiting action
          </p>
        </div>
        <Link href="/products" className="shop-btn">
          Continue shopping
        </Link>
      </div>

      {orders.length === 0 ? (
        <div className="shop-empty">
          <p>You haven&apos;t placed any orders yet.</p>
          <Link href="/products" className="shop-btn shop-btn-primary">
            Browse products
          </Link>
        </div>
      ) : (
        <ul className="order-list">
          {orders.map((order) => {
            const placed = order.createdAt;
            const iso = placed.toISOString();
            const full = formatFullTimestamp(placed);
            return (
              <li key={order.id} className="order-card">
                <div className="order-card-main">
                  <div className="order-card-id">
                    <h2 className="order-card-code">{order.code}</h2>
                    <OrderStatusBadge status={order.status} />
                  </div>
                  <p className="order-card-items">
                    {order.items.map((i) => `${i.nameSnapshot} × ${i.quantity}`).join(", ")}
                  </p>
                </div>

                <div className="order-fact order-fact--date">
                  <span className="order-fact-label">Date placed</span>
                  <span className="order-fact-value">
                    <CalendarDays aria-hidden />
                    <time dateTime={iso} title={full}>
                      {formatLongDate(placed)}
                    </time>
                  </span>
                </div>

                <div className="order-fact order-fact--time">
                  <span className="order-fact-label">Time</span>
                  <span className="order-fact-value">
                    <Clock aria-hidden />
                    <time dateTime={iso} title={full}>
                      {formatClockTime(placed)}
                    </time>
                  </span>
                </div>

                <div className="order-fact order-fact--total">
                  <span className="order-fact-label">Total</span>
                  <span className="order-fact-value">{formatGhs(order.totalMinor)}</span>
                </div>

                <Link
                  href={`/orders/${order.id}`}
                  className="shop-btn order-card-action"
                  aria-label={`View details for order ${order.code}`}
                >
                  View details
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
