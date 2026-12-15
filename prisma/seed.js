const { randomUUID } = require("crypto");
const { Pool } = require("pg");

const categories = [
  { id: "category-ayam", name: "Ayam" },
  { id: "category-ikan", name: "Ikan" },
  { id: "category-pendamping", name: "Pendamping" },
  { id: "category-minuman", name: "Minuman" },
];

const menus = [
  { id: "menu-ayam-penyet", name: "Ayam Penyet", description: "Ayam goreng dengan sambal, lalapan, dan nasi putih.", price: 12000, categoryId: "category-ayam", image: "/menus/ayam-penyet.webp" },
  { id: "menu-ayam-kremes", name: "Ayam Kremes", description: "Ayam goreng renyah dengan kremesan, sambal, lalapan, dan nasi.", price: 12000, categoryId: "category-ayam", image: "/menus/ayam-kremes.webp" },
  { id: "menu-ayam-geprek", name: "Ayam Geprek", description: "Ayam geprek dengan sambal, lalapan, dan nasi putih.", price: 12000, categoryId: "category-ayam", image: "/menus/ayam-geprek.webp" },
  { id: "menu-lele-goreng", name: "Lele Goreng", description: "Lele goreng dengan sambal, lalapan, dan nasi putih.", price: 13000, categoryId: "category-ikan", image: "/menus/lele-goreng.webp" },
  { id: "menu-nasi", name: "Nasi", description: "Nasi putih hangat.", price: 3000, categoryId: "category-pendamping", image: "/menus/nasi.webp" },
  { id: "menu-tahu-tempe", name: "Tahu dan Tempe", description: "Tahu dan tempe goreng.", price: 1000, categoryId: "category-pendamping", image: "/menus/tahu-dan-tempe.webp" },
  { id: "menu-es-kosong", name: "Es Kosong", description: "Air putih dingin dengan es batu.", price: 1000, categoryId: "category-minuman", image: "/menus/es-kosong.webp" },
  { id: "menu-jeruk-peras", name: "Jeruk Peras", description: "Minuman jeruk peras segar, disajikan dingin.", price: 5000, categoryId: "category-minuman", image: "/menus/jeruk-peras.webp" },
  { id: "menu-kopi-dingin", name: "Kopi Dingin", description: "Kopi dingin dengan es.", price: 7000, categoryId: "category-minuman", image: "/menus/kopi-dingin.webp" },
  { id: "menu-kopi-panas", name: "Kopi Panas", description: "Kopi panas yang diseduh hangat.", price: 5000, categoryId: "category-minuman", image: "/menus/kopi-panas.webp" },
  { id: "menu-susu-dingin", name: "Susu Dingin", description: "Susu dingin dengan es.", price: 7000, categoryId: "category-minuman", image: "/menus/susu-dingin.webp" },
  { id: "menu-susu-panas", name: "Susu Panas", description: "Susu hangat.", price: 7000, categoryId: "category-minuman", image: "/menus/susu-panas.webp" },
  { id: "menu-teh-dingin", name: "Teh Dingin", description: "Teh manis dingin dengan es.", price: 4000, categoryId: "category-minuman", image: "/menus/teh-dingin.webp" },
  { id: "menu-teh-hangat", name: "Teh Hangat", description: "Teh manis hangat.", price: 4000, categoryId: "category-minuman", image: "/menus/teh-hangat.webp" },
];

