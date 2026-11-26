import { randomUUID } from "crypto";
import { pool } from "@/lib/db";

const QUANTITY_SCALE = 1000;

function quantityValue(value, label) {
  if (value === null || value === undefined || (typeof value === "string" && !value.trim())) {
    throw new Error(`${label} wajib diisi.`);
  }
  const quantity = Number(value);
  if (!Number.isFinite(quantity) || quantity < 0) {
    throw new Error(`${label} harus berupa angka nol atau lebih.`);
  }
  if (quantity > 99999999999.999) {
    throw new Error(`${label} melebihi batas maksimum.`);
  }
  if (Math.abs(quantity * QUANTITY_SCALE - Math.round(quantity * QUANTITY_SCALE)) > 1e-7) {
    throw new Error(`${label} maksimal tiga angka di belakang koma.`);
  }
  return Number(quantity.toFixed(3));
}

function quantityText(value) {
  return Number(value).toFixed(3);
}

async function insertMovement(client, {
  ingredientId,
  quantity,
  balanceAfter,
  type,
  note,
  actor,
  orderId = null,
}) {
  await client.query(`
    INSERT INTO "InventoryTransaction"
      ("id","ingredientId","quantity","balanceAfter","type","orderId","createdBy","note","createdAt")
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
  `, [
    randomUUID(),
    ingredientId,
    quantityText(quantity),
    quantityText(balanceAfter),
    type,
    orderId,
    actor || null,
    note || null,
    new Date(),
  ]);
}

