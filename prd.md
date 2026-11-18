# PRODUCT REQUIREMENTS DOCUMENT (PRD)
# SIPENYET
## Sistem Informasi Pemesanan dan Pengelolaan Pesanan Ayam Penyet Barokah Bude Yani

| Informasi | Keterangan |
|---|---|
| Nama Produk | SIPENYET |
| Jenis Produk | Sistem Informasi Berbasis Web |
| Pengguna | Pelanggan, Admin, dan Dapur |
| Versi Dokumen | 2.0 — Final |
| Tanggal | 18 November 2026 |
| Status | Acuan Pengembangan Sistem |

---

# 1. PRODUCT OVERVIEW

## 1.1 Latar Belakang

SIPENYET merupakan sistem informasi berbasis web yang dirancang untuk membantu proses pemesanan makanan dan pengelolaan operasional Warung Ayam Penyet Barokah Bude Yani.

Sistem ini dikembangkan untuk mempermudah pelanggan dalam melihat menu dan melakukan pemesanan secara online, sekaligus membantu pengelola dalam mengatur pesanan, pembayaran, persediaan, proses dapur, biaya operasional, dan laporan penjualan.

SIPENYET menggunakan satu aplikasi web dengan dua antarmuka utama, yaitu Web Pelanggan dan Web Pengelola. Kedua antarmuka memiliki tampilan dan fungsi berbeda, tetapi tetap terhubung melalui backend dan database yang sama.

## 1.2 Tujuan Produk

1. Mempermudah pelanggan melakukan pemesanan makanan secara online.
2. Mengurangi proses pencatatan pesanan secara manual.
3. Mempercepat penyampaian pesanan dari pelanggan ke bagian Dapur.
4. Mempermudah Admin mengelola transaksi dan operasional warung.
5. Menyediakan informasi pembayaran dan status pesanan secara terstruktur.
6. Membantu pengelolaan persediaan dan biaya operasional.
7. Menyediakan laporan penjualan untuk mendukung evaluasi usaha.
8. Meningkatkan efisiensi operasional melalui sistem yang terintegrasi.

## 1.3 Konsep Utama Sistem

SIPENYET memiliki ketentuan utama berikut:

- Satu aplikasi web dengan dua antarmuka.
- Web Pelanggan tidak memerlukan registrasi atau login.
- Web Pengelola hanya dapat diakses oleh pengguna internal yang login.
- Admin dan Dapur memiliki dashboard serta hak akses berbeda.
- Satu QR Code umum digunakan untuk membuka Web Pelanggan.
- Pelanggan memilih Dine In atau Takeaway saat checkout.
- Pesanan langsung masuk ke dashboard Dapur setelah checkout berhasil.
- Pembayaran tersedia melalui Tunai dan QRIS.
- Status pembayaran dipisahkan dari status pengerjaan pesanan.

---

# 2. USER DAN ACTOR DEFINITION

Sistem memiliki tiga aktor utama.

## 2.1 Pelanggan

Pelanggan merupakan pengguna yang melakukan pemesanan melalui Web Pelanggan.

Hak dan aktivitas:
- Mengakses halaman pelanggan melalui QR Code atau alamat web.
- Melihat daftar menu.
- Memilih makanan dan minuman.
- Mengelola keranjang.
- Melakukan checkout.
- Memilih jenis layanan.
- Memilih metode pembayaran.
- Mendapatkan nomor pesanan.
- Melacak status pesanan.

Pelanggan tidak perlu membuat akun, melakukan registrasi, atau login.

## 2.2 Admin

Admin merupakan pengguna internal yang bertanggung jawab mengelola dan mengawasi operasional warung.

Hak dan aktivitas:
- Mengakses Dashboard Admin.
- Mengelola pesanan.
- Memantau proses Dapur.
- Mengelola pembayaran.
- Mengelola menu dan kategori.
- Mengelola persediaan.
- Mencatat biaya operasional.
- Melihat laporan penjualan.
- Melakukan closing harian.
- Melihat Audit Log.
- Mengelola akun pengguna.
- Mengatur QR Code dan konfigurasi sistem.

Admin wajib login.

## 2.3 Dapur

Dapur merupakan pengguna internal yang bertanggung jawab menerima dan memproses pesanan makanan.

Hak dan aktivitas:
- Mengakses Dashboard Dapur.
- Melihat antrean pesanan.
- Melihat detail pesanan.
- Memperbarui status pengerjaan.
- Mendapatkan notifikasi pesanan baru.
- Menggunakan fitur bantuan suara.

Dapur wajib login dan hanya mendapatkan akses terhadap fitur yang berkaitan dengan proses pengerjaan pesanan.

---

# 3. ARSITEKTUR APLIKASI

## 3.1 Konsep Satu Aplikasi dengan Dua Antarmuka

SIPENYET tidak dibuat sebagai dua proyek aplikasi yang terpisah.

Sistem menggunakan satu proyek Next.js dengan dua kelompok antarmuka:

**A. Web Pelanggan**
Digunakan pelanggan untuk melihat menu, memesan makanan, melakukan pembayaran, dan melacak pesanan.

**B. Web Pengelola**
Digunakan Admin dan Dapur untuk mengelola serta memantau operasional warung.

Kedua antarmuka menggunakan:
- Satu proyek Next.js.
- Satu backend/API.
- Satu database PostgreSQL.
- Satu sistem autentikasi untuk pengguna internal.
- Pembagian hak akses berdasarkan role.

## 3.2 Struktur URL

Contoh struktur alamat halaman:

| Path | Pengguna | Fungsi |
|---|---|---|
| `/` | Pelanggan | Halaman utama |
| `/menu` | Pelanggan | Daftar menu |
| `/menu/[id]` | Pelanggan | Detail menu |
| `/cart` | Pelanggan | Keranjang |
| `/checkout` | Pelanggan | Checkout |
| `/payment/[orderId]` | Pelanggan | Informasi pembayaran |
| `/tracking` | Pelanggan | Pelacakan pesanan |
| `/login` | Internal | Login Admin dan Dapur |
| `/admin` | Admin | Dashboard Admin |
| `/admin/orders` | Admin | Manajemen pesanan |
| `/admin/kitchen` | Admin | Monitoring Dapur |
| `/admin/payments` | Admin | Pembayaran |
| `/admin/transactions` | Admin | Riwayat transaksi |
| `/admin/menu` | Admin | Kelola menu |
| `/admin/inventory` | Admin | Persediaan |
| `/admin/expenses` | Admin | Biaya operasional |
| `/admin/reports` | Admin | Rekap penjualan |
| `/admin/closing` | Admin | Closing harian |
| `/admin/audit-logs` | Admin | Audit Log |
| `/admin/users` | Admin | Kelola pengguna |
| `/admin/settings` | Admin | Pengaturan sistem |
| `/admin/qr-code` | Admin | Pengaturan QR Code |
| `/dapur` | Dapur | Dashboard Dapur |
| `/dapur/orders` | Dapur | Antrean pesanan |

Path tersebut merupakan rancangan awal dan dapat disesuaikan saat implementasi tanpa mengubah pembagian fungsi sistem.

## 3.3 Gambaran Arsitektur

Alur hubungan antarkomponen:

Web Pelanggan dan Web Pengelola → Backend/API Next.js → Prisma ORM → PostgreSQL.

Payment Gateway QRIS terhubung ke backend melalui proses pembuatan transaksi dan webhook pembayaran.

Dengan demikian, data pesanan yang dibuat pelanggan dapat ditampilkan pada dashboard Admin dan Dapur tanpa perlu memindahkan data secara manual.

---

# 4. WEB PELANGGAN

## 4.1 Tujuan

Web Pelanggan digunakan untuk memberikan pengalaman pemesanan makanan yang mudah, sederhana, dan dapat diakses melalui smartphone maupun desktop.

## 4.2 Halaman Utama

Fungsi:
- Menampilkan identitas warung.
- Menampilkan informasi singkat warung.
- Menampilkan kategori menu.
- Menampilkan menu yang tersedia.
- Menampilkan menu rekomendasi atau menu populer jika tersedia.
- Menyediakan navigasi menuju keranjang.

## 4.3 Halaman Menu

Fungsi:
- Menampilkan makanan dan minuman.
- Menampilkan gambar menu.
- Menampilkan nama dan harga.
- Menampilkan deskripsi.
- Menampilkan kategori.
- Menampilkan ketersediaan menu.
- Menyediakan pencarian dan filter kategori.

Menu yang tidak tersedia tidak dapat ditambahkan ke keranjang.

## 4.4 Detail Menu

Fungsi:
- Menampilkan informasi menu.
- Menampilkan gambar, nama, deskripsi, dan harga.
- Memilih jumlah pesanan.
- Menambahkan menu ke keranjang.

## 4.5 Keranjang

Fungsi:
- Menampilkan item yang dipilih.
- Menampilkan jumlah setiap item.
- Mengubah jumlah pesanan.
- Menghapus item.
- Menghitung subtotal.
- Menampilkan total pesanan.

Perubahan keranjang harus divalidasi kembali oleh backend saat checkout.

## 4.6 Checkout

Pelanggan mengisi informasi yang diperlukan untuk menyelesaikan pesanan.

Data checkout:
- Daftar item pesanan.
- Jumlah setiap item.
- Catatan pesanan jika diperlukan.
- Jenis layanan.
- Nomor meja apabila Dine In.
- Metode pembayaran.

### Jenis Layanan

**Dine In**
- Pelanggan makan di tempat.
- Nomor meja wajib dimasukkan secara manual.
- Nomor meja disimpan bersama pesanan.

**Takeaway**
- Pelanggan memesan untuk dibawa pulang.
- Nomor meja tidak diperlukan.

### Metode Pembayaran

- Tunai.
- QRIS.

## 4.7 Informasi Pesanan

Setelah checkout berhasil, sistem menampilkan:
- Nomor pesanan.
- Ringkasan pesanan.
- Total pembayaran.
- Jenis layanan.
- Metode pembayaran.
- Status pembayaran.
- Status pengerjaan.

## 4.8 Pelacakan Pesanan

Pelanggan dapat melihat perkembangan pesanan melalui halaman tracking.

Informasi yang ditampilkan:
- Nomor pesanan.
- Waktu pemesanan.
- Detail pesanan.
- Status pengerjaan.
- Status pembayaran.
- Jenis layanan.

Pelacakan harus menggunakan mekanisme verifikasi yang aman, misalnya token akses unik, agar informasi pesanan tidak dapat dilihat hanya dengan menebak nomor pesanan.

---

# 5. WEB PENGELOLA — ADMIN

## 5.1 Tujuan

Web Admin digunakan untuk mengelola seluruh kegiatan operasional warung, mulai dari pesanan, pembayaran, menu, persediaan, biaya operasional, hingga laporan.

## 5.2 Struktur Navigasi Admin

### MENU UTAMA
1. Dashboard
2. Pesanan
3. Monitoring Dapur
4. Pembayaran
5. Riwayat Transaksi

### MANAJEMEN WARUNG
6. Kelola Menu
7. Persediaan
8. Biaya Operasional
9. Pengaturan QR Code

### LAPORAN
10. Rekap Penjualan
11. Closing Harian
12. Audit Log

### PENGATURAN
13. Kelola Pengguna
14. Pengaturan Sistem

### AKUN
15. Logout

## 5.3 Detail Fitur Admin

### 5.3.1 Dashboard

Menampilkan ringkasan kondisi operasional warung.

Informasi:
- Total pesanan hari ini.
- Pesanan yang sedang diproses.
- Pesanan selesai.
- Pendapatan hari ini.
- Ringkasan pembayaran Tunai dan QRIS.
- Informasi persediaan yang hampir habis.
- Ringkasan aktivitas terbaru.
- Grafik penjualan berdasarkan periode.