const inventoryIngredients = [
  { id: "ingredient-ayam-potong", name: "Ayam potong", unit: "potong", quantity: 60, minimum: 15 },
  { id: "ingredient-ikan-lele", name: "Ikan lele", unit: "ekor", quantity: 24, minimum: 6 },
  { id: "ingredient-tahu", name: "Tahu", unit: "potong", quantity: 30, minimum: 10 },
  { id: "ingredient-tempe", name: "Tempe", unit: "potong", quantity: 100, minimum: 20 },
  { id: "ingredient-cabai-merah", name: "Cabai merah", unit: "gram", quantity: 1000, minimum: 250 },
  { id: "ingredient-cabai-rawit", name: "Cabai rawit", unit: "gram", quantity: 500, minimum: 150 },
  { id: "ingredient-bawang-merah", name: "Bawang merah", unit: "gram", quantity: 1000, minimum: 250 },
  { id: "ingredient-bawang-putih", name: "Bawang putih", unit: "gram", quantity: 500, minimum: 150 },
  { id: "ingredient-tomat", name: "Tomat", unit: "gram", quantity: 1000, minimum: 250 },
  { id: "ingredient-daun-kemangi", name: "Daun kemangi", unit: "gram", quantity: 500, minimum: 100 },
  { id: "ingredient-kol", name: "Kol", unit: "gram", quantity: 2000, minimum: 400 },
  { id: "ingredient-timun", name: "Timun", unit: "gram", quantity: 2000, minimum: 400 },
  { id: "ingredient-jeruk-peras", name: "Jeruk peras", unit: "gram", quantity: 3000, minimum: 500 },
  { id: "ingredient-es-batu", name: "Es batu", unit: "gram", quantity: 10000, minimum: 2000 },
  { id: "ingredient-beras", name: "Beras", unit: "kg", quantity: 180, minimum: 30 },
  { id: "ingredient-minyak-goreng", name: "Minyak goreng", unit: "ml", quantity: 60000, minimum: 5000 },
  { id: "ingredient-tepung-terigu", name: "Tepung terigu", unit: "gram", quantity: 10000, minimum: 2000 },
  { id: "ingredient-tepung-tapioka", name: "Tepung tapioka", unit: "gram", quantity: 5000, minimum: 1000 },
  { id: "ingredient-tepung-beras", name: "Tepung beras", unit: "gram", quantity: 5000, minimum: 1000 },
  { id: "ingredient-gula-pasir", name: "Gula pasir", unit: "gram", quantity: 20000, minimum: 3000 },
  { id: "ingredient-garam", name: "Garam", unit: "gram", quantity: 3000, minimum: 500 },
  { id: "ingredient-kopi-bubuk", name: "Kopi bubuk", unit: "gram", quantity: 3000, minimum: 500 },
  { id: "ingredient-teh", name: "Teh", unit: "gram", quantity: 1000, minimum: 200 },
  { id: "ingredient-susu-kental-manis", name: "Susu kental manis", unit: "gram", quantity: 4440, minimum: 740 },
  { id: "ingredient-susu-cair", name: "Susu cair", unit: "ml", quantity: 6000, minimum: 1000 },
  { id: "ingredient-ketumbar", name: "Ketumbar", unit: "gram", quantity: 1000, minimum: 200 },
  { id: "ingredient-merica-bubuk", name: "Merica bubuk", unit: "gram", quantity: 500, minimum: 100 },
  { id: "ingredient-kaldu-bubuk", name: "Kaldu bubuk", unit: "gram", quantity: 2000, minimum: 300 },
  { id: "ingredient-kunyit", name: "Kunyit", unit: "gram", quantity: 2000, minimum: 300 },
  { id: "ingredient-jahe", name: "Jahe", unit: "gram", quantity: 1000, minimum: 200 },
  { id: "ingredient-lengkuas", name: "Lengkuas", unit: "gram", quantity: 2000, minimum: 300 },
  { id: "ingredient-kemiri", name: "Kemiri", unit: "gram", quantity: 1000, minimum: 200 },
  { id: "ingredient-serai", name: "Serai", unit: "ikat", quantity: 10, minimum: 2 },
  { id: "ingredient-daun-salam", name: "Daun salam", unit: "ikat", quantity: 5, minimum: 1 },
  { id: "ingredient-daun-jeruk", name: "Daun jeruk", unit: "gram", quantity: 1000, minimum: 200 },
  { id: "ingredient-kerupuk", name: "Kerupuk", unit: "gram", quantity: 15000, minimum: 2000 },
  { id: "ingredient-kecap-manis", name: "Kecap manis", unit: "ml", quantity: 3120, minimum: 520 },
  { id: "ingredient-saus-sambal", name: "Saus sambal", unit: "ml", quantity: 2040, minimum: 340 },
  { id: "ingredient-saus-tomat", name: "Saus tomat", unit: "ml", quantity: 1020, minimum: 340 },
  { id: "ingredient-bawang-goreng", name: "Bawang goreng", unit: "gram", quantity: 2000, minimum: 300 },
  { id: "ingredient-asam-jawa", name: "Asam jawa", unit: "bungkus", quantity: 2, minimum: 1 },
  { id: "ingredient-margarin", name: "Margarin", unit: "gram", quantity: 2000, minimum: 400 },
  { id: "ingredient-gas-lpg-3kg", name: "Gas LPG 3 kg", unit: "tabung", quantity: 15, minimum: 3 },
  { id: "ingredient-air-galon", name: "Air galon", unit: "galon", quantity: 30, minimum: 5 },
  { id: "ingredient-plastik-bungkus", name: "Plastik bungkus", unit: "lembar", quantity: 500, minimum: 100 },
  { id: "ingredient-kertas-nasi", name: "Kertas nasi", unit: "lembar", quantity: 2500, minimum: 400 },
  { id: "ingredient-gelas-plastik", name: "Gelas plastik", unit: "pcs", quantity: 250, minimum: 50 },
  { id: "ingredient-sedotan", name: "Sedotan", unit: "pcs", quantity: 750, minimum: 150 },
  { id: "ingredient-tisu", name: "Tisu", unit: "lembar", quantity: 2500, minimum: 500 },
  { id: "ingredient-sabun-cuci-piring", name: "Sabun cuci piring", unit: "ml", quantity: 2600, minimum: 500 },
];