export async function getInventoryDashboard(date) {
  const ingredientsResult = await pool.query(`
    SELECT "id","name","unit","quantity","minimum","updatedAt"
    FROM "Ingredient"
    ORDER BY "name"
  `);
  const menuResult = await pool.query(`SELECT "id","name" FROM "Menu" ORDER BY "name"`);
  const recipeResult = await pool.query(`
    SELECT mi."menuId",mi."ingredientId",mi."quantity",i."name" AS "ingredientName",i."unit"
    FROM "MenuIngredient" mi
    JOIN "Ingredient" i ON i."id"=mi."ingredientId"
    ORDER BY mi."menuId",i."name"
  `);

  const recipesByMenu = new Map();
  for (const recipe of recipeResult.rows) {
    if (!recipesByMenu.has(recipe.menuId)) recipesByMenu.set(recipe.menuId, []);
    recipesByMenu.get(recipe.menuId).push({
      ingredientId: recipe.ingredientId,
      ingredientName: recipe.ingredientName,
      unit: recipe.unit,
      quantity: Number(recipe.quantity),
    });
  }
  const menus = menuResult.rows.map((menu) => ({
    ...menu,
    recipe: recipesByMenu.get(menu.id) || [],
  }));
  const summaryResult = await pool.query(`
    WITH bounds AS (
      SELECT
        ($1::date::timestamp - INTERVAL '7 hours') AS "startAt",
        ((($1::date + 1)::timestamp) - INTERVAL '7 hours') AS "endAt"
    ),
    opening AS (
      SELECT
        it."ingredientId",
        SUM(it."quantity") AS "opening"
      FROM "InventoryTransaction" it
      CROSS JOIN bounds b
      WHERE it."createdAt" < b."startAt"
      GROUP BY it."ingredientId"
    ),
    daily AS (
      SELECT
        it."ingredientId",
        COALESCE(SUM(it."quantity") FILTER (WHERE it."type" IN ('STOK_AWAL','STOK_MASUK')), 0) AS "incoming",
        COALESCE(-SUM(it."quantity") FILTER (WHERE it."type"='PEMAKAIAN_PESANAN'), 0) AS "orderUsage",
        COALESCE(-SUM(it."quantity") FILTER (WHERE it."type"='PEMAKAIAN_MANUAL'), 0) AS "manualUsage",
        COALESCE(-SUM(it."quantity") FILTER (WHERE it."type"='TERBUANG'), 0) AS "waste",
        COALESCE(SUM(it."quantity") FILTER (WHERE it."type"='PEMBATALAN_PESANAN'), 0) AS "returned",
        COALESCE(SUM(it."quantity") FILTER (WHERE it."type" IN ('OPNAME','PENYESUAIAN')), 0) AS "adjustment"
      FROM "InventoryTransaction" it
      CROSS JOIN bounds b
      WHERE it."createdAt" >= b."startAt" AND it."createdAt" < b."endAt"
      GROUP BY it."ingredientId"
    )
    SELECT
      i."id" AS "ingredientId",
      COALESCE(o."opening", 0) AS "opening",
      COALESCE(d."incoming", 0) AS "incoming",
      COALESCE(d."orderUsage", 0) AS "orderUsage",
      COALESCE(d."manualUsage", 0) AS "manualUsage",
      COALESCE(d."waste", 0) AS "waste",
      COALESCE(d."returned", 0) AS "returned",
      COALESCE(d."adjustment", 0) AS "adjustment",
      i."quantity" AS "currentBalance"
    FROM "Ingredient" i
    LEFT JOIN opening o ON o."ingredientId"=i."id"
    LEFT JOIN daily d ON d."ingredientId"=i."id"
    ORDER BY i."id"
  `, [date]);

  const historyResult = await pool.query(`
    SELECT it."id",it."ingredientId",i."name",i."unit",it."type",it."quantity",
           it."balanceAfter",it."orderId",o."number" AS "orderNumber",
           it."createdBy",it."note",it."createdAt"
    FROM "InventoryTransaction" it
    JOIN "Ingredient" i ON i."id"=it."ingredientId"
    LEFT JOIN "Order" o ON o."id"=it."orderId"
    WHERE it."createdAt" >= ($1::date::timestamp - INTERVAL '7 hours')
      AND it."createdAt" < ((($1::date + 1)::timestamp) - INTERVAL '7 hours')
    ORDER BY it."createdAt" DESC,it."id" DESC
    LIMIT 500
  `, [date]);

  const summaryByIngredient = new Map(summaryResult.rows.map((row) => {
    const opening = Number(row.opening);
    const incoming = Number(row.incoming);
    const orderUsage = Number(row.orderUsage);
    const manualUsage = Number(row.manualUsage);
    const waste = Number(row.waste);
    const returned = Number(row.returned);
    const adjustment = Number(row.adjustment);
    return [row.ingredientId, {
      opening,
      incoming,
      orderUsage,
      manualUsage,
      waste,
      returned,
      adjustment,
      closing: opening + incoming - orderUsage - manualUsage - waste + returned + adjustment,
      currentBalance: Number(row.currentBalance),
    }];
  }));

  return {
    ingredients: ingredientsResult.rows.map((ingredient) => ({
      ...ingredient,
      quantity: Number(ingredient.quantity),
      minimum: Number(ingredient.minimum),
    })),
    menus,
    menusWithoutRecipe: menus.filter((menu) => !menu.recipe.length),
    summary: ingredientsResult.rows.map((ingredient) => ({
      ingredientId: ingredient.id,
      name: ingredient.name,
      unit: ingredient.unit,
      ...(summaryByIngredient.get(ingredient.id) || {
        opening: 0,
        incoming: 0,
        orderUsage: 0,
        manualUsage: 0,
        waste: 0,
        returned: 0,
        adjustment: 0,
        closing: 0,
        currentBalance: Number(ingredient.quantity),
      }),
    })),
    history: historyResult.rows.map((row) => ({
      ...row,
      quantity: Number(row.quantity),
      balanceAfter: row.balanceAfter === null ? null : Number(row.balanceAfter),
    })),
  };
}

