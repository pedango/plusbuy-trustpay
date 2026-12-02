const statusMeta: Record<string, { label: string; tone: string }> = {
  PENDING_PAYMENT: { label: "Pending payment", tone: "pending" },
  PAID_IN_ESCROW: { label: "Paid in escrow", tone: "held" },
  SHIPPED: { label: "Shipped", tone: "shipped" },
  COMPLETED: { label: "Completed", tone: "ok" },
  DISPUTED: { label: "Disputed", tone: "bad" },
  REFUNDED: { label: "Refunded", tone: "neutral" },
  CANCELLED: { label: "Cancelled", tone: "neutral" },
};

export function OrderStatusBadge({ status }: { status: string }) {
  const meta = statusMeta[status] ?? { label: status.replaceAll("_", " ").toLowerCase(), tone: "bad" };
  return <span className={`order-status order-status--${meta.tone}`}>{meta.label}</span>;
}
