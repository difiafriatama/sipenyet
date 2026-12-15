# SIPENYET

Sistem pemesanan dan pengelolaan pesanan Ayam Penyet Barokah Bude Yani.

## Menjalankan

```bash
npm install
cp .env.example .env
npm run dev
```

## Halaman

- Pelanggan: `/`
- Checkout: `/checkout`
- Login internal: `/login`
- Dashboard admin: `/admin`
- Dashboard dapur: `/dapur`

## Database

Isi `DATABASE_URL` pada `.env`, lalu jalankan:

```bash
npm run prisma:generate
npm run prisma:migrate
npm run prisma:seed
```

### Persediaan Bahan

Persediaan menggunakan ledger append-only: transaksi lama tidak diedit atau dihapus. Buat backup database, lalu terapkan `migration-v3.sql` satu kali pada database yang sudah memakai `migration.sql` dan `migration-v2.sql` (bisa melalui `psql` atau Query Tool pgAdmin). Setelah migrasi, jalankan `npm run prisma:generate` dan restart aplikasi.

Untuk mengisi data persediaan dan 14 resep dari panduan SIPENYET v3, jalankan `npm run prisma:seed:inventory` setelah migrasi. Perintah ini idempoten: bahan yang sudah ada tidak direset, batas minimum diselaraskan, dan tambahan Beras 100 kg hanya dilakukan sekali jika saldo tepat 80 kg. Saldo awal dicatat di ledger. Delapan item operasional opsional juga dimasukkan untuk pelacakan fisik; estimasi biaya dokumen tidak dicatat sebagai pengeluaran aktual. Seed penuh (`npm run prisma:seed`) turut memuat data persediaan dan resep.

Di dashboard admin, tambahkan bahan beserta saldo awal dan satuan dasarnya, lalu atur takaran bahan untuk setiap menu. Gunakan satu satuan dasar yang sama pada stok dan resep, misalnya `gram` untuk keduanya. Stok resep akan dikurangi ketika pesanan dibuat. Jika stok bahan untuk resep tidak cukup, checkout ditolak dengan informasi bahan dan jumlah yang tersedia. Menu aktif yang belum memiliki resep tetap dapat dipesan, tetapi belum mengurangi stok dan akan ditandai di halaman Persediaan sampai resepnya dilengkapi.

Perubahan manual dicatat sebagai transaksi **Barang masuk**, **Pemakaian manual**, **Terbuang / rusak**, atau **Stok opname**. Opname meminta jumlah fisik, lalu menyimpan selisih terhadap saldo sistem sebagai transaksi baru. Riwayat tidak dapat diedit atau dihapus. Pembatalan sebelum pesanan diproses menambahkan transaksi pengembalian; pesanan yang dibatalkan setelah mulai diproses tidak otomatis mengembalikan bahan ke stok. Pesanan QRIS yang kedaluwarsa sebelum diproses juga dibatalkan dan stoknya dikembalikan; pembersihan dilakukan saat checkout atau saat admin membuka halaman Persediaan.

### Biaya Operasional dan Laporan Keuangan

Admin dapat mencatat, mengedit, dan menghapus biaya operasional. Setiap perubahan biaya dan entri Audit Log disimpan dalam satu transaksi database. Ringkasan menampilkan pengeluaran hari ini dan bulan berjalan; filter kategori juga menghitung ulang total tabel yang sedang ditampilkan.

Rekap Penjualan menyediakan rentang **Hari Ini**, **Minggu Ini** (Senin–Minggu), **Bulan Ini**, dan tanggal khusus. Pendapatan kotor hanya menjumlahkan pembayaran berstatus `DIBAYAR`; pesanan dengan pembayaran belum lunas tetap tercantum di tabel transaksi, tetapi tidak menambah pendapatan. Pengeluaran dihitung dari tanggal pada `OperationalExpense`; pendapatan bersih adalah pendapatan kotor dikurangi pengeluaran. Closing Harian langsung mencatat penjualan lunas dan biaya untuk hari ini dalam zona waktu `Asia/Jakarta`, menampilkan hasilnya serta riwayat closing, dan hanya dapat dicatat sekali per hari. Tanggal serta status tombol diperbarui otomatis saat pergantian hari WIB. Angka hasil mengikuti data transaksi terbaru pada tanggal tersebut.