const menuRecipes = [
  { menu: "Ayam Geprek", items: [["Ayam potong", 1], ["Tepung terigu", 40], ["Tepung beras", 10], ["Minyak goreng", 50], ["Cabai rawit", 15], ["Bawang putih", 5], ["Timun", 20], ["Kol", 20], ["Daun kemangi", 5]] },
  { menu: "Ayam Kremes", items: [["Ayam potong", 1], ["Tepung tapioka", 30], ["Tepung beras", 15], ["Minyak goreng", 50], ["Cabai merah", 15], ["Cabai rawit", 5], ["Tomat", 15], ["Timun", 20], ["Kol", 20], ["Daun kemangi", 5]] },
  { menu: "Ayam Penyet", items: [["Ayam potong", 1], ["Minyak goreng", 40], ["Cabai merah", 15], ["Cabai rawit", 5], ["Bawang merah", 10], ["Bawang putih", 5], ["Tomat", 20], ["Timun", 20], ["Kol", 20], ["Daun kemangi", 5]] },
  { menu: "Lele Goreng", items: [["Ikan lele", 1], ["Minyak goreng", 40], ["Cabai merah", 15], ["Cabai rawit", 5], ["Tomat", 20], ["Timun", 20], ["Kol", 20], ["Daun kemangi", 5]] },
  { menu: "Tahu dan Tempe", items: [["Tahu", 1], ["Tempe", 1], ["Minyak goreng", 25]] },
  { menu: "Nasi", items: [["Beras", 0.15]] },
  { menu: "Es Kosong", items: [["Es batu", 150]] },
  { menu: "Jeruk Peras", items: [["Jeruk peras", 100], ["Gula pasir", 25], ["Es batu", 120]] },
  { menu: "Kopi Dingin", items: [["Kopi bubuk", 12], ["Gula pasir", 20], ["Es batu", 120]] },
  { menu: "Kopi Panas", items: [["Kopi bubuk", 12], ["Gula pasir", 20]] },
  { menu: "Susu Dingin", items: [["Susu kental manis", 40], ["Es batu", 120]] },
  { menu: "Susu Panas", items: [["Susu kental manis", 40]] },
  { menu: "Teh Dingin", items: [["Teh", 5], ["Gula pasir", 25], ["Es batu", 120]] },
  { menu: "Teh Hangat", items: [["Teh", 5], ["Gula pasir", 25]] },
];

function normalizedName(name) {
  return name.trim().toLowerCase();
}

async function writeAudit(client, action, detail) {
  await client.query(`
    INSERT INTO "AuditLog" ("id","action","detail","createdAt")
    VALUES ($1,$2,$3,$4)
  `, [randomUUID(), action, detail, new Date()]);
}

