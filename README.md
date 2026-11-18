# SIPENYET

Sistem pemesanan dan pengelolaan pesanan Ayam Penyet Barokah Bude Yani.

## Menjalankan

```bash
npm install
cp .env.example .env
npm run dev
```

## Akun Demo

- Admin: `admin@sipenyet.id` / `admin123`
- Dapur: `dapur@sipenyet.id` / `dapur123`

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