Data dashboard harus berasal dari data transaksi dan operasional yang tersimpan.

### 5.3.2 Pesanan

Fungsi:
- Melihat seluruh pesanan.
- Mencari pesanan berdasarkan nomor pesanan.
- Memfilter pesanan berdasarkan tanggal dan status.
- Melihat detail pesanan.
- Melihat jenis layanan.
- Melihat nomor meja untuk Dine In.
- Melihat catatan pelanggan.
- Memantau status pengerjaan dan pembayaran.
- Melihat pesanan yang dibatalkan.

Admin dapat melakukan tindakan terhadap pesanan sesuai status dan aturan bisnis.

### 5.3.3 Monitoring Dapur

Fungsi:
- Melihat seluruh antrean pesanan.
- Memantau pesanan Diterima.
- Memantau pesanan Diproses.
- Memantau pesanan Selesai.
- Melihat waktu pesanan masuk.
- Melihat jenis layanan dan nomor meja.
- Melihat informasi pembayaran.

Monitoring Dapur bersifat pemantauan oleh Admin. Pengubahan status pengerjaan utama dilakukan melalui Dashboard Dapur, kecuali Admin diberi kewenangan khusus untuk menangani kondisi tertentu.

### 5.3.4 Pembayaran

Fungsi:
- Melihat daftar pembayaran.
- Memfilter berdasarkan metode pembayaran.
- Melihat status pembayaran.
- Mengonfirmasi pembayaran Tunai setelah uang diterima.
- Melihat informasi transaksi QRIS.
- Memantau pembayaran berhasil, gagal, dan kedaluwarsa.
- Melihat detail pembayaran.

Konfirmasi pembayaran harus mencatat pengguna dan waktu tindakan.

### 5.3.5 Riwayat Transaksi

Fungsi:
- Melihat transaksi yang sudah terjadi.
- Mencari berdasarkan nomor pesanan.
- Memfilter berdasarkan tanggal.
- Melihat metode pembayaran.
- Melihat status transaksi.
- Melihat detail transaksi.
- Menelusuri transaksi gagal atau dibatalkan.

Riwayat transaksi digunakan sebagai arsip dan bahan pemeriksaan.

### 5.3.6 Kelola Menu

Fungsi:
- Menambahkan menu.
- Mengubah menu.
- Menghapus atau menonaktifkan menu.
- Mengelola gambar.
- Mengatur nama dan deskripsi.
- Mengatur harga.
- Mengatur kategori.
- Mengatur ketersediaan menu.

Menu yang sudah digunakan dalam transaksi tidak boleh menghilangkan riwayat detail transaksi lama.

### 5.3.7 Persediaan

Fungsi:
- Mengelola data bahan baku.
- Melihat jumlah stok.
- Menambahkan stok.
- Mencatat pengurangan stok.
- Melakukan penyesuaian stok.
- Melihat stok minimum.
- Menampilkan peringatan stok hampir habis.
- Melihat riwayat perubahan stok.

Setiap perubahan stok harus memiliki catatan transaksi persediaan.

Pengurangan stok otomatis berdasarkan resep belum menjadi kewajiban pada tahap awal dan dapat dikembangkan setelah data resep bahan baku ditetapkan.

### 5.3.8 Biaya Operasional

Fungsi:
- Menambahkan pengeluaran.
- Mengubah data pengeluaran.
- Mengelompokkan biaya.
- Menyimpan nominal pengeluaran.
- Menyimpan tanggal pengeluaran.
- Menambahkan keterangan.
- Melihat riwayat biaya operasional.

Contoh kategori pengeluaran dapat mencakup bahan operasional, listrik, air, dan kebutuhan warung lainnya.

### 5.3.9 Rekap Penjualan

Fungsi:
- Melihat total penjualan.
- Melihat jumlah pesanan.
- Melihat pendapatan berdasarkan periode.
- Melihat menu terlaris.
- Melihat ringkasan metode pembayaran.
- Membandingkan penjualan berdasarkan tanggal.
- Mencetak atau mengekspor laporan.

Laporan harus menggunakan data transaksi yang valid dan memperhitungkan status pembayaran serta pembatalan.

### 5.3.10 Closing Harian

Fungsi:
- Menampilkan ringkasan transaksi harian.
- Menampilkan total penjualan.
- Menampilkan total pembayaran Tunai.
- Menampilkan total pembayaran QRIS.
- Menampilkan total pengeluaran.
- Menampilkan ringkasan pesanan.
- Mencatat hasil pemeriksaan.
- Menyimpan riwayat closing.

Closing harian digunakan untuk membantu Admin memeriksa kesesuaian catatan transaksi dengan kondisi operasional.

### 5.3.11 Audit Log

Fungsi:
- Mencatat aktivitas pengguna internal.
- Mencatat jenis tindakan.
- Mencatat data yang terpengaruh.
- Mencatat waktu aktivitas.
- Mencatat identitas pengguna.
- Menampilkan riwayat aktivitas.

Contoh aktivitas:
- Login dan logout.
- Penambahan menu.
- Perubahan harga.
- Penghapusan atau penonaktifan data.
- Konfirmasi pembayaran.
- Penyesuaian stok.
- Perubahan status pesanan.
- Pengelolaan pengguna.

Audit Log hanya dapat dilihat oleh pengguna yang memiliki izin.

### 5.3.12 Kelola Pengguna

Fungsi:
- Menambahkan akun internal.
- Mengubah informasi pengguna.
- Mengatur role.
- Mengaktifkan akun.
- Menonaktifkan akun.
- Melihat daftar pengguna.

Role utama pada tahap ini:
- Admin.
- Dapur.

Akun pengguna dibuat oleh Admin atau pihak berwenang, bukan melalui registrasi publik.

### 5.3.13 Pengaturan QR Code

Fungsi:
- Menampilkan QR Code umum.
- Melihat QR Code.
- Mengunduh QR Code.
- Mengelola alamat tujuan QR Code jika alamat aplikasi berubah.

