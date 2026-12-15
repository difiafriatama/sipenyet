const jakartaDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Jakarta",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const jakartaTimeFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Jakarta",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

export function getJakartaDateKey(value = new Date()) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const parts = jakartaDateFormatter.formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

export function getMillisecondsUntilJakartaMidnight(value = new Date()) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) throw new Error("Tanggal tidak valid");
  const dateParts = jakartaDateFormatter.formatToParts(date);
  const dateValues = Object.fromEntries(dateParts.map((part) => [part.type, Number(part.value)]));
  const parts = jakartaTimeFormatter.formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, Number(part.value)]));
  const currentJakartaTime = Date.UTC(
    dateValues.year,
    dateValues.month - 1,
    dateValues.day,
    values.hour,
    values.minute,
    values.second,
    date.getUTCMilliseconds(),
  );
  const nextMidnight = Date.UTC(
    dateValues.year,
    dateValues.month - 1,
    dateValues.day + 1,
  );
  return nextMidnight - currentJakartaTime;
}

function shiftDate(date, amount) {
  const value = new Date(`${date}T00:00:00.000Z`);
  value.setUTCDate(value.getUTCDate() + amount);
  return value.toISOString().slice(0, 10);
}

export function getOwnerDashboardSummary({ orders = [], menus = [], operations = {}, today = getJakartaDateKey() }) {
  const revenueByDate = new Map();
  const menuSales = new Map();
  let monthGross = 0;

  for (const order of orders) {
    if (order.payment?.status !== "DIBAYAR") continue;

    const date = getJakartaDateKey(order.createdAt);
    if (!date) continue;

    const amount = Number(order.payment.amount) || 0;
    const daily = revenueByDate.get(date) || { total: 0, qris: 0, cash: 0, other: 0 };
    daily.total += amount;
    if (order.payment.method === "QRIS") daily.qris += amount;
    else if (order.payment.method === "Tunai") daily.cash += amount;
    else daily.other += amount;
    revenueByDate.set(date, daily);

    if (date.startsWith(today.slice(0, 7))) monthGross += amount;
    if (date !== today) continue;

    for (const item of order.items || []) {
      const current = menuSales.get(item.menuId) || { sold: 0, revenue: 0 };
      const quantity = Number(item.quantity) || 0;
      current.sold += quantity;
      current.revenue += quantity * (Number(item.unitPrice) || 0);
      menuSales.set(item.menuId, current);
    }
  }

  const todaySales = revenueByDate.get(today) || { total: 0, qris: 0, cash: 0, other: 0 };
  const yesterdaySales = revenueByDate.get(shiftDate(today, -1))?.total || 0;
  const monthlyExpenses = Number(operations.expenseSummary?.month) || 0;
  const topMenus = menus
    .map((menu) => ({
      ...menu,
      ...(menuSales.get(menu.id) || { sold: 0, revenue: 0 }),
    }))
    .sort((a, b) => b.sold - a.sold || b.revenue - a.revenue || a.name.localeCompare(b.name, "id"))
    .slice(0, 4);
  const weeklyTrend = Array.from({ length: 7 }, (_, index) => {
    const date = shiftDate(today, index - 6);
    return {
      date,
      ...(revenueByDate.get(date) || { total: 0, qris: 0, cash: 0, other: 0 }),
    };
  });

  return {
    todaySales: todaySales.total,
    yesterdaySales,
    monthGross,
    monthlyExpenses,
    monthlyNet: monthGross - monthlyExpenses,
    margin: monthGross > 0 ? ((monthGross - monthlyExpenses) / monthGross) * 100 : 0,
    paymentTotals: todaySales,
    weeklyTrend,
    topMenus,
    lowStockItems: (operations.inventory || []).filter((item) => Number(item.quantity) <= Number(item.minimum)),
    unavailableMenus: menus.filter((menu) => !menu.available),
    latestActivity: (operations.audit || []).find((item) => getJakartaDateKey(item.createdAt) === today) || null,
    latestClosing: (operations.closings || [])[0] || null,
  };
}
