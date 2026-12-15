import { pool } from "@/lib/db";
import { randomUUID } from "crypto";
import bcrypt from "bcryptjs";
import { consumeInventoryForOrder, restoreInventoryForCancelledOrder } from "@/lib/inventory";

export async function getMenus() {
  const result = await pool.query(`
    SELECT m."id", m."name", m."description", m."price", m."image", m."available",
           c."name" AS "category"
    FROM "Menu" m
    JOIN "Category" c ON c."id" = m."categoryId"
    ORDER BY m."name"
  `);
  return result.rows.map((menu) => ({
    ...menu,
    emoji: "🍽️",
  }));
}

export async function getOrders() {
  const orderResult = await pool.query(`
    SELECT o."id", o."number", o."serviceType", o."tableNumber", o."note",
           o."status", o."cancellationReason", o."trackingToken", o."createdAt", o."updatedAt",
           p."method", p."amount", p."status" AS "paymentStatus",
           pt."gatewayId", pt."status" AS "transactionStatus", pt."payload", pt."expiresAt",
           pt."updatedAt" AS "transactionUpdatedAt"
    FROM "Order" o
    LEFT JOIN "Payment" p ON p."orderId" = o."id"
    LEFT JOIN "PaymentTransaction" pt ON pt."paymentId" = p."id"
    ORDER BY o."createdAt" DESC
  `);
  if (!orderResult.rows.length) return [];
  const ids = orderResult.rows.map((order) => order.id);
  const itemResult = await pool.query(`
    SELECT "orderId", "menuId", "name", "quantity", "unitPrice"
    FROM "OrderItem"
    WHERE "orderId" = ANY($1::text[])
  `, [ids]);
  const itemsByOrder = new Map();
  for (const item of itemResult.rows) {
    if (!itemsByOrder.has(item.orderId)) itemsByOrder.set(item.orderId, []);
    itemsByOrder.get(item.orderId).push({
      menuId: item.menuId,
      name: item.name,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
    });
  }
  return orderResult.rows.map((order) => ({
    id: order.id,
    number: order.number,
    serviceType: order.serviceType,
    tableNumber: order.tableNumber,
    note: order.note,
    status: order.status,
    cancellationReason: order.cancellationReason,
    trackingToken: order.trackingToken,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
    items: itemsByOrder.get(order.id) || [],
    payment: {
      method: order.method,
      status: order.paymentStatus,
      amount: order.amount,
      transactionId: order.gatewayId,
      transactionStatus: order.transactionStatus,
      expiresAt: order.expiresAt,
      transactionUpdatedAt: order.transactionUpdatedAt,
      qrContent: order.payload?.qr_string || order.payload?.qrContent || order.payload?.qr_code || order.payload?.qrCode || order.payload?.data?.qr_string || order.payload?.data?.qrCode || null,
      paymentUrl: order.payload?.response?.payment?.url || order.payload?.payment?.url || null,
    },
  }));
}

