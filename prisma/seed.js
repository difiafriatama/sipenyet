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

async function main() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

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
    await client.query("COMMIT");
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