Implementasi laporan menggunakan agregasi SQL melalui koneksi PostgreSQL `pg` yang sudah dipakai aplikasi (kolom sesuai model `Order`, `Payment`, `OperationalExpense`, dan `DailyClosing` di Prisma schema); aplikasi ini belum memakai Prisma Client untuk query runtime.

### Zona Waktu Keuangan

Laporan keuangan memakai `Asia/Jakarta` (WIB). Sebelum memakai versi ini, backup database lalu jalankan `migration-v4.sql` satu kali setelah `migration.sql` dan `migration-v2.sql` (serta `migration-v3.sql` jika dipakai). Migrasi ini mengubah `Order.createdAt` menjadi `TIMESTAMPTZ` dengan menafsirkan timestamp lama sebagai waktu lokal Jakarta, dan mengubah tanggal biaya/closing menjadi tipe `DATE` agar tidak bergeser akibat konversi zona waktu. Setelah migrasi, jalankan `npm run prisma:generate` dan restart aplikasi.

## Konfigurasi QRIS Dinamis

Isi variabel berikut pada `.env` menggunakan kredensial gateway yang dipilih:

```env
PAYMENT_GATEWAY_BASE_URL="https://api-gateway.example.com"
PAYMENT_GATEWAY_API_KEY="secret-key-gateway"
PAYMENT_GATEWAY_WEBHOOK_SECRET="secret-verifikasi-webhook"
```

Saat checkout QRIS:

1. Backend membuat transaksi QRIS baru untuk pesanan tersebut.
2. Gateway mengembalikan `transactionId`, konten QR dinamis, dan batas waktu.
3. QR ditampilkan pada halaman pembayaran pelanggan.
4. Gateway mengirim webhook ke `/api/payments/webhook`.
5. Backend memverifikasi secret/signature dan memperbarui status pembayaran.

### Integrasi DOKU QRIS Dinamis

Mode `DOKU` membuat QRIS dinamis melalui DOKU SNAP. Total dihitung ulang oleh backend dari harga menu di database, lalu dikirim ke DOKU sebagai nominal transaksi. QR yang dikembalikan DOKU ditampilkan di halaman pesanan pelanggan.

Sebelum mengaktifkan integrasi:

1. Verifikasi akun dan aktifkan layanan QRIS di DOKU Dashboard sampai disetujui.
2. Ambil Client ID dan Secret Key dari halaman API Keys.
3. Buat pasangan kunci RSA merchant dan daftarkan public key di DOKU; simpan private key di luar repository.
4. Siapkan Merchant ID QRIS, Terminal ID, dan kode pos merchant dari DOKU.
5. Isi konfigurasi berikut di `.env` lokal. Jangan commit atau membagikan credential.

```env
PAYMENT_GATEWAY_MODE="DOKU"
DOKU_ENV="SANDBOX"
DOKU_CLIENT_ID="client-id-dari-doku"
DOKU_SECRET_KEY="secret-key-dari-doku"
DOKU_PRIVATE_KEY_PATH="C:/secure/doku-merchant-private.pem"
DOKU_PRIVATE_KEY_PASSPHRASE=""
DOKU_MERCHANT_ID="merchant-id-qris"
DOKU_TERMINAL_ID="terminal-id-qris"
DOKU_POSTAL_CODE="12345"
```

Uji transaksi menggunakan kredensial sandbox dan simulator DOKU terlebih dahulu. Agar status pembayaran diperbarui melalui notifikasi, URL `/api/payments/webhook` harus dapat dijangkau DOKU melalui internet dan didaftarkan sebagai Notification URL QRIS. Untuk production, gunakan domain HTTPS publik dan ubah `DOKU_ENV` menjadi `PRODUCTION`.

### Mode Beta TANPA Gateway Eksternal

Untuk pengujian lokal, `.env` dapat memakai:

```env
PAYMENT_GATEWAY_MODE="BETA"
PAYMENT_GATEWAY_API_KEY="beta-sipenyet"
PAYMENT_GATEWAY_BASE_URL="http://localhost:3000"
PAYMENT_GATEWAY_WEBHOOK_SECRET=""
```

Mode beta menghasilkan QR unik untuk setiap pesanan. Pada halaman status/pembayaran tersedia tombol:

- `Simulasi Dibayar`
- `Simulasi Gagal`