export async function createOrder(payload) {
  await expireUnpaidQrisOrders();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    if (payload.idempotencyKey) {
      const existing = await client.query(`
        SELECT o."id", o."number", o."serviceType", o."tableNumber", o."note",
               o."status", o."createdAt", o."updatedAt", o."trackingToken",
               p."method", p."amount", p."status" AS "paymentStatus"
        FROM "CheckoutIdempotency" ci
        JOIN "Order" o ON o."id"=ci."orderId"
        LEFT JOIN "Payment" p ON p."orderId"=o."id"
        WHERE ci."key"=$1
      `, [payload.idempotencyKey]);
      if (existing.rows.length) {
        await client.query("COMMIT");
        const order = await getOrders();
        return order.find((item) => item.id === existing.rows[0].id) || null;
      }
    }
    if (payload.serviceType === "DINE_IN" && !String(payload.tableNumber || "").trim()) {
      throw new Error("Nomor meja wajib diisi untuk dine-in");
    }
    const menuIds = payload.items.map((item) => item.menuId);
    const menuResult = await client.query(
      `SELECT "id", "name", "price", "available" FROM "Menu" WHERE "id" = ANY($1::text[])`,
      [menuIds],
    );
    const menus = new Map(menuResult.rows.map((menu) => [menu.id, menu]));
    const items = [];
    for (const item of payload.items) {
      const menu = menus.get(item.menuId);
      if (!menu || !menu.available) throw new Error(`Menu tidak tersedia: ${item.menuId}`);
      if (!Number.isInteger(item.quantity) || item.quantity < 1) throw new Error("Jumlah pesanan tidak valid");
      items.push({ menuId: menu.id, name: menu.name, quantity: item.quantity, unitPrice: menu.price });
    }
    const amount = items.reduce((total, item) => total + item.quantity * item.unitPrice, 0);
    const orderId = randomUUID();
    const number = `SP-${Date.now().toString(36).toUpperCase()}-${orderId.slice(0, 8).toUpperCase()}`;
    const trackingToken = randomUUID();
    const now = new Date();
   await client.query(`
  INSERT INTO "Order" ("id","number","serviceType","tableNumber","note","status","trackingToken","createdAt","updatedAt")
  VALUES ($1,$2,$3,$4,$5,'DITERIMA',$6,$7,$8)
`, [orderId, number, payload.serviceType, payload.serviceType === "DINE_IN" ? String(payload.tableNumber).trim() : null, String(payload.note || "").trim(), trackingToken, now, now]);
    for (const item of items) {
      await client.query(`
        INSERT INTO "OrderItem" ("id","orderId","menuId","name","quantity","unitPrice")
        VALUES ($1,$2,$3,$4,$5,$6)
      `, [randomUUID(), orderId, item.menuId, item.name, item.quantity, item.unitPrice]);
    }
    await consumeInventoryForOrder(client, { orderId, orderNumber: number, items });
    const paymentStatus = payload.paymentMethod === "QRIS" ? "MENUNGGU" : "BELUM_DIBAYAR";
    const paymentId = randomUUID();
    await client.query(`
      INSERT INTO "Payment" ("id","orderId","method","amount","status")
      VALUES ($1,$2,$3,$4,$5)
    `, [paymentId, orderId, payload.paymentMethod, amount, paymentStatus]);
    await client.query(`
      INSERT INTO "OrderStatusHistory" ("id","orderId","status","note","createdAt")
      VALUES ($1,$2,'DITERIMA','Pesanan berhasil dibuat',$3)
    `, [randomUUID(), orderId, now]);
    if (payload.idempotencyKey) {
      await client.query(`INSERT INTO "CheckoutIdempotency" ("key","orderId","createdAt") VALUES ($1,$2,$3)`, [payload.idempotencyKey, orderId, now]);
    }
    await client.query("COMMIT");
    return getOrderByNumber(number);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function getOrderByNumber(number) {
  const orders = await getOrders();
  return orders.find((order) => order.number.toLowerCase() === String(number).toLowerCase()) || null;
}

export async function updateOrderStatus(id, status, reason, actor) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const orderResult = await client.query(`
      SELECT o."id",o."number",o."status",p."method" AS "paymentMethod",p."status" AS "paymentStatus"
      FROM "Order" o
      JOIN "Payment" p ON p."orderId"=o."id"
      WHERE o."id"=$1
      FOR UPDATE OF o,p
    `, [id]);
    if (!orderResult.rows.length) throw new Error("Pesanan tidak ditemukan");
    const order = orderResult.rows[0];
    const allowed = { DITERIMA: ["DIPROSES", "DIBATALKAN"], DIPROSES: ["SELESAI", "DIBATALKAN"], SELESAI: [], DIBATALKAN: [] };
    if (!allowed[order.status]?.includes(status)) throw new Error("Transisi status tidak valid");
    if (["DIPROSES", "SELESAI"].includes(status) && order.paymentStatus !== "DIBAYAR") {
      throw new Error("Pesanan hanya dapat diproses setelah pembayaran dikonfirmasi.");
    }
    if (status === "DIBATALKAN" && order.paymentMethod !== "Tunai") {
      throw new Error("Pembatalan manual hanya tersedia untuk pesanan Tunai.");
    }
    if (status === "DIBATALKAN" && order.status === "DITERIMA") {
      await restoreInventoryForCancelledOrder(client, {
        orderId: id,
        orderNumber: order.number,
        actor,
      });
    }
    const now = new Date();
    await client.query(`
      UPDATE "Order"
      SET "status"=$1, "cancellationReason"=$2, "updatedAt"=$3
      WHERE "id"=$4
    `, [status, status === "DIBATALKAN" ? (reason || "Dibatalkan oleh Admin") : null, now, id]);
    await client.query(`
      INSERT INTO "OrderStatusHistory" ("id","orderId","status","note","createdAt")
      VALUES ($1,$2,$3,$4,$5)
    `, [randomUUID(), id, status, reason || null, now]);
    const inventoryNote = status === "DIBATALKAN" && order.status === "DIPROSES"
      ? " (stok tidak dikembalikan karena pesanan sudah diproses)"
      : "";
    await client.query(`
      INSERT INTO "AuditLog" ("id","action","detail","createdAt")
      VALUES ($1,'PESANAN',$2,$3)
    `, [randomUUID(), `Mengubah pesanan ${order.number} menjadi ${status}${inventoryNote}`, now]);
    await client.query("COMMIT");
    return getOrderById(id);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function getOrderById(id) {
  const orders = await getOrders();
  return orders.find((order) => order.id === id) || null;
}

export async function confirmPayment(id) {
  const result = await pool.query(`
    UPDATE "Payment" p SET "status"='DIBAYAR'
    FROM "Order" o
    WHERE p."orderId"=o."id"
      AND o."id"=$1
      AND o."status"='DITERIMA'
      AND p."method"='Tunai'
      AND p."status"='BELUM_DIBAYAR'
    RETURNING p."id"
  `, [id]);
  if (!result.rowCount) {
    const order = await getOrderById(id);
    if (!order) throw new Error("Pesanan tidak ditemukan");
    if (order.payment.method !== "Tunai") throw new Error("Konfirmasi manual hanya tersedia untuk pesanan Tunai.");
    if (order.payment.status === "DIBAYAR") return order;
    throw new Error("Pesanan tidak lagi menunggu konfirmasi tunai.");
  }
  await logAudit("PEMBAYARAN", `Mengonfirmasi pembayaran pesanan ${id}`);
  return getOrderById(id);
}

export async function updateGatewayPaymentStatus(orderId, gatewayId, paymentStatus, transactionStatus) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query(`
      SELECT o."id",o."number",o."status" AS "orderStatus",
             p."id" AS "paymentId",p."status" AS "paymentStatus",
             pt."gatewayId",pt."status" AS "transactionStatus"
      FROM "Order" o
      JOIN "Payment" p ON p."orderId"=o."id"
      JOIN "PaymentTransaction" pt ON pt."paymentId"=p."id"
      WHERE o."id"=$1
      FOR UPDATE OF o,p,pt
    `, [orderId]);
    if (!result.rowCount) throw new Error("Transaksi pembayaran tidak ditemukan.");
    const current = result.rows[0];
    if (current.gatewayId !== gatewayId) throw new Error("Referensi transaksi pembayaran tidak cocok.");

    const currentTerminal = ["DIBAYAR", "DIKEMBALIKAN"].includes(current.paymentStatus);
    const currentFailed = ["GAGAL", "KEDALUWARSA"].includes(current.paymentStatus);
    const incomingPending = ["MENUNGGU", "BELUM_DIBAYAR"].includes(paymentStatus);
    if (
      (currentTerminal && paymentStatus !== "DIKEMBALIKAN" && paymentStatus !== current.paymentStatus)
      || (currentFailed && !["DIBAYAR", "DIKEMBALIKAN", current.paymentStatus].includes(paymentStatus))
    ) {
      await client.query("COMMIT");
      return getOrderById(orderId);
    }
    if (current.paymentStatus === paymentStatus && current.transactionStatus === transactionStatus) {
      await client.query("COMMIT");
      return getOrderById(orderId);
    }

    const now = new Date();
    if (
      ["GAGAL", "KEDALUWARSA"].includes(paymentStatus)
      && current.orderStatus === "DITERIMA"
    ) {
      await restoreInventoryForCancelledOrder(client, {
        orderId,
        orderNumber: current.number,
        actor: "Sistem",
      });
      await client.query(`
        UPDATE "Order"
        SET "status"='DIBATALKAN',"cancellationReason"=$1,"updatedAt"=$2
        WHERE "id"=$3
      `, ["Pembayaran gagal atau kedaluwarsa sebelum pesanan diproses", now, orderId]);
      await client.query(`
        INSERT INTO "OrderStatusHistory" ("id","orderId","status","note","createdAt")
        VALUES ($1,$2,'DIBATALKAN',$3,$4)
      `, [randomUUID(), orderId, "Persediaan dikembalikan karena pembayaran tidak berhasil", now]);
    }

    await client.query(`UPDATE "Payment" SET "status"=$1 WHERE "id"=$2`, [paymentStatus, current.paymentId]);
    await client.query(`
      UPDATE "PaymentTransaction" SET "status"=$1,"updatedAt"=$2
      WHERE "gatewayId"=$3
    `, [transactionStatus, now, gatewayId]);
    const auditDetail = paymentStatus === "DIBAYAR" && current.orderStatus === "DIBATALKAN"
      ? `Pembayaran pesanan ${current.number} diterima setelah pesanan dibatalkan; perlu tindak lanjut pengembalian dana`
      : `Status pembayaran pesanan ${current.number} menjadi ${paymentStatus}`;
    await client.query(`
      INSERT INTO "AuditLog" ("id","action","detail","createdAt")
      VALUES ($1,'PEMBAYARAN',$2,$3)
    `, [randomUUID(), auditDetail, now]);
    await client.query("COMMIT");
    return getOrderById(orderId);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function expireUnpaidQrisOrders(orderId = null) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const now = new Date();
    const expiredResult = await client.query(`
      SELECT o."id",o."number",o."status",p."id" AS "paymentId",pt."gatewayId"
      FROM "Order" o
      JOIN "Payment" p ON p."orderId"=o."id"
      LEFT JOIN "PaymentTransaction" pt ON pt."paymentId"=p."id"
      WHERE o."status"='DITERIMA'
        AND p."method"='QRIS'
        AND p."status"='MENUNGGU'
        AND (
          (pt."id" IS NULL AND o."createdAt" <= $1::timestamptz - INTERVAL '15 minutes')
          OR (
            pt."id" IS NOT NULL
            AND COALESCE(pt."expiresAt",pt."createdAt" + INTERVAL '15 minutes') <= $2::timestamp
          )
        )
        AND ($3::text IS NULL OR o."id"=$3)
      ORDER BY o."createdAt",o."id"
      FOR UPDATE OF o,p SKIP LOCKED
    `, [now, now, orderId]);

    for (const order of expiredResult.rows) {
      await restoreInventoryForCancelledOrder(client, {
        orderId: order.id,
        orderNumber: order.number,
        actor: "Sistem",
      });
      await client.query(`
        UPDATE "Payment" SET "status"='KEDALUWARSA' WHERE "id"=$1
      `, [order.paymentId]);
      await client.query(`
        UPDATE "PaymentTransaction" SET "status"='expired',"updatedAt"=$1
        WHERE "paymentId"=$2
      `, [now, order.paymentId]);
      await client.query(`
        UPDATE "Order"
        SET "status"='DIBATALKAN',"cancellationReason"='Pembayaran QRIS kedaluwarsa sebelum diproses',"updatedAt"=$1
        WHERE "id"=$2
      `, [now, order.id]);
      await client.query(`
        INSERT INTO "OrderStatusHistory" ("id","orderId","status","note","createdAt")
        VALUES ($1,$2,'DIBATALKAN','Stok dikembalikan karena QRIS kedaluwarsa',$3)
      `, [randomUUID(), order.id, now]);
      await client.query(`
        INSERT INTO "AuditLog" ("id","action","detail","createdAt")
        VALUES ($1,'PEMBAYARAN',$2,$3)
      `, [randomUUID(), `Pesanan ${order.number} kedaluwarsa; stok dikembalikan`, now]);
    }

    await client.query("COMMIT");
    return expiredResult.rowCount;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function updateMenu(id, changes) {
  if (changes.category) {
    let category = await pool.query(`SELECT "id" FROM "Category" WHERE "name"=$1`, [changes.category]);
    if (!category.rows.length) {
      category = await pool.query(`INSERT INTO "Category" ("id","name") VALUES ($1,$2) RETURNING "id"`, [randomUUID(), changes.category]);
    }
    changes.categoryId = category.rows[0].id;
  }
  const fields = [];
  const values = [];
  let index = 1;
  for (const [key, value] of Object.entries(changes)) {
    if (!["name", "description", "price", "image", "available", "categoryId"].includes(key)) continue;
    fields.push(`"${key}"=$${index++}`);
    values.push(value);
  }
  if (!fields.length) throw new Error("Tidak ada perubahan menu");
  values.push(id);
  const result = await pool.query(`UPDATE "Menu" SET ${fields.join(",")} WHERE "id"=$${index} RETURNING *`, values);
  if (!result.rowCount) throw new Error("Menu tidak ditemukan");
  await logAudit("MENU", `Mengubah menu ${result.rows[0].name}`);
  return result.rows[0];
}

export async function addMenu(menu) {
  let category = await pool.query(`SELECT "id" FROM "Category" WHERE "name"=$1`, [menu.category]);
  if (!category.rows.length) {
    category = await pool.query(`INSERT INTO "Category" ("id","name") VALUES ($1,$2) RETURNING "id"`, [randomUUID(), menu.category]);
  }
  const id = randomUUID();
  const result = await pool.query(`
    INSERT INTO "Menu" ("id","name","description","price","image","available","categoryId")
    VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *
  `, [id, menu.name, menu.description || null, menu.price, menu.image || null, menu.available !== false, category.rows[0].id]);
  await logAudit("MENU", `Menambahkan menu ${menu.name}`);
  return { ...result.rows[0], category: menu.category, emoji: "🍽️" };
}

export async function deleteMenu(id) {
  const result = await pool.query(`DELETE FROM "Menu" WHERE "id"=$1 RETURNING "name"`, [id]);
  if (!result.rowCount) throw new Error("Menu tidak ditemukan");
  await logAudit("MENU", `Menghapus menu ${result.rows[0].name}`);
  return { success: true };
}

export async function getOperations(type) {
  if (type) {
    if (type === "inventoryHistory") {
      const result = await pool.query(`
        SELECT it."id",i."name",i."unit",it."type",it."quantity",it."balanceAfter",
               it."orderId",it."createdBy",it."note",it."createdAt"
        FROM "InventoryTransaction" it
        JOIN "Ingredient" i ON i."id"=it."ingredientId"
        ORDER BY it."createdAt" DESC,it."id" DESC
        LIMIT 500
      `);
      return result.rows.map((row) => ({
        ...row,
        quantity: Number(row.quantity),
        balanceAfter: row.balanceAfter === null ? null : Number(row.balanceAfter),
      }));
    }
    const table = {
      inventory: "Ingredient",
      expenses: "OperationalExpense",
      closings: "DailyClosing",
      audit: "AuditLog",
      users: "User",
      settings: "StoreSetting",
    }[type];
    if (!table) throw new Error("Jenis data tidak valid");
    if (type === "inventory") {
      const result = await pool.query(`SELECT "id","name","unit","quantity","minimum" FROM "Ingredient" ORDER BY "name"`);
      return result.rows.map((row) => ({
        ...row,
        quantity: Number(row.quantity),
        minimum: Number(row.minimum),
      }));
    }
    if (type === "expenses") {
      const result = await pool.query(`
        SELECT "id","category","name","amount",
               to_char("date",'YYYY-MM-DD') AS "date","description","createdAt"
        FROM "OperationalExpense"
        ORDER BY "date" DESC,"createdAt" DESC
      `);
      return result.rows;
    }
    if (type === "closings") {
      const result = await pool.query(`
        SELECT d."id",to_char(d."date",'YYYY-MM-DD') AS "date",
               COALESCE(s."sales",0)::bigint AS "sales",
               COALESCE(e."expenses",0)::bigint AS "expenses",
               (COALESCE(s."sales",0)-COALESCE(e."expenses",0))::bigint AS "net",
               d."note",d."createdAt"
        FROM "DailyClosing" d
        LEFT JOIN LATERAL (
          SELECT COALESCE(SUM(p."amount"),0) AS "sales"
          FROM "Order" o
          JOIN "Payment" p ON p."orderId"=o."id"
          WHERE p."status"='DIBAYAR'
            AND o."createdAt" >= (d."date"::date::timestamp AT TIME ZONE 'Asia/Jakarta')
            AND o."createdAt" < ((d."date"::date + 1)::timestamp AT TIME ZONE 'Asia/Jakarta')
        ) s ON TRUE
        LEFT JOIN LATERAL (
          SELECT COALESCE(SUM(oe."amount"),0) AS "expenses"
          FROM "OperationalExpense" oe
          WHERE oe."date"::date=d."date"::date
        ) e ON TRUE
        ORDER BY d."date" DESC,d."createdAt" DESC
      `);
      return result.rows.map((row) => ({
        ...row,
        sales: Number(row.sales),
        expenses: Number(row.expenses),
        net: Number(row.net),
      }));
    }
    if (type === "audit") {
      const result = await pool.query(`SELECT "id","action","detail","createdAt" FROM "AuditLog" ORDER BY "createdAt" DESC`);
      return result.rows;
    }
    if (type === "users") {
      const result = await pool.query(`SELECT "id","name","email","role","active","createdAt" FROM "User" ORDER BY "name"`);
      return result.rows;
    }
    const result = await pool.query(`SELECT "id","name","address","openTime","closeTime","qrUrl" FROM "StoreSetting" WHERE "id"='store'`);
    return result.rows[0] || null;
  }
  const [inventory, expenses, closings, audit, users, settings, expenseSummary] = await Promise.all([
    getOperations("inventory"), getOperations("expenses"), getOperations("closings"),
    getOperations("audit"), getOperations("users"), getOperations("settings"), getExpenseSummary(),
  ]);
  return { inventory, expenses, closings, audit, users, settings, expenseSummary };
}

function getJakartaDate() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

async function getExpenseSummary() {
  const today = getJakartaDate();
  const monthStart = `${today.slice(0, 7)}-01`;
  const result = await pool.query(`
    SELECT
      COALESCE(SUM("amount") FILTER (WHERE "date"::date=$1::date),0)::bigint AS "today",
      COALESCE(SUM("amount") FILTER (WHERE "date"::date >= $2::date AND "date"::date < ($2::date + INTERVAL '1 month')),0)::bigint AS "month"
    FROM "OperationalExpense"
  `, [today, monthStart]);
  return {
    today: Number(result.rows[0].today),
    month: Number(result.rows[0].month),
  };
}

export async function getFinancialReport(startDate, endDate) {
  const startAt = `${startDate}T00:00:00.000+07:00`;
  const endAt = `${endDate}T23:59:59.999+07:00`;
  const [salesResult, expenseResult, ordersResult] = await Promise.all([
    pool.query(`
      SELECT COUNT(*) FILTER (WHERE p."status"='DIBAYAR')::int AS "paidCount",
             COALESCE(SUM(p."amount") FILTER (WHERE p."status"='DIBAYAR'),0)::bigint AS "gross"
      FROM "Order" o
      LEFT JOIN "Payment" p ON p."orderId"=o."id"
      WHERE o."createdAt" BETWEEN $1::timestamptz AND $2::timestamptz
    `, [startAt, endAt]),
    pool.query(`
      SELECT COUNT(*)::int AS "expenseCount",
             COALESCE(SUM("amount"),0)::bigint AS "expenses"
      FROM "OperationalExpense"
      WHERE "date"::date BETWEEN $1::date AND $2::date
    `, [startDate, endDate]),
    pool.query(`
      SELECT o."id",o."number",o."createdAt",
             COALESCE(p."method",'—') AS "method",
             COALESCE(p."status",'BELUM_DIBAYAR') AS "paymentStatus",
             COALESCE(p."amount",0)::int AS "amount"
      FROM "Order" o
      LEFT JOIN "Payment" p ON p."orderId"=o."id"
      WHERE o."createdAt" BETWEEN $1::timestamptz AND $2::timestamptz
      ORDER BY o."createdAt" DESC,o."id" DESC
    `, [startAt, endAt]),
  ]);
  const gross = Number(salesResult.rows[0].gross);
  const expenses = Number(expenseResult.rows[0].expenses);
  const net = gross - expenses;
  return {
    startDate,
    endDate,
    gross,
    paidCount: salesResult.rows[0].paidCount,
    expenses,
    expenseCount: expenseResult.rows[0].expenseCount,
    net,
    margin: gross > 0 ? ((net / gross) * 100).toFixed(1) : "0",
    orders: ordersResult.rows,
  };
}

export async function saveOperation(type, payload) {
  if (type === "settings") {
    const result = await pool.query(`
      INSERT INTO "StoreSetting" ("id","name","address","openTime","closeTime","qrUrl")
      VALUES ('store',$1,$2,$3,$4,$5)
      ON CONFLICT ("id") DO UPDATE SET "name"=EXCLUDED."name","address"=EXCLUDED."address","openTime"=EXCLUDED."openTime","closeTime"=EXCLUDED."closeTime","qrUrl"=EXCLUDED."qrUrl"
      RETURNING *
    `, [payload.name, payload.address || null, payload.openTime || null, payload.closeTime || null, payload.qrUrl || null]);
    await logAudit("PENGATURAN", "Mengubah pengaturan sistem");
    return result.rows[0];
  }
  if (type === "expenses") {
    const date = String(payload.date || "");
    const [year, month, day] = /^\d{4}-\d{2}-\d{2}$/.test(date) ? date.split("-").map(Number) : [];
    const parsedDate = year && month && day ? new Date(Date.UTC(year, month - 1, day)) : null;
    if (typeof payload.category !== "string" || !payload.category.trim() || payload.category.trim().length > 60) {
      throw new Error("Kategori biaya wajib dipilih");
    }
    if (typeof payload.name !== "string" || !payload.name.trim() || payload.name.trim().length > 100) {
      throw new Error("Nama pengeluaran wajib diisi (maksimal 100 karakter)");
    }
    if (!parsedDate || parsedDate.getUTCFullYear() !== year || parsedDate.getUTCMonth() !== month - 1 || parsedDate.getUTCDate() !== day) {
      throw new Error("Tanggal pengeluaran tidak valid");
    }
    if (!Number.isSafeInteger(Number(payload.amount)) || Number(payload.amount) <= 0) {
      throw new Error("Nominal pengeluaran harus lebih dari Rp0");
    }
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const result = payload.id
        ? await client.query(`
            UPDATE "OperationalExpense"
            SET "category"=$1,"name"=$2,"amount"=$3,"date"=$4,"description"=$5
            WHERE "id"=$6 RETURNING *
          `, [payload.category.trim(), payload.name.trim(), Number(payload.amount), date, payload.description || null, payload.id])
        : await client.query(`
            INSERT INTO "OperationalExpense" ("id","category","name","amount","date","description")
            VALUES ($1,$2,$3,$4,$5,$6) RETURNING *
          `, [randomUUID(), payload.category.trim(), payload.name.trim(), Number(payload.amount), date, payload.description || null]);
      if (!result.rowCount) throw new Error("Biaya tidak ditemukan");
      const action = payload.id ? "Mengubah" : "Menambahkan";
      await client.query(`
        INSERT INTO "AuditLog" ("id","action","detail","createdAt")
        VALUES ($1,'BIAYA',$2,$3)
      `, [randomUUID(), `${action} biaya ${payload.name.trim()} sebesar Rp${Number(payload.amount).toLocaleString("id-ID")}`, new Date()]);
      await client.query("COMMIT");
      return result.rows[0];
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }
  if (type === "closings") {
    const date = String(payload.date || "");
    const [year, month, day] = /^\d{4}-\d{2}-\d{2}$/.test(date) ? date.split("-").map(Number) : [];
    const parsedDate = year && month && day ? new Date(Date.UTC(year, month - 1, day)) : null;
    if (!parsedDate || parsedDate.getUTCFullYear() !== year || parsedDate.getUTCMonth() !== month - 1 || parsedDate.getUTCDate() !== day) {
      throw new Error("Tanggal closing tidak valid.");
    }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`daily-closing:${date}`]);
      const existing = await client.query(`
        SELECT "id","date","sales","expenses","net","note","createdAt"
        FROM "DailyClosing"
        WHERE "date"=$1::date
        ORDER BY "createdAt" DESC
        LIMIT 1
      `, [date]);
      if (existing.rowCount) {
        await client.query("COMMIT");
        return existing.rows[0];
      }

      const salesResult = await client.query(`
        SELECT COALESCE(SUM(p."amount"),0) AS total
        FROM "Order" o JOIN "Payment" p ON p."orderId"=o."id"
        WHERE p."status"='DIBAYAR'
          AND o."createdAt" >= ($1::date::timestamp AT TIME ZONE 'Asia/Jakarta')
          AND o."createdAt" < (($1::date + 1)::timestamp AT TIME ZONE 'Asia/Jakarta')
      `, [date]);
      const expenseResult = await client.query(`
        SELECT COALESCE(SUM("amount"),0) AS total
        FROM "OperationalExpense" WHERE "date"::date=$1::date
      `, [date]);
      const sales = Number(salesResult.rows[0].total);
      const expenses = Number(expenseResult.rows[0].total);
      const result = await client.query(`
        INSERT INTO "DailyClosing" ("id","date","sales","expenses","net","note")
        VALUES ($1,$2,$3,$4,$5,$6)
        RETURNING *
      `, [randomUUID(), date, sales, expenses, sales - expenses, payload.note || null]);
      await client.query(`
        INSERT INTO "AuditLog" ("id","action","detail","createdAt")
        VALUES ($1,'CLOSING','Melakukan closing harian',$2)
      `, [randomUUID(), new Date()]);
      await client.query("COMMIT");
      return result.rows[0];
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }
  if (type === "users") {
    if (payload.id) {
      const result = await pool.query(`UPDATE "User" SET "name"=$1,"email"=$2,"role"=$3,"active"=$4,"updatedAt"=$5 WHERE "id"=$6 RETURNING "id","name","email","role","active"`, [payload.name, payload.email, payload.role, payload.active !== false, new Date(), payload.id]);
      if (!result.rowCount) throw new Error("Pengguna tidak ditemukan");
      await logAudit("PENGGUNA", `Mengubah pengguna ${payload.name}`);
      return result.rows[0];
    }
    const password = bcrypt.hashSync(payload.password || "sipenyet123", 12);
    const result = await pool.query(`INSERT INTO "User" ("id","name","email","password","role","active","updatedAt") VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING "id","name","email","role","active"`, [randomUUID(), payload.name, payload.email, password, payload.role, payload.active !== false, new Date()]);
    await logAudit("PENGGUNA", `Menambahkan pengguna ${payload.name}`);
    return result.rows[0];
  }
  throw new Error("Jenis data tidak valid");
}