QR Code umum diarahkan ke halaman Web Pelanggan. QR Code ini bukan QR Code pembayaran dan bukan QR Code berbeda untuk setiap meja.

### 5.3.14 Pengaturan Sistem

Fungsi:
- Mengatur nama warung.
- Mengatur informasi dasar warung.
- Mengatur jam operasional.
- Mengelola konfigurasi dasar sistem.
- Mengatur informasi yang diperlukan pada tampilan pelanggan.

Pengaturan sensitif hanya dapat dilakukan oleh Admin yang memiliki kewenangan.

### 5.3.15 Logout

Fungsi:
- Mengakhiri sesi pengguna.
- Menghapus atau membatalkan sesi autentikasi sesuai mekanisme sistem.
- Mengarahkan pengguna ke halaman login.

---

# 6. WEB PENGELOLA — DAPUR

## 6.1 Tujuan

Dashboard Dapur digunakan untuk membantu petugas menerima, melihat, dan memproses pesanan yang masuk dari pelanggan.

## 6.2 Dashboard Dapur

Informasi yang ditampilkan:
- Jumlah pesanan baru.
- Jumlah pesanan yang sedang diproses.
- Jumlah pesanan selesai.
- Daftar antrean pesanan.
- Informasi waktu pesanan masuk.

## 6.3 Antrean Pesanan

Setiap kartu atau detail pesanan menampilkan:
- Nomor pesanan.
- Waktu pesanan masuk.
- Daftar makanan dan minuman.
- Jumlah setiap item.
- Catatan khusus pelanggan.
- Jenis layanan.
- Nomor meja jika Dine In.
- Status pembayaran.

Pesanan harus disusun agar petugas mudah mengetahui pesanan yang perlu dikerjakan terlebih dahulu.

## 6.4 Pengelolaan Status Pesanan

Status pengerjaan:
1. Diterima.
2. Diproses.
3. Selesai.
4. Dibatalkan.

Alur normal:

Diterima → Diproses → Selesai.

Status Dibatalkan digunakan ketika pesanan dibatalkan sesuai aturan sistem dan tidak dianggap sebagai tahapan pengerjaan normal.

## 6.5 Notifikasi Pesanan

Sistem menyediakan:
- Notifikasi visual ketika pesanan baru masuk.
- Penanda pesanan baru.
- Pembaruan daftar antrean.
- Informasi perubahan status.

## 6.6 Fitur Bantuan Suara

### Text-to-Speech
- Membacakan nomor pesanan.
- Membacakan nama menu.
- Membacakan jumlah pesanan.
- Membacakan catatan penting.
- Menyediakan fungsi putar ulang.

### Speech Recognition
- Menerima perintah suara yang didukung.
- Mengenali perintah untuk membantu perubahan status.
- Memvalidasi perintah sebelum tindakan dijalankan.
- Memberikan umpan balik atas hasil pengenalan.

Tombol manual harus selalu tersedia apabila fitur suara tidak didukung browser, tidak mendapat izin mikrofon, atau gagal mengenali perintah.

---

# 7. SPESIFIKASI INTERAKSI UI

## 7.1 Prinsip Umum

Seluruh elemen yang ditampilkan sebagai tombol atau kontrol interaktif harus benar-benar menjalankan fungsi sesuai tujuannya.

Tidak boleh ada tombol pajangan yang terlihat aktif tetapi tidak memiliki tindakan.

## 7.2 Tombol dan Ikon

Ketentuan:
- Tombol harus menjalankan fungsi sesuai label.
- Ikon navigasi harus membuka halaman yang sesuai.
- Tombol simpan harus menyimpan data yang valid.
- Tombol batal harus membatalkan proses atau menutup dialog.
- Tombol kembali harus mengarahkan pengguna ke halaman yang sesuai.
- Tombol pencarian harus menjalankan pencarian.
- Filter harus mengubah data yang ditampilkan.
- Sortir harus mengubah urutan data.
- Pagination harus berpindah halaman.
- Tombol ekspor harus menghasilkan file.
- Tombol cetak harus menjalankan fungsi pencetakan.
- Tombol tambah harus membuka form penambahan data.
- Tombol edit harus membuka form perubahan data.

## 7.3 Menu Titik Tiga (⋮)

Menu titik tiga digunakan untuk menampilkan tindakan tambahan pada tabel, kartu, dan daftar data.

Ketika ditekan, sistem membuka dropdown berisi tindakan yang relevan.

### Tindakan berdasarkan halaman

| Halaman | Tindakan |
|---|---|
| Pesanan | Lihat detail, cetak, edit jika diizinkan, batalkan jika memenuhi aturan |
| Pembayaran | Detail pembayaran, informasi transaksi, cetak bukti jika tersedia |
| Riwayat Transaksi | Lihat detail, cetak atau ekspor jika tersedia |
| Kelola Menu | Detail, edit, aktif/nonaktif, hapus jika diizinkan |
| Persediaan | Detail stok, tambah stok, penyesuaian, riwayat stok |
| Biaya Operasional | Detail, edit, hapus sesuai kewenangan |
| Rekap Penjualan | Detail laporan, ekspor, cetak |
| Closing Harian | Detail closing, cetak laporan |
| Audit Log | Lihat detail aktivitas |
| Kelola Pengguna | Detail, edit, aktif/nonaktif |

Isi dropdown menyesuaikan status data dan hak akses pengguna.

### Perilaku Dropdown

1. Muncul ketika ikon titik tiga ditekan.
2. Dapat ditutup dengan menekan area di luar dropdown.
3. Dapat ditutup setelah tindakan dipilih.
4. Tidak terpotong oleh batas tabel atau layar.
5. Posisi menyesuaikan ruang yang tersedia.
6. Dapat digunakan dengan mouse maupun sentuhan.
7. Tidak menampilkan tindakan yang tidak diizinkan.

## 7.4 Dialog Konfirmasi

Tindakan berisiko harus meminta konfirmasi.

