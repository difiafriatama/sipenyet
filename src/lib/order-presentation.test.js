import test from "node:test";
import assert from "node:assert/strict";
import {
  canCancelCashOrder,
  canConfirmCashPayment,
  filterOrders,
  getCancellationReasonError,
  getKitchenDisplayStatus,
  getOrderFilterCounts,
  getOwnerApprovalStatus,
} from "./order-presentation.js";

const cashWaiting = {
  number: "SP-01",
  status: "DITERIMA",
  payment: { method: "Tunai", status: "BELUM_DIBAYAR" },
  items: [{ name: "Ayam Geprek" }],
};
const qrisWaiting = {
  number: "SP-02",
  status: "DITERIMA",
  payment: { method: "QRIS", status: "MENUNGGU" },
  items: [{ name: "Teh" }],
};

test("manual approval is for waiting cash orders and cancellation is cash-only", () => {
  assert.equal(canConfirmCashPayment(cashWaiting), true);
  assert.equal(canCancelCashOrder(cashWaiting), true);
  assert.equal(canConfirmCashPayment(qrisWaiting), false);
  assert.equal(canCancelCashOrder(qrisWaiting), false);
  assert.equal(canConfirmCashPayment({ ...cashWaiting, payment: { method: "Tunai", status: "DIBAYAR" } }), false);
  assert.equal(canCancelCashOrder({ ...cashWaiting, payment: { method: "Tunai", status: "DIBAYAR" } }), true);
  assert.equal(canConfirmCashPayment({ ...cashWaiting, payment: { method: "Tunai", status: "GAGAL" } }), false);
});

test("approval and kitchen labels follow payment and order statuses", () => {
  assert.equal(getOwnerApprovalStatus(cashWaiting), "MENUNGGU");
  assert.equal(getOwnerApprovalStatus({ ...cashWaiting, payment: { method: "Tunai", status: "DIBAYAR" } }), "DISETUJUI");
  assert.equal(getKitchenDisplayStatus(cashWaiting), "Menunggu Owner");
  assert.equal(getKitchenDisplayStatus(qrisWaiting), "Menunggu Pembayaran");
  assert.equal(getKitchenDisplayStatus({ ...cashWaiting, payment: { method: "Tunai", status: "DIBAYAR" } }), "ANTREAN");
});

test("cancellation reasons are trimmed and limited to 3 through 500 characters", () => {
  assert.equal(getCancellationReasonError("  "), "Alasan pembatalan minimal 3 karakter.");
  assert.equal(getCancellationReasonError("ab"), "Alasan pembatalan minimal 3 karakter.");
  assert.equal(getCancellationReasonError("Pelanggan salah pesan"), "");
  assert.equal(getCancellationReasonError("x".repeat(500)), "");
  assert.equal(getCancellationReasonError("x".repeat(501)), "Alasan pembatalan maksimal 500 karakter.");
  assert.equal(getCancellationReasonError(null), "Alasan pembatalan minimal 3 karakter.");
});

test("status filters count, search, and group order rows", () => {
  const orders = [
    cashWaiting,
    qrisWaiting,
    { number: "SP-03", status: "DIPROSES", payment: { method: "QRIS", status: "DIBAYAR" }, items: [] },
    { number: "SP-04", status: "DIBATALKAN", payment: { method: "Tunai", status: "BELUM_DIBAYAR" }, items: [] },
  ];
  assert.deepEqual(getOrderFilterCounts(orders), {
    SEMUA: 4,
    MENUNGGU: 2,
    DISETUJUI: 0,
    DIPROSES: 1,
    SELESAI: 0,
    DIBATALKAN: 1,
  });
  assert.deepEqual(filterOrders(orders, "ayam", "MENUNGGU").map((order) => order.number), ["SP-01"]);
});