async function insertSeedMovement(client, { id, ingredientId, quantity, balanceAfter, type, note }) {
  await client.query(`
    INSERT INTO "InventoryTransaction"
      ("id","ingredientId","quantity","balanceAfter","type","createdBy","note","createdAt")
    VALUES ($1,$2,$3,$4,$5,'Sistem',$6,$7)
    ON CONFLICT ("id") DO NOTHING
  `, [id, ingredientId, quantity, balanceAfter, type, note, new Date()]);
}

async function seedInventory(client) {
  const seededNames = new Set(inventoryIngredients.map((ingredient) => normalizedName(ingredient.name)));
  const existingResult = await client.query(`
    SELECT "id","name","unit","quantity","minimum"
    FROM "Ingredient"
    FOR UPDATE
  `);
  const ingredientsByName = new Map();
  for (const ingredient of existingResult.rows) {
    const key = normalizedName(ingredient.name);
    if (!seededNames.has(key)) continue;
    if (ingredientsByName.has(key)) {
      throw new Error(`Nama bahan ganda di database: ${ingredient.name}.`);
    }
    ingredientsByName.set(key, ingredient);
  }

  const summary = { ingredientsAdded: 0, minimumsUpdated: 0, riceAdjusted: false, recipesUpdated: 0 };
  for (const ingredient of inventoryIngredients) {
    let existing = ingredientsByName.get(normalizedName(ingredient.name));
    if (existing) {
      if (existing.unit.trim().toLowerCase() !== ingredient.unit.toLowerCase()) {
        throw new Error(`Satuan ${ingredient.name} di database (${existing.unit}) berbeda dari dokumen (${ingredient.unit}); data tidak diubah.`);
      }
      if (Number(existing.minimum) !== ingredient.minimum) {
        await client.query(`
          UPDATE "Ingredient" SET "minimum"=$1,"updatedAt"=$2 WHERE "id"=$3
        `, [ingredient.minimum, new Date(), existing.id]);
        summary.minimumsUpdated += 1;
      }
      if (ingredient.name === "Beras" && Number(existing.quantity) === 80) {
        const topUpId = "inventory-beras-document-topup-v3";
        const movementResult = await client.query(`SELECT "id" FROM "InventoryTransaction" WHERE "id"=$1`, [topUpId]);
        if (!movementResult.rowCount) {
          await client.query(`
            UPDATE "Ingredient" SET "quantity"=180,"updatedAt"=$1 WHERE "id"=$2
          `, [new Date(), existing.id]);
          await insertSeedMovement(client, {
            id: topUpId,
            ingredientId: existing.id,
            quantity: 100,
            balanceAfter: 180,
            type: "STOK_MASUK",
            note: "Penambahan 100 kg sesuai panduan persediaan SIPENYET v3",
          });
          summary.riceAdjusted = true;
          existing = { ...existing, quantity: 180 };
        }
      }
      ingredientsByName.set(normalizedName(ingredient.name), existing);
      continue;
    }

    await client.query(`
      INSERT INTO "Ingredient" ("id","name","unit","quantity","minimum","updatedAt")
      VALUES ($1,$2,$3,$4,$5,$6)
    `, [ingredient.id, ingredient.name, ingredient.unit, ingredient.quantity, ingredient.minimum, new Date()]);
    await insertSeedMovement(client, {
      id: `inventory-opening-v3-${ingredient.id}`,
      ingredientId: ingredient.id,
      quantity: ingredient.quantity,
      balanceAfter: ingredient.quantity,
      type: "STOK_AWAL",
      note: "Saldo awal dari panduan persediaan SIPENYET v3",
    });
    const created = { ...ingredient };
    ingredientsByName.set(normalizedName(ingredient.name), created);
    summary.ingredientsAdded += 1;
  }

  const menuResult = await client.query(`SELECT "id","name","available" FROM "Menu"`);
  const menusByName = new Map(menuResult.rows.map((menu) => [normalizedName(menu.name), menu]));
  for (const recipe of menuRecipes) {
    const menu = menusByName.get(normalizedName(recipe.menu));
    if (!menu || !menu.available) {
      throw new Error(`Menu "${recipe.menu}" harus tersedia sebelum resep dapat dimasukkan.`);
    }
    const items = recipe.items.map(([name, quantity]) => {
      const ingredient = ingredientsByName.get(normalizedName(name));
      if (!ingredient) throw new Error(`Bahan resep "${name}" tidak ditemukan.`);
      return { ingredientId: ingredient.id, name, quantity };
    });
    const currentResult = await client.query(`
      SELECT "ingredientId","quantity" FROM "MenuIngredient" WHERE "menuId"=$1
    `, [menu.id]);
    const currentItems = new Map(currentResult.rows.map((item) => [item.ingredientId, Number(item.quantity)]));
    const unchanged = currentItems.size === items.length
      && items.every((item) => currentItems.get(item.ingredientId) === item.quantity);
    if (unchanged) continue;

    await client.query(`DELETE FROM "MenuIngredient" WHERE "menuId"=$1`, [menu.id]);
    for (const item of items) {
      await client.query(`
        INSERT INTO "MenuIngredient" ("id","menuId","ingredientId","quantity")
        VALUES ($1,$2,$3,$4)
      `, [randomUUID(), menu.id, item.ingredientId, item.quantity]);
    }
    await writeAudit(client, "RESEP", `Memuat resep ${recipe.menu} dari panduan persediaan SIPENYET v3`);
    summary.recipesUpdated += 1;
  }

  if (summary.minimumsUpdated || summary.riceAdjusted) {
    await writeAudit(client, "PERSEDIAAN", `Memperbarui batas minimum ${summary.minimumsUpdated} bahan${summary.riceAdjusted ? " dan menambah 100 kg Beras sesuai panduan SIPENYET v3" : ""}`);
  }
  return summary;
}

