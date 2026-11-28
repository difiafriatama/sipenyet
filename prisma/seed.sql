INSERT INTO "Category" ("id", "name") VALUES
  ('category-ayam', 'Ayam'),
  ('category-ikan', 'Ikan'),
  ('category-pendamping', 'Pendamping'),
  ('category-minuman', 'Minuman')
ON CONFLICT ("id") DO NOTHING;

INSERT INTO "User" ("id", "name", "email", "password", "role", "active", "updatedAt")
VALUES
  ('u-admin', 'Admin Warung', 'admin@sipenyet.id', '$2b$12$nDo4d7CU9BDcW8mldQEafezANY6kz23MnI6sosoNUS3c.5CcO3jN.', 'ADMIN', true, CURRENT_TIMESTAMP),
  ('u-dapur', 'Staf Dapur', 'dapur@sipenyet.id', '$2b$12$GYx0Uj3dU9hh9gecw7S8CuW5lEtDXjyk2vxkvZyabIBKybZzKcxuK', 'DAPUR', true, CURRENT_TIMESTAMP)
ON CONFLICT ("email") DO NOTHING;

DELETE FROM "Menu" m
WHERE m."id" IN ('menu-ayam-original', 'menu-1', 'menu-2', 'menu-3', 'menu-4', 'menu-5', 'menu-6', 'menu-7', 'menu-8')
  AND NOT EXISTS (
    SELECT 1 FROM "OrderItem" oi WHERE oi."menuId" = m."id"
  );

UPDATE "Menu"
SET "available" = false
WHERE "id" IN ('menu-ayam-original', 'menu-1', 'menu-2', 'menu-3', 'menu-4', 'menu-5', 'menu-6', 'menu-7', 'menu-8');

INSERT INTO "Menu" ("id", "name", "description", "price", "image", "available", "categoryId")
VALUES
  ('menu-ayam-penyet', 'Ayam Penyet', 'Ayam goreng dengan sambal, lalapan, dan nasi putih.', 12000, '/menus/ayam-penyet.webp', true, 'category-ayam'),
  ('menu-ayam-kremes', 'Ayam Kremes', 'Ayam goreng renyah dengan kremesan, sambal, lalapan, dan nasi.', 12000, '/menus/ayam-kremes.webp', true, 'category-ayam'),
  ('menu-ayam-geprek', 'Ayam Geprek', 'Ayam geprek dengan sambal, lalapan, dan nasi putih.', 12000, '/menus/ayam-geprek.webp', true, 'category-ayam'),
  ('menu-lele-goreng', 'Lele Goreng', 'Lele goreng dengan sambal, lalapan, dan nasi putih.', 13000, '/menus/lele-goreng.webp', true, 'category-ikan'),
  ('menu-nasi', 'Nasi', 'Nasi putih hangat.', 3000, '/menus/nasi.webp', true, 'category-pendamping'),
  ('menu-tahu-tempe', 'Tahu dan Tempe', 'Tahu dan tempe goreng.', 1000, '/menus/tahu-dan-tempe.webp', true, 'category-pendamping'),
  ('menu-es-kosong', 'Es Kosong', 'Air putih dingin dengan es batu.', 1000, '/menus/es-kosong.webp', true, 'category-minuman'),
  ('menu-jeruk-peras', 'Jeruk Peras', 'Minuman jeruk peras segar, disajikan dingin.', 5000, '/menus/jeruk-peras.webp', true, 'category-minuman'),
  ('menu-kopi-dingin', 'Kopi Dingin', 'Kopi dingin dengan es.', 7000, '/menus/kopi-dingin.webp', true, 'category-minuman'),
  ('menu-kopi-panas', 'Kopi Panas', 'Kopi panas yang diseduh hangat.', 5000, '/menus/kopi-panas.webp', true, 'category-minuman'),
  ('menu-susu-dingin', 'Susu Dingin', 'Susu dingin dengan es.', 7000, '/menus/susu-dingin.webp', true, 'category-minuman'),
  ('menu-susu-panas', 'Susu Panas', 'Susu hangat.', 7000, '/menus/susu-panas.webp', true, 'category-minuman'),
  ('menu-teh-dingin', 'Teh Dingin', 'Teh manis dingin dengan es.', 4000, '/menus/teh-dingin.webp', true, 'category-minuman'),
  ('menu-teh-hangat', 'Teh Hangat', 'Teh manis hangat.', 4000, '/menus/teh-hangat.webp', true, 'category-minuman')
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "description" = EXCLUDED."description",
  "price" = EXCLUDED."price",
  "image" = EXCLUDED."image",
  "available" = EXCLUDED."available",
  "categoryId" = EXCLUDED."categoryId";

INSERT INTO "StoreSetting" ("id", "name", "address", "openTime", "closeTime", "qrUrl")
VALUES ('store', 'Ayam Penyet Barokah Bude Yani', 'Jl. Raya Barokah', '08:00', '21:00', 'http://localhost:3000')
ON CONFLICT ("id") DO NOTHING;