Contoh:
- Menghapus menu.
- Membatalkan pesanan.
- Menghapus biaya operasional.
- Menonaktifkan akun.
- Melakukan penyesuaian stok.

Dialog menyediakan pilihan konfirmasi dan pembatalan serta menjelaskan dampak tindakan.

## 7.5 Form dan Validasi

- Setiap form memiliki label.
- Field wajib harus divalidasi.
- Kesalahan pengisian harus menampilkan pesan yang jelas.
- Validasi dilakukan pada frontend dan backend.
- Tombol simpan menampilkan kondisi proses.
- Sistem mencegah pengiriman data berulang yang tidak disengaja.
- Setelah berhasil, data diperbarui dan notifikasi ditampilkan.

## 7.6 Notifikasi

Sistem menampilkan notifikasi untuk:
- Data berhasil disimpan.
- Data berhasil diperbarui.
- Data berhasil dihapus.
- Pembayaran berhasil dikonfirmasi.
- Status pesanan berhasil diubah.
- Terjadi kesalahan.
- Tindakan tidak dapat dilakukan karena aturan atau hak akses.

## 7.7 Kondisi Tombol

- Tombol dinonaktifkan apabila tindakan belum dapat dilakukan.
- Tombol yang sedang memproses tidak boleh mengirim tindakan berulang tanpa kontrol.
- Tombol yang belum diimplementasikan tidak boleh ditampilkan seolah-olah berfungsi.
- Tindakan yang gagal harus memberikan informasi kepada pengguna.

## 7.8 Responsivitas

- Sidebar dapat dibuka dan ditutup pada perangkat mobile.
- Dropdown mudah digunakan pada desktop dan smartphone.
- Area sentuh tombol memadai.
- Tabel dapat menggunakan tampilan responsif.
- Dialog dan form dapat digunakan pada berbagai ukuran layar.

---

# 8. BUSINESS RULES

1. Pelanggan tidak perlu registrasi atau login.
2. Admin dan Dapur wajib login.
3. Satu QR Code umum digunakan untuk membuka Web Pelanggan.
4. QR Code umum berbeda dari QR Code pembayaran.
5. Pelanggan memilih Dine In atau Takeaway saat checkout.
6. Nomor meja wajib diisi untuk Dine In.
7. Nomor meja tidak diperlukan untuk Takeaway.
8. Pesanan yang berhasil dibuat langsung diteruskan ke dashboard Dapur dan Admin tanpa menunggu persetujuan Admin.
9. Checkout QRIS dianggap berhasil untuk diteruskan ke Dapur setelah pesanan tersimpan dan transaksi pembayaran berhasil dibuat pada gateway.
10. Detail pesanan hanya dapat dikoreksi sebelum tahap Diproses.
11. Pesanan yang sudah mulai diproses tidak dapat diedit secara langsung.
12. Pesanan yang dibatalkan tetap disimpan dalam riwayat.
13. Harga menu disimpan sebagai snapshot pada detail pesanan.
14. Status pembayaran dan status pengerjaan dikelola secara terpisah.
15. Perubahan data penting dicatat dalam Audit Log.
16. Perubahan stok harus memiliki catatan.
17. Tindakan Admin dan Dapur mengikuti hak akses masing-masing.
18. Tindakan melalui menu titik tiga harus mengikuti status data dan hak akses.
19. Penghapusan atau pembatalan tindakan penting memerlukan konfirmasi.
20. Seluruh tombol interaktif harus menjalankan fungsi sesuai tujuannya.

---

# 9. ORDER FLOW

## 9.1 Alur Pemesanan Pelanggan

1. Pelanggan memindai QR Code umum.
2. Sistem membuka Web Pelanggan.
3. Pelanggan melihat daftar menu.
4. Pelanggan memilih makanan dan minuman.
5. Pelanggan memasukkan pilihan ke keranjang.
6. Pelanggan membuka halaman checkout.
7. Pelanggan memilih Dine In atau Takeaway.
8. Jika Dine In, pelanggan memasukkan nomor meja.
9. Pelanggan memilih metode pembayaran.
10. Sistem memvalidasi ketersediaan menu, harga, dan data checkout.
11. Backend membuat data pesanan.
12. Jika QRIS, backend membuat transaksi pada payment gateway.
13. Setelah checkout berhasil, pesanan diteruskan ke dashboard Dapur dan Admin.
14. Pelanggan menerima nomor pesanan dan informasi pembayaran.
15. Pelanggan dapat melacak status pesanan.

## 9.2 Alur Dapur

1. Pesanan baru masuk.
2. Dashboard Dapur menampilkan pesanan.
3. Dapur menerima pesanan.
4. Dapur mulai memproses.
5. Status berubah menjadi Diproses.
6. Dapur menyelesaikan pesanan.
7. Status berubah menjadi Selesai.
8. Perubahan status dapat dilihat Admin dan pelanggan.

## 9.3 Alur Pembatalan

Pembatalan pesanan harus mengikuti aturan operasional.

- Pesanan yang belum diproses dapat diajukan untuk pembatalan sesuai kebijakan.
- Pesanan yang sudah diproses tidak dapat dibatalkan secara otomatis melalui tindakan biasa.
- Pembatalan harus mencatat alasan, pengguna, dan waktu.
- Riwayat pesanan tidak dihapus.
- Jika pembayaran telah dilakukan, proses pengembalian dana mengikuti kebijakan dan kemampuan payment gateway.

---

# 10. PAYMENT FLOW

## 10.1 Pembayaran Tunai

1. Pelanggan memilih Tunai.
2. Sistem menyimpan pesanan dengan status pembayaran Belum Dibayar.
3. Pesanan langsung masuk ke dashboard Dapur dan Admin setelah checkout berhasil.
4. Pelanggan membayar secara langsung kepada petugas warung.
5. Admin mengonfirmasi uang telah diterima.
6. Status pembayaran berubah menjadi Dibayar.
7. Sistem mencatat pengguna dan waktu konfirmasi.