async function main() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const client = await pool.connect();
  const inventoryOnly = process.argv.includes("--inventory-only");

  try {
    await client.query("BEGIN");

    await client.query(`SELECT pg_advisory_xact_lock(hashtext('sipenyet-inventory-seed-v3')::bigint)`);

    if (!inventoryOnly) {
      for (const category of categories) {
        await client.query(`
          INSERT INTO "Category" ("id", "name")
          VALUES ($1, $2)
          ON CONFLICT ("id") DO UPDATE SET "name" = EXCLUDED."name"
        `, [category.id, category.name]);
      }

      for (const menu of menus) {
        await client.query(`
          INSERT INTO "Menu" ("id", "name", "description", "price", "image", "available", "categoryId")
          VALUES ($1, $2, $3, $4, $5, true, $6)
          ON CONFLICT ("id") DO UPDATE SET
            "name" = EXCLUDED."name",
            "description" = EXCLUDED."description",
            "price" = EXCLUDED."price",
            "image" = EXCLUDED."image",
            "available" = EXCLUDED."available",
            "categoryId" = EXCLUDED."categoryId"
        `, [menu.id, menu.name, menu.description, menu.price, menu.image, menu.categoryId]);
      }

      await client.query(`
        DELETE FROM "Menu" m
        WHERE m."id" = ANY($1::text[])
          AND NOT EXISTS (
            SELECT 1 FROM "OrderItem" oi WHERE oi."menuId" = m."id"
          )
      `, [["menu-ayam-original", "menu-1", "menu-2", "menu-3", "menu-4", "menu-5", "menu-6", "menu-7", "menu-8"]]);

      await client.query(`
        UPDATE "Menu"
        SET "available" = false
        WHERE "id" = ANY($1::text[])
      `, [["menu-ayam-original", "menu-1", "menu-2", "menu-3", "menu-4", "menu-5", "menu-6", "menu-7", "menu-8"]]);
    }

    const summary = await seedInventory(client);
    await client.query("COMMIT");
    console.log(`Persediaan selesai: ${summary.ingredientsAdded} bahan baru, ${summary.minimumsUpdated} batas minimum diperbarui, ${summary.recipesUpdated} resep diperbarui${summary.riceAdjusted ? ", Beras ditambah 100 kg" : ""}.`);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