export async function createInventoryIngredient(payload, actor) {
  const name = String(payload.name || "").trim();
  const unit = String(payload.unit || "").trim();
  if (!name || name.length > 100) throw new Error("Nama bahan wajib diisi (maksimal 100 karakter).");
  if (!unit || unit.length > 20) throw new Error("Satuan wajib diisi (maksimal 20 karakter).");
  const initial = quantityValue(payload.initialQuantity, "Stok awal");
  const minimum = quantityValue(payload.minimum, "Batas minimum");
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const ingredientId = randomUUID();
    await client.query(`
      INSERT INTO "Ingredient" ("id","name","unit","quantity","minimum","updatedAt")
      VALUES ($1,$2,$3,$4,$5,$6)
    `, [ingredientId, name, unit, quantityText(initial), quantityText(minimum), new Date()]);
    await insertMovement(client, {
      ingredientId,
      quantity: initial,
      balanceAfter: initial,
      type: "STOK_AWAL",
      note: "Saldo awal persediaan",
      actor,
    });
    await client.query(`
      INSERT INTO "AuditLog" ("id","action","detail","createdAt")
      VALUES ($1,'PERSEDIAAN',$2,$3)
    `, [randomUUID(), `Menambahkan bahan ${name} (${actor || "Admin"})`, new Date()]);
    await client.query("COMMIT");
    return { id: ingredientId, name, unit, quantity: initial, minimum };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function updateInventoryMinimum(payload, actor) {
  const ingredientId = String(payload.ingredientId || "");
  if (!ingredientId) throw new Error("Bahan wajib dipilih.");
  const minimum = quantityValue(payload.minimum, "Batas minimum");
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query(`
      UPDATE "Ingredient" SET "minimum"=$1,"updatedAt"=$2
      WHERE "id"=$3
      RETURNING "name"
    `, [quantityText(minimum), new Date(), ingredientId]);
    if (!result.rowCount) throw new Error("Bahan tidak ditemukan.");
    await client.query(`
      INSERT INTO "AuditLog" ("id","action","detail","createdAt")
      VALUES ($1,'PERSEDIAAN',$2,$3)
    `, [randomUUID(), `Mengubah batas minimum ${result.rows[0].name} menjadi ${minimum} oleh ${actor || "Admin"}`, new Date()]);
    await client.query("COMMIT");
    return { ingredientId, minimum };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function recordInventoryMovement(payload, actor) {
  const supportedTypes = new Set(["STOK_MASUK", "PEMAKAIAN_MANUAL", "TERBUANG", "OPNAME"]);
  if (!supportedTypes.has(payload.type)) throw new Error("Jenis transaksi persediaan tidak valid.");
  const ingredientId = String(payload.ingredientId || "");
  const note = String(payload.note || "").trim();
  if (!ingredientId) throw new Error("Bahan wajib dipilih.");
  if (!note || note.length > 500) throw new Error("Catatan wajib diisi (maksimal 500 karakter).");
  const amount = quantityValue(payload.quantity, "Jumlah");
  if (payload.type !== "OPNAME" && amount <= 0) throw new Error("Jumlah transaksi harus lebih dari nol.");

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const ingredientResult = await client.query(`
      SELECT "id","name","unit","quantity" FROM "Ingredient" WHERE "id"=$1 FOR UPDATE
    `, [ingredientId]);
    if (!ingredientResult.rowCount) throw new Error("Bahan tidak ditemukan.");
    const ingredient = ingredientResult.rows[0];
    const current = Number(ingredient.quantity);
    const change = payload.type === "STOK_MASUK"
      ? amount
      : payload.type === "OPNAME"
        ? amount - current
        : -amount;
    const next = Number((current + change).toFixed(3));
    if (next < 0) {
      throw new Error(`Stok ${ingredient.name} tidak cukup. Tersedia ${current} ${ingredient.unit}.`);
    }

    await client.query(`
      UPDATE "Ingredient" SET "quantity"=$1,"updatedAt"=$2 WHERE "id"=$3
    `, [quantityText(next), new Date(), ingredientId]);
    await insertMovement(client, {
      ingredientId,
      quantity: change,
      balanceAfter: next,
      type: payload.type,
      note,
      actor,
    });
    await client.query(`
      INSERT INTO "AuditLog" ("id","action","detail","createdAt")
      VALUES ($1,'PERSEDIAAN',$2,$3)
    `, [randomUUID(), `${payload.type}: ${ingredient.name} (${change >= 0 ? "+" : ""}${change} ${ingredient.unit}) oleh ${actor || "Admin"}`, new Date()]);
    await client.query("COMMIT");
    return { ingredientId, balance: next, change };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function saveMenuRecipe(payload, actor) {
  const menuId = String(payload.menuId || "");
  if (!menuId || !Array.isArray(payload.items) || !payload.items.length) {
    throw new Error("Pilih menu dan masukkan minimal satu bahan resep.");
  }
  const items = payload.items.map((item) => ({
    ingredientId: String(item.ingredientId || ""),
    quantity: quantityValue(item.quantity, "Takaran resep"),
  }));
  if (items.some((item) => !item.ingredientId || item.quantity <= 0)) {
    throw new Error("Setiap bahan resep harus memiliki takaran lebih dari nol.");
  }
  if (new Set(items.map((item) => item.ingredientId)).size !== items.length) {
    throw new Error("Bahan yang sama tidak boleh dimasukkan lebih dari sekali.");
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const menuResult = await client.query(`SELECT "name" FROM "Menu" WHERE "id"=$1`, [menuId]);
    if (!menuResult.rowCount) throw new Error("Menu tidak ditemukan.");
    const ingredientIds = items.map((item) => item.ingredientId);
    const ingredientsResult = await client.query(`
      SELECT "id" FROM "Ingredient" WHERE "id"=ANY($1::text[])
    `, [ingredientIds]);
    if (ingredientsResult.rowCount !== ingredientIds.length) throw new Error("Salah satu bahan tidak ditemukan.");
    await client.query(`DELETE FROM "MenuIngredient" WHERE "menuId"=$1`, [menuId]);
    for (const item of items) {
      await client.query(`
        INSERT INTO "MenuIngredient" ("id","menuId","ingredientId","quantity")
        VALUES ($1,$2,$3,$4)
      `, [randomUUID(), menuId, item.ingredientId, quantityText(item.quantity)]);
    }
    await client.query(`
      INSERT INTO "AuditLog" ("id","action","detail","createdAt")
      VALUES ($1,'RESEP',$2,$3)
    `, [randomUUID(), `Memperbarui resep ${menuResult.rows[0].name} oleh ${actor || "Admin"}`, new Date()]);
    await client.query("COMMIT");
    return { menuId, itemCount: items.length, updatedBy: actor || null };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function consumeInventoryForOrder(client, { orderId, orderNumber, items }) {
  const menuIds = [...new Set(items.map((item) => item.menuId))];
  if (!menuIds.length) return;
  const recipeResult = await client.query(`
    SELECT mi."menuId",mi."ingredientId",mi."quantity",i."name",i."unit"
    FROM "MenuIngredient" mi
    JOIN "Ingredient" i ON i."id"=mi."ingredientId"
    WHERE mi."menuId"=ANY($1::text[])
    ORDER BY mi."ingredientId"
  `, [menuIds]);
  const recipesByMenu = new Map();
  const requiredByIngredient = new Map();
  for (const recipe of recipeResult.rows) {
    if (!recipesByMenu.has(recipe.menuId)) recipesByMenu.set(recipe.menuId, []);
    recipesByMenu.get(recipe.menuId).push(recipe);
  }
  for (const item of items) {
    for (const recipe of recipesByMenu.get(item.menuId) || []) {
      const current = requiredByIngredient.get(recipe.ingredientId) || {
        name: recipe.name,
        unit: recipe.unit,
        quantity: 0,
      };
      current.quantity += Number(recipe.quantity) * item.quantity;
      requiredByIngredient.set(recipe.ingredientId, current);
    }
  }

  const missingRecipes = items.filter((item) => !recipesByMenu.has(item.menuId));
  if (missingRecipes.length) {
    await client.query(`
      INSERT INTO "AuditLog" ("id","action","detail","createdAt")
      VALUES ($1,'PERSEDIAAN',$2,$3)
    `, [
      randomUUID(),
      `Pesanan ${orderNumber} tidak memotong stok untuk menu tanpa resep: ${[...new Set(missingRecipes.map((item) => item.name))].join(", ")}`,
      new Date(),
    ]);
  }
  if (!requiredByIngredient.size) return;

  const ingredientIds = [...requiredByIngredient.keys()].sort();
  const stockResult = await client.query(`
    SELECT "id","name","unit","quantity"
    FROM "Ingredient"
    WHERE "id"=ANY($1::text[])
    ORDER BY "id"
    FOR UPDATE
  `, [ingredientIds]);
  const stockById = new Map(stockResult.rows.map((ingredient) => [ingredient.id, ingredient]));
  for (const ingredientId of ingredientIds) {
    const requirement = requiredByIngredient.get(ingredientId);
    const stock = stockById.get(ingredientId);
    if (!stock) throw new Error(`Bahan resep ${requirement.name} tidak ditemukan.`);
    const needed = Number(requirement.quantity.toFixed(3));
    const available = Number(stock.quantity);
    if (available < needed) {
      throw new Error(`Stok ${stock.name} tidak cukup untuk pesanan. Dibutuhkan ${needed} ${stock.unit}, tersedia ${available} ${stock.unit}.`);
    }
    const balanceAfter = Number((available - needed).toFixed(3));
    await client.query(`
      UPDATE "Ingredient" SET "quantity"=$1,"updatedAt"=$2 WHERE "id"=$3
    `, [quantityText(balanceAfter), new Date(), ingredientId]);
    await insertMovement(client, {
      ingredientId,
      quantity: -needed,
      balanceAfter,
      type: "PEMAKAIAN_PESANAN",
      orderId,
      note: `Pemakaian bahan untuk pesanan ${orderNumber}`,
      actor: "Sistem",
    });
  }
}

export async function restoreInventoryForCancelledOrder(client, { orderId, orderNumber, actor }) {
  const usedResult = await client.query(`
    SELECT it."ingredientId",SUM(-it."quantity") AS "quantity",i."name",i."unit"
    FROM "InventoryTransaction" it
    JOIN "Ingredient" i ON i."id"=it."ingredientId"
    WHERE it."orderId"=$1 AND it."type"='PEMAKAIAN_PESANAN'
    GROUP BY it."ingredientId",i."name",i."unit"
    ORDER BY it."ingredientId"
  `, [orderId]);
  for (const used of usedResult.rows) {
    const amount = Number(Number(used.quantity).toFixed(3));
    const stockResult = await client.query(`
      SELECT "quantity" FROM "Ingredient" WHERE "id"=$1 FOR UPDATE
    `, [used.ingredientId]);
    if (!stockResult.rowCount) throw new Error(`Bahan ${used.name} tidak ditemukan saat mengembalikan stok.`);
    const balanceAfter = Number((Number(stockResult.rows[0].quantity) + amount).toFixed(3));
    await client.query(`
      UPDATE "Ingredient" SET "quantity"=$1,"updatedAt"=$2 WHERE "id"=$3
    `, [quantityText(balanceAfter), new Date(), used.ingredientId]);
    await insertMovement(client, {
      ingredientId: used.ingredientId,
      quantity: amount,
      balanceAfter,
      type: "PEMBATALAN_PESANAN",
      orderId,
      note: `Pengembalian stok karena pesanan ${orderNumber} dibatalkan sebelum diproses`,
      actor,
    });
  }
}
