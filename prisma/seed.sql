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

INSERT INTO "Menu" ("id", "name", "description", "price", "available", "categoryId")
VALUES
  ('menu-1', 'Ayam Penyet Original', 'Ayam goreng sambal, lalapan segar, dan nasi hangat', 22000, true, 'category-ayam'),
  ('menu-2', 'Ayam Penyet Sambal Ijo', 'Ayam krispi dengan sambal ijo khas', 24000, true, 'category-ayam'),
  ('menu-3', 'Ayam Bakar Madu', 'Ayam bakar madu dengan bumbu gurih', 26000, true, 'category-ayam'),
  ('menu-4', 'Lele Penyet', 'Lele goreng dan sambal tradisional', 20000, true, 'category-ikan'),
  ('menu-5', 'Nila Goreng', 'Nila segar digoreng renyah', 28000, true, 'category-ikan'),
  ('menu-6', 'Tahu Tempe', 'Tahu dan tempe goreng hangat', 8000, true, 'category-pendamping'),
  ('menu-7', 'Es Teh Manis', 'Teh manis dingin segar', 5000, true, 'category-minuman'),
  ('menu-8', 'Es Jeruk', 'Jeruk segar disajikan dingin', 7000, true, 'category-minuman')
ON CONFLICT ("id") DO NOTHING;

INSERT INTO "StoreSetting" ("id", "name", "address", "openTime", "closeTime", "qrUrl")
VALUES ('store', 'Ayam Penyet Barokah Bude Yani', 'Jl. Raya Barokah', '08:00', '21:00', 'http://localhost:3000')
ON CONFLICT ("id") DO NOTHING;
