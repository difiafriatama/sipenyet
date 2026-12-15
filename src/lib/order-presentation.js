export const ORDER_FILTERS = [
  { key: "SEMUA", label: "Semua" },
  { key: "MENUNGGU", label: "Menunggu" },
  { key: "DISETUJUI", label: "Disetujui" },
  { key: "DIPROSES", label: "Diproses" },
  { key: "SELESAI", label: "Selesai" },
  { key: "DIBATALKAN", label: "Dibatalkan" },
];

export function getOwnerApprovalStatus(order) {
  if (order.status === "DIBATALKAN") return "DIBATALKAN";
  return order.payment?.status === "DIBAYAR" ? "DISETUJUI" : "MENUNGGU";
}

export function getOrderFilterKey(order) {
  if (order.status === "DIBATALKAN") return "DIBATALKAN";
  if (order.status === "DIPROSES" || order.status === "SELESAI") return order.status;
  return getOwnerApprovalStatus(order);
}

export function getKitchenDisplayStatus(order) {
  if (order.status === "DIBATALKAN") return "—";
  if (order.payment?.status !== "DIBAYAR") {
    return order.payment?.method === "Tunai" ? "Menunggu Owner" : "Menunggu Pembayaran";
  }
  return {
    DITERIMA: "ANTREAN",
    DIPROSES: "DIPROSES",
    SELESAI: "SELESAI",
  }[order.status] || "—";
}

export function canConfirmCashPayment(order) {
  return order.status === "DITERIMA"
    && order.payment?.method === "Tunai"
    && order.payment?.status === "BELUM_DIBAYAR";
}

export function canCancelCashOrder(order) {
  return order.status === "DITERIMA" && order.payment?.method === "Tunai";
}

export function getCancellationReasonError(reason) {
  const length = typeof reason === "string" ? reason.trim().length : 0;
  if (length < 3) return "Alasan pembatalan minimal 3 karakter.";
  if (length > 500) return "Alasan pembatalan maksimal 500 karakter.";
  return "";
}

export function filterOrders(orders, query, filter) {
  const search = query.trim().toLocaleLowerCase("id");
  return orders.filter((order) => {
    if (filter !== "SEMUA" && getOrderFilterKey(order) !== filter) return false;
    if (!search) return true;
    return [
      order.number,
      order.tableNumber,
      ...(order.items || []).map((item) => item.name),
    ].some((value) => String(value || "").toLocaleLowerCase("id").includes(search));
  });
}

export function getOrderFilterCounts(orders) {
  const counts = Object.fromEntries(ORDER_FILTERS.map(({ key }) => [key, 0]));
  counts.SEMUA = orders.length;
  for (const order of orders) counts[getOrderFilterKey(order)] += 1;
  return counts;
}
