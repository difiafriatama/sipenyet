import test from "node:test";
import assert from "node:assert/strict";
import { getJakartaDateKey, getMillisecondsUntilJakartaMidnight, getOwnerDashboardSummary } from "./owner-dashboard.js";

test("owner dashboard aggregates paid sales by Jakarta date and current month", () => {
  const summary = getOwnerDashboardSummary({
    today: "2026-12-12",
    orders: [
      {
        createdAt: "2026-12-11T17:00:00.000Z",
        payment: { status: "DIBAYAR", method: "QRIS", amount: 1000 },
        items: [{ menuId: "ayam", quantity: 2, unitPrice: 500 }],
      },
      {
        createdAt: "2026-12-12T03:00:00.000Z",
        payment: { status: "DIBAYAR", method: "Tunai", amount: 500 },
        items: [{ menuId: "teh", quantity: 1, unitPrice: 500 }],
      },
      {
        createdAt: "2026-12-11T03:00:00.000Z",
        payment: { status: "DIBAYAR", method: "QRIS", amount: 300 },
        items: [],
      },
      {
        createdAt: "2026-12-01T03:00:00.000Z",
        payment: { status: "DIBAYAR", method: "Tunai", amount: 200 },
        items: [],
      },
      {
        createdAt: "2026-12-12T04:00:00.000Z",
        payment: { status: "MENUNGGU", method: "QRIS", amount: 10000 },
        items: [{ menuId: "ayam", quantity: 10, unitPrice: 500 }],
      },
      {
        createdAt: "2026-11-30T03:00:00.000Z",
        payment: { status: "DIBAYAR", method: "Tunai", amount: 5000 },
        items: [],
      },
    ],
    menus: [
      { id: "ayam", name: "Ayam", available: true },
      { id: "teh", name: "Teh", available: true },
      { id: "nasi", name: "Nasi", available: false },
    ],
    operations: {
      expenseSummary: { month: 400 },
      inventory: [
        { id: "low", quantity: 2, minimum: 3 },
        { id: "ready", quantity: 5, minimum: 3 },
      ],
      audit: [{ id: "audit", createdAt: "2026-12-11T18:00:00.000Z" }],
      closings: [{ id: "closing" }],
    },
  });

  assert.equal(summary.todaySales, 1500);
  assert.equal(summary.yesterdaySales, 300);
  assert.equal(summary.monthGross, 2000);
  assert.equal(summary.monthlyExpenses, 400);
  assert.equal(summary.monthlyNet, 1600);
  assert.equal(summary.paymentTotals.qris, 1000);
  assert.equal(summary.paymentTotals.cash, 500);
  assert.equal(summary.topMenus[0].id, "ayam");
  assert.equal(summary.topMenus[0].sold, 2);
  assert.equal(summary.weeklyTrend.length, 7);
  assert.equal(summary.lowStockItems.length, 1);
  assert.equal(summary.unavailableMenus[0].id, "nasi");
  assert.equal(summary.latestActivity.id, "audit");
  assert.equal(summary.latestClosing.id, "closing");
});

test("owner dashboard uses Jakarta calendar dates and zero-safe totals", () => {
  assert.equal(getJakartaDateKey("2026-12-11T17:00:00.000Z"), "2026-12-12");
  assert.equal(getMillisecondsUntilJakartaMidnight(new Date("2026-12-14T16:59:59.500Z")), 500);
  assert.equal(getMillisecondsUntilJakartaMidnight(new Date("2026-12-14T17:00:00.000Z")), 86400000);
  const summary = getOwnerDashboardSummary({ today: "2026-12-12" });
  assert.equal(summary.todaySales, 0);
  assert.equal(summary.margin, 0);
  assert.deepEqual(summary.weeklyTrend.map((day) => day.date), [
    "2026-12-06", "2026-12-07", "2026-12-08", "2026-12-09",
    "2026-12-10", "2026-12-11", "2026-12-12",
  ]);
});