## 10.2 Pembayaran QRIS

1. Pelanggan memilih QRIS.
2. Backend membuat pesanan dan transaksi melalui payment gateway.
3. Sistem menampilkan QR Code atau instruksi pembayaran.
4. Pelanggan melakukan pembayaran.
5. Payment gateway mengirimkan webhook.
6. Backend memverifikasi keaslian dan status notifikasi.
7. Sistem memperbarui status pembayaran.
8. Pelanggan dan Admin dapat melihat status pembayaran terbaru.

Sistem tidak boleh hanya mengandalkan redirect browser untuk menyatakan pembayaran berhasil.

## 10.3 Status Pembayaran

Status pembayaran:
- Belum Dibayar.
- Menunggu Pembayaran.
- Dibayar.
- Gagal.
- Kedaluwarsa.
- Dikembalikan.

Status awal:
- Tunai: Belum Dibayar.
- QRIS: Menunggu Pembayaran.

Status pembayaran harus terpisah dari status pengerjaan pesanan.

## 10.4 Penanganan Pembayaran Bermasalah

Apabila pembayaran QRIS belum berhasil, gagal, atau kedaluwarsa, sistem harus:
- Menampilkan status pembayaran yang sesuai.
- Menyimpan riwayat perubahan status.
- Memberikan informasi kepada Admin.
- Mencegah transaksi dianggap berhasil tanpa verifikasi.

Kebijakan apakah Dapur harus menunggu pembayaran QRIS atau dapat langsung memproses pesanan merupakan keputusan operasional yang wajib ditetapkan sebelum peluncuran.

---

# 11. STATUS MANAGEMENT

## 11.1 Status Pesanan

| Status | Keterangan |
|---|---|
| Diterima | Pesanan berhasil masuk dan menunggu pengerjaan |
| Diproses | Pesanan sedang dibuat oleh Dapur |
| Selesai | Pesanan selesai dibuat |
| Dibatalkan | Pesanan dibatalkan sesuai ketentuan |

## 11.2 Status Pembayaran

| Status | Keterangan |
|---|---|
| Belum Dibayar | Pembayaran Tunai belum dikonfirmasi |
| Menunggu Pembayaran | Menunggu hasil pembayaran QRIS |
| Dibayar | Pembayaran berhasil atau telah dikonfirmasi |
| Gagal | Transaksi pembayaran gagal |
| Kedaluwarsa | Batas waktu pembayaran berakhir |
| Dikembalikan | Dana telah dikembalikan sesuai proses yang berlaku |

Kedua kelompok status tidak boleh digabung menjadi satu status.

---

# 12. NON-FUNCTIONAL REQUIREMENTS

## 12.1 Performance
- Halaman dapat dimuat dengan baik pada desktop dan smartphone.
- Pembaruan pesanan ditampilkan dengan cepat.
- Interaksi tombol dan dropdown responsif.
- Proses pencarian, filter, dan tabel berjalan efisien.

## 12.2 Security
- Password disimpan menggunakan algoritma hashing yang aman.
- Sistem menerapkan autentikasi dan otorisasi berdasarkan role.
- Halaman internal tidak dapat diakses tanpa autentikasi.
- Validasi dilakukan di frontend dan backend.
- Webhook pembayaran diverifikasi.
- Informasi tracking menggunakan token atau mekanisme verifikasi aman.
- Akses data dibatasi berdasarkan kewenangan.
- Aktivitas penting dicatat melalui Audit Log.

## 12.3 Usability
- Antarmuka mudah dipahami.
- Navigasi konsisten.
- Informasi penting mudah ditemukan.
- Tombol memiliki label yang jelas.
- Dropdown dan dialog mudah digunakan.
- Web responsif pada berbagai ukuran layar.

## 12.4 Reliability
- Data pesanan dan pembayaran disimpan secara konsisten.
- Perubahan status tercatat.
- Kegagalan transaksi ditangani.
- Riwayat transaksi dapat ditelusuri.
- Sistem mencegah pembuatan transaksi ganda akibat pengiriman permintaan berulang.

## 12.5 Maintainability
- Struktur kode dipisahkan berdasarkan fungsi.
- Komponen antarmuka dapat digunakan kembali.
- Validasi dan logika bisnis ditempatkan secara terstruktur.
- Konfigurasi sensitif menggunakan environment variables.
- Perubahan sistem dapat diuji sebelum diterapkan.

---

# 13. TECHNOLOGY STACK

| Komponen | Teknologi |
|---|---|
| Framework Full-Stack | Next.js App Router |
| Bahasa Pemrograman | JavaScript |
| Styling | Tailwind CSS |
| UI Components | shadcn/ui |
| Icons | Tabler Icons |
| Database | PostgreSQL |
| ORM | Prisma |
| Authentication | Auth.js |
| Form Management | React Hook Form |
| Validation | Zod |
| Data Fetching | TanStack Query |
| Data Table | TanStack Table |
| Charts | Recharts |
| Notification | Sonner |
| Date Formatting | date-fns |
| QR Code Rendering | qrcode.react |
| Voice Features | Web Speech API |
| Deployment | Vercel |

### 13.1 Ketentuan Teknologi

- JavaScript digunakan sebagai bahasa pemrograman utama.
- Next.js App Router digunakan untuk routing dan pengembangan full-stack.
- Tailwind CSS digunakan untuk styling.
- shadcn/ui digunakan sebagai dasar komponen antarmuka.
- Tabler Icons digunakan untuk ikon.
- PostgreSQL digunakan sebagai database utama.
- Prisma digunakan untuk mengakses database.
- Auth.js digunakan untuk autentikasi pengguna internal.
- React Hook Form dan Zod digunakan untuk pengelolaan serta validasi form.
- TanStack Query digunakan untuk pengelolaan data dan cache.
- Web Speech API digunakan untuk fitur bantuan suara sesuai dukungan browser.