export async function deleteOperation(type, id) {
  if (type === "expenses") {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const result = await client.query(`DELETE FROM "OperationalExpense" WHERE "id"=$1 RETURNING "name","amount"`, [id]);
      if (!result.rowCount) throw new Error("Data tidak ditemukan");
      await client.query(`
        INSERT INTO "AuditLog" ("id","action","detail","createdAt")
        VALUES ($1,'BIAYA',$2,$3)
      `, [randomUUID(), `Menghapus biaya ${result.rows[0].name} sebesar Rp${Number(result.rows[0].amount).toLocaleString("id-ID")}`, new Date()]);
      await client.query("COMMIT");
      return { success: true };
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }
  const table = type === "users" ? "User" : null;
  if (!table) throw new Error("Jenis data tidak dapat dihapus");
  const result = await pool.query(`DELETE FROM "${table}" WHERE "id"=$1 RETURNING "name","email"`, [id]);
  if (!result.rowCount) throw new Error("Data tidak ditemukan");
  await logAudit(type.toUpperCase(), `Menghapus ${result.rows[0].name || result.rows[0].email || "data"}`);
  return { success: true };
}

export async function logAudit(action, detail) {
  await pool.query(`INSERT INTO "AuditLog" ("id","action","detail","createdAt") VALUES ($1,$2,$3,$4)`, [randomUUID(), action, detail, new Date()]);
}
