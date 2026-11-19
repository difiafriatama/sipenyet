import { pool } from "@/lib/db";
import { randomUUID } from "crypto";
import bcrypt from "bcryptjs";
import { createDynamicQrisTransaction } from "@/lib/payment-gateway";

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
           pt."gatewayId", pt."status" AS "transactionStatus", pt."payload", pt."expiresAt"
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
      qrContent: order.payload?.qr_string || order.payload?.qrContent || order.payload?.qr_code || order.payload?.qrCode || order.payload?.data?.qr_string || order.payload?.data?.qrCode || null,
    },
  }));
}

export async function createOrder(payload) {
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
    const number = `SP-${String(Date.now()).slice(-4)}`;
    const trackingToken = randomUUID();
    const now = new Date();
    await client.query(`
      INSERT INTO "Order" ("id","number","serviceType","tableNumber","note","status","trackingToken","createdAt","updatedAt")
      VALUES ($1,$2,$3,$4,$5,'DITERIMA',$6,$7,$7)
    `, [orderId, number, payload.serviceType, payload.serviceType === "DINE_IN" ? String(payload.tableNumber).trim() : null, String(payload.note || "").trim(), trackingToken, now]);
    for (const item of items) {
      await client.query(`
        INSERT INTO "OrderItem" ("id","orderId","menuId","name","quantity","unitPrice")
        VALUES ($1,$2,$3,$4,$5,$6)
      `, [randomUUID(), orderId, item.menuId, item.name, item.quantity, item.unitPrice]);
    }
    const paymentStatus = payload.paymentMethod === "QRIS" ? "MENUNGGU" : "BELUM_DIBAYAR";
    const paymentId = randomUUID();
    await client.query(`
      INSERT INTO "Payment" ("id","orderId","method","amount","status")
      VALUES ($1,$2,$3,$4,$5)
    `, [paymentId, orderId, payload.paymentMethod, amount, paymentStatus]);
    if (payload.paymentMethod === "QRIS") {
      const expiresAt = new Date(Date.now() + 15 * 60000);
      const gatewayTransaction = await createDynamicQrisTransaction({ amount, orderNumber: number, expiresAt });
      await client.query(`
        INSERT INTO "PaymentTransaction" ("id","paymentId","gatewayId","status","payload","expiresAt","createdAt","updatedAt")
        VALUES ($1,$2,$3,'MENUNGGU',$4,$5,$6,$6)
      `, [randomUUID(), paymentId, gatewayTransaction.gatewayId, gatewayTransaction.payload, gatewayTransaction.expiresAt, now]);
    }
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

export async function updateOrderStatus(id, status, reason) {
  const orderResult = await pool.query(`SELECT "id","number","status" FROM "Order" WHERE "id"=$1`, [id]);
  if (!orderResult.rows.length) throw new Error("Pesanan tidak ditemukan");
  const order = orderResult.rows[0];
  const allowed = { DITERIMA: ["DIPROSES", "DIBATALKAN"], DIPROSES: ["SELESAI", "DIBATALKAN"], SELESAI: [], DIBATALKAN: [] };
  if (!allowed[order.status]?.includes(status)) throw new Error("Transisi status tidak valid");
  const now = new Date();
  await pool.query(`
    UPDATE "Order"
    SET "status"=$1, "cancellationReason"=$2, "updatedAt"=$3
    WHERE "id"=$4
  `, [status, status === "DIBATALKAN" ? (reason || "Dibatalkan oleh Admin") : null, now, id]);
  await pool.query(`
    INSERT INTO "OrderStatusHistory" ("id","orderId","status","note","createdAt")
    VALUES ($1,$2,$3,$4,$5)
  `, [randomUUID(), id, status, reason || null, now]);
  await logAudit("PESANAN", `Mengubah pesanan ${order.number} menjadi ${status}`);
  return getOrderById(id);
}

export async function getOrderById(id) {
  const orders = await getOrders();
  return orders.find((order) => order.id === id) || null;
}

export async function confirmPayment(id) {
  const result = await pool.query(`
    UPDATE "Payment" p SET "status"='DIBAYAR'
    FROM "Order" o
    WHERE p."orderId"=o."id" AND o."id"=$1
    RETURNING p."id"
  `, [id]);
  if (!result.rowCount) throw new Error("Pesanan tidak ditemukan");
  await logAudit("PEMBAYARAN", `Mengonfirmasi pembayaran pesanan ${id}`);
  return getOrderById(id);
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
        SELECT it."id",i."name",it."quantity",it."note",it."createdAt"
        FROM "InventoryTransaction" it
        JOIN "Ingredient" i ON i."id"=it."ingredientId"
        ORDER BY it."createdAt" DESC
      `);
      return result.rows;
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
      return result.rows;
    }
    if (type === "inventoryHistory") {
      const result = await pool.query(`
        SELECT it."id",i."name",it."quantity",it."note",it."createdAt"
        FROM "InventoryTransaction" it
        JOIN "Ingredient" i ON i."id"=it."ingredientId"
        ORDER BY it."createdAt" DESC
      `);
      return result.rows;
    }
    if (type === "expenses") {
      const result = await pool.query(`SELECT "id","category","name","amount","date","createdAt" FROM "OperationalExpense" ORDER BY "date" DESC`);
      return result.rows.map((row) => ({ ...row, date: new Date(row.date).toISOString().slice(0, 10) }));
    }
    if (type === "closings") {
      const result = await pool.query(`SELECT "id","date","sales","expenses","net","note","createdAt" FROM "DailyClosing" ORDER BY "date" DESC`);
      return result.rows.map((row) => ({ ...row, date: new Date(row.date).toISOString().slice(0, 10) }));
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
  const [inventory, expenses, closings, audit, users, settings] = await Promise.all([
    getOperations("inventory"), getOperations("expenses"), getOperations("closings"),
    getOperations("audit"), getOperations("users"), getOperations("settings"),
  ]);
  const inventoryHistory = await getOperations("inventoryHistory");
  return { inventory, inventoryHistory, expenses, closings, audit, users, settings };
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
  if (type === "inventory") {
    if (payload.id) {
      const before = await pool.query(`SELECT "quantity","name" FROM "Ingredient" WHERE "id"=$1`, [payload.id]);
      if (!before.rowCount) throw new Error("Bahan tidak ditemukan");
      const result = await pool.query(`UPDATE "Ingredient" SET "name"=$1,"quantity"=$2,"unit"=$3,"minimum"=$4,"updatedAt"=$5 WHERE "id"=$6 RETURNING *`, [payload.name, Number(payload.quantity), payload.unit, Number(payload.minimum), new Date(), payload.id]);
      if (!result.rowCount) throw new Error("Bahan tidak ditemukan");
      await pool.query(`INSERT INTO "InventoryTransaction" ("id","ingredientId","quantity","note","createdAt") VALUES ($1,$2,$3,$4,$5)`, [randomUUID(), payload.id, Number(payload.quantity) - before.rows[0].quantity, payload.note || "Penyesuaian stok", new Date()]);
      await logAudit("PERSEDIAAN", `Menyesuaikan stok ${payload.name}`);
      return result.rows[0];
    }
    const id = randomUUID();
    const result = await pool.query(`INSERT INTO "Ingredient" ("id","name","unit","quantity","minimum","updatedAt") VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`, [id, payload.name, payload.unit, Number(payload.quantity), Number(payload.minimum), new Date()]);
    await logAudit("PERSEDIAAN", `Menambahkan bahan ${payload.name}`);
    return result.rows[0];
  }
  if (type === "expenses") {
    if (payload.id) {
      const result = await pool.query(`UPDATE "OperationalExpense" SET "category"=$1,"name"=$2,"amount"=$3,"date"=$4,"description"=$5 WHERE "id"=$6 RETURNING *`, [payload.category, payload.name, Number(payload.amount), payload.date, payload.description || null, payload.id]);
      if (!result.rowCount) throw new Error("Biaya tidak ditemukan");
      await logAudit("BIAYA", `Mengubah biaya ${payload.name}`);
      return result.rows[0];
    }
    const result = await pool.query(`INSERT INTO "OperationalExpense" ("id","category","name","amount","date","description") VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`, [randomUUID(), payload.category, payload.name, Number(payload.amount), payload.date, payload.description || null]);
    await logAudit("BIAYA", `Menambahkan biaya ${payload.name}`);
    return result.rows[0];
  }
  if (type === "closings") {
    const salesResult = await pool.query(`SELECT COALESCE(SUM("amount"),0) AS total FROM "Payment" WHERE "status"='DIBAYAR'`);
    const expenseResult = await pool.query(`SELECT COALESCE(SUM("amount"),0) AS total FROM "OperationalExpense"`);
    const sales = Number(salesResult.rows[0].total);
    const expenses = Number(expenseResult.rows[0].total);
    const result = await pool.query(`INSERT INTO "DailyClosing" ("id","date","sales","expenses","net","note") VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`, [randomUUID(), payload.date, sales, expenses, sales - expenses, payload.note || null]);
    await logAudit("CLOSING", "Melakukan closing harian");
    return result.rows[0];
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
  const table = type === "inventory" ? "Ingredient" : type === "expenses" ? "OperationalExpense" : type === "users" ? "User" : null;
  if (!table) throw new Error("Jenis data tidak dapat dihapus");
  const result = await pool.query(`DELETE FROM "${table}" WHERE "id"=$1 RETURNING "name","email"`, [id]);
  if (!result.rowCount) throw new Error("Data tidak ditemukan");
  await logAudit(type.toUpperCase(), `Menghapus ${result.rows[0].name || result.rows[0].email || "data"}`);
  return { success: true };
}

export async function logAudit(action, detail) {
  await pool.query(`INSERT INTO "AuditLog" ("id","action","detail","createdAt") VALUES ($1,$2,$3,$4)`, [randomUUID(), action, detail, new Date()]);
}