Payment gateway QRIS belum ditentukan dan akan dipilih berdasarkan dukungan QRIS, biaya, dokumentasi, dan kebutuhan integrasi.

---

# 14. DATABASE REQUIREMENTS

Database menggunakan PostgreSQL dan dikelola melalui Prisma ORM.

## 14.1 Entitas Utama

| Entitas | Fungsi |
|---|---|
| Users | Menyimpan akun Admin dan Dapur |
| Categories | Menyimpan kategori menu |
| Menus | Menyimpan data makanan dan minuman |
| Ingredients | Menyimpan data bahan baku |
| Inventory Transactions | Menyimpan riwayat perubahan stok |
| Orders | Menyimpan data pesanan |
| Order Details | Menyimpan item dan jumlah pesanan |
| Payments | Menyimpan informasi pembayaran |
| Payment Transactions | Menyimpan referensi transaksi payment gateway |
| Order Status History | Menyimpan riwayat status pesanan |
| Operational Expenses | Menyimpan biaya operasional |
| Daily Closings | Menyimpan data closing harian |
| Audit Logs | Menyimpan aktivitas pengguna |
| Store Settings | Menyimpan informasi dan konfigurasi warung |

## 14.2 Ketentuan Database

1. Setiap pesanan memiliki identitas unik.
2. Setiap detail pesanan terhubung dengan pesanan induk.
3. Harga pada detail pesanan disimpan sebagai snapshot.
4. Status pesanan dan pembayaran disimpan terpisah.
5. Perubahan status memiliki riwayat.
6. Transaksi pembayaran memiliki referensi yang dapat ditelusuri.
7. Perubahan stok dicatat dalam transaksi persediaan.
8. Data transaksi historis tidak boleh rusak akibat perubahan data menu.
9. Data penting memiliki informasi waktu pembuatan dan perubahan.
10. Relasi dan foreign key diterapkan sesuai kebutuhan integritas data.

Struktur tabel dan relasi final ditetapkan saat perancangan ERD dan implementasi database.

---

# 15. ACCEPTANCE CRITERIA DAN TESTING

Sistem dinyatakan memenuhi kebutuhan apabila:

## 15.1 Web Pelanggan
1. Pelanggan dapat mengakses web tanpa login.
2. Pelanggan dapat melihat menu.
3. Pelanggan dapat menambahkan menu ke keranjang.
4. Pelanggan dapat mengubah jumlah dan menghapus item.
5. Pelanggan dapat memilih Dine In atau Takeaway.
6. Nomor meja wajib diisi untuk Dine In.
7. Pelanggan dapat memilih Tunai atau QRIS.
8. Sistem dapat menyimpan pesanan yang valid.
9. Pelanggan menerima nomor pesanan.
10. Pelanggan dapat melacak pesanan melalui mekanisme aman.

## 15.2 Web Admin
1. Admin dapat login.
2. Admin dapat melihat Dashboard.
3. Admin dapat melihat dan mengelola pesanan.
4. Admin dapat memantau Dapur.
5. Admin dapat mengelola pembayaran.
6. Admin dapat melihat riwayat transaksi.
7. Admin dapat mengelola menu.
8. Admin dapat mengelola persediaan.
9. Admin dapat mencatat biaya operasional.
10. Admin dapat melihat rekap penjualan.
11. Admin dapat melakukan closing harian.
12. Admin dapat melihat Audit Log.
13. Admin dapat mengelola pengguna.
14. Admin dapat mengatur QR Code dan sistem.

## 15.3 Web Dapur
1. Dapur dapat login.
2. Dapur dapat melihat antrean pesanan.
3. Pesanan baru muncul setelah checkout berhasil.
4. Dapur dapat melihat detail pesanan.
5. Dapur dapat mengubah status pengerjaan.
6. Dapur dapat menerima notifikasi pesanan baru.
7. Fitur suara bekerja pada browser yang mendukungnya.
8. Tombol manual tetap tersedia.

## 15.4 Interaksi Antarmuka
1. Seluruh tombol interaktif menjalankan fungsi.
2. Ikon navigasi bekerja sesuai tujuan.
3. Menu titik tiga dapat dibuka.
4. Dropdown menampilkan tindakan yang sesuai.
5. Setiap tindakan dropdown dapat dijalankan.
6. Tindakan berisiko menampilkan dialog konfirmasi.
7. Form memiliki validasi.
8. Notifikasi keberhasilan dan kegagalan ditampilkan.
9. Tombol tidak mengirim tindakan berulang tanpa kontrol.
10. Tampilan responsif pada desktop dan smartphone.

## 15.5 Jenis Pengujian

- Unit Testing: menguji fungsi atau bagian kode secara terpisah.
- Integration Testing: menguji hubungan antarmodul.
- Functional Testing: menguji fungsi sistem berdasarkan kebutuhan.
- User Acceptance Testing (UAT): menguji apakah sistem memenuhi kebutuhan pengguna.

---

# 16. DEVELOPMENT PRIORITY

## Tahap 1 — Fondasi Sistem
- Setup proyek Next.js.
- Konfigurasi JavaScript dan Tailwind CSS.
- Setup shadcn/ui dan Tabler Icons.
- Konfigurasi PostgreSQL.
- Setup Prisma.
- Perancangan ERD.
- Autentikasi dan role pengguna.

## Tahap 2 — Web Pelanggan
- Halaman utama.
- Halaman menu.
- Detail menu.
- Keranjang.
- Checkout.
- Pemilihan layanan.
- Pemilihan pembayaran.

## Tahap 3 — Web Pengelola
- Login.
- Dashboard Admin.
- Dashboard Dapur.
- Manajemen pesanan.
- Monitoring Dapur.
- Kelola menu.
- Pengelolaan status pesanan.

## Tahap 4 — Pembayaran
- Pembayaran Tunai.
- Integrasi payment gateway QRIS.
- Webhook pembayaran.
- Pemisahan status pembayaran dan status pesanan.
- Riwayat transaksi.

## Tahap 5 — Manajemen Operasional
- Persediaan.
- Biaya operasional.
- Rekap penjualan.
- Closing harian.
- Audit Log.
- Kelola pengguna.
- Pengaturan QR Code.
- Pengaturan sistem.

## Tahap 6 — Interaksi dan Fitur Tambahan
- Implementasi tombol dan ikon.
- Menu dropdown titik tiga.
- Dialog konfirmasi.
- Validasi form.
- Notifikasi.
- Pelacakan pesanan.
- Text-to-Speech.
- Speech Recognition.
- Penyempurnaan responsivitas.

## Tahap 7 — Pengujian dan Deployment
- Unit Testing.
- Integration Testing.
- Functional Testing.
- UAT.
- Perbaikan bug.
- Deployment.
- Dokumentasi penggunaan sistem.

---

# 17. RISKS AND MITIGATION

| Risiko | Penanganan |
|---|---|
| Pesanan tidak muncul di Dapur | Menyediakan mekanisme pembaruan data dan penanganan kegagalan |
| Pembayaran QRIS gagal | Menampilkan status pembayaran yang sesuai |
| Webhook tidak valid | Melakukan verifikasi webhook pada backend |
| Pengguna mengakses halaman tanpa izin | Menerapkan autentikasi dan otorisasi berdasarkan role |
| Perintah suara salah dikenali | Memvalidasi perintah dan menyediakan tombol manual |
| Stok tidak sesuai kondisi nyata | Mencatat setiap perubahan persediaan |
| Data closing tidak sesuai | Menyediakan pemeriksaan dan pencocokan transaksi |
| Aktivitas tidak dapat ditelusuri | Mencatat aktivitas penting dalam Audit Log |
| Tombol tidak berfungsi | Melakukan pengujian fungsional seluruh kontrol |
| Transaksi terkirim berulang | Menggunakan mekanisme pencegahan duplikasi transaksi |
| Pesanan QRIS belum dibayar tetapi diproses | Menetapkan kebijakan operasional dan menampilkan status pembayaran |

---

# 18. OPEN DECISIONS

Beberapa keputusan operasional dan teknis yang belum ditetapkan secara spesifik dan harus diselesaikan sebelum implementasi terkait dilakukan:

1. **Payment Gateway QRIS:** menentukan penyedia layanan yang akan digunakan.
2. **Kebijakan Pembayaran QRIS:** menentukan apakah Dapur boleh mulai memproses pesanan sebelum pembayaran berhasil.
3. **Pembatalan Pesanan:** menentukan batas waktu dan kewenangan pembatalan.
4. **Tracking Pesanan:** menetapkan mekanisme verifikasi pelanggan.
5. **Role Kasir:** menentukan apakah Kasir menjadi role terpisah atau fungsi pembayaran ditangani Admin.
6. **Pembaruan Data:** menentukan mekanisme polling, SSE, atau teknologi real-time lain.
7. **Persediaan Otomatis:** menentukan apakah stok bahan baku akan dikurangi berdasarkan resep.
8. **Closing Harian:** menentukan apakah closing memerlukan persetujuan khusus.
9. **Kebijakan Pengembalian Dana:** menentukan proses refund untuk pembayaran QRIS.

Keputusan tersebut tidak mengubah arsitektur utama sistem, tetapi perlu diselesaikan sebelum fitur terkait dinyatakan siap digunakan.

---

# 19. DELIVERABLES

Hasil akhir pengembangan SIPENYET:

1. Web Pelanggan.
2. Web Pengelola untuk Admin dan Dapur.
3. Backend/API.
4. Database PostgreSQL.
5. Sistem autentikasi dan hak akses.
6. Sistem pemesanan.
7. Sistem manajemen menu.
8. Sistem manajemen pesanan.
9. Dashboard dan Monitoring Dapur.
10. Sistem pembayaran Tunai dan QRIS.
11. Riwayat transaksi.
12. Sistem persediaan.
13. Sistem biaya operasional.
14. Rekap penjualan.
15. Closing harian.
16. Audit Log.
17. Pengelolaan pengguna.
18. Pengaturan QR Code.
19. Pengaturan sistem.
20. Sistem notifikasi.
21. Fitur bantuan suara Dapur.
22. Sistem pelacakan pesanan.
23. Seluruh interaksi tombol, ikon, dropdown, dan menu titik tiga.
24. Dokumentasi sistem.
25. Hasil pengujian.

---

# 20. PRODUCT CONCLUSION

SIPENYET merupakan satu aplikasi web terintegrasi yang memiliki dua antarmuka utama, yaitu Web Pelanggan dan Web Pengelola.

Web Pelanggan digunakan untuk melihat menu, melakukan pemesanan, memilih metode pembayaran, dan melacak pesanan tanpa memerlukan registrasi maupun login.

Web Pengelola digunakan oleh Admin dan Dapur dengan pembagian hak akses. Admin bertanggung jawab mengelola operasional warung, sedangkan Dapur berfokus pada penerimaan dan pengerjaan pesanan.

Seluruh bagian sistem terhubung melalui satu backend dan satu database PostgreSQL. Pesanan yang berhasil dibuat langsung diteruskan ke dashboard Dapur dan Admin tanpa menunggu persetujuan Admin.

Sistem juga dilengkapi pembayaran Tunai dan QRIS, pengelolaan persediaan, biaya operasional, laporan penjualan, closing harian, Audit Log, serta fitur bantuan suara pada Dashboard Dapur.

Seluruh antarmuka dirancang interaktif dan responsif. Setiap tombol, ikon, dropdown, dan menu titik tiga harus menjalankan fungsi sesuai tujuan, status data, serta hak akses pengguna.

Dengan demikian, SIPENYET diharapkan dapat menjadi sistem informasi yang membantu meningkatkan efisiensi pemesanan dan pengelolaan operasional Warung Ayam Penyet Barokah Bude Yani.

---

**AKHIR DOKUMEN PRD SIPENYET — VERSI 2.0 FINAL**