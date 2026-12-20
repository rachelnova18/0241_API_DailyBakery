# Laporan Riwayat Perubahan — Backend API

**Proyek:** DailyBakery API (`0241_API_DailyBakery`)  
**Pengembang:** Rachel Nova Sari (20240140241)  
**Tech Stack:** Node.js, Express.js, PostgreSQL, JWT (Access & Refresh Token), bcryptjs  
**Navigasi:** [Setup Lokal](#-setup-lokal) | [Endpoint API](#-endpoint-api-release-10--auth) | [Week 11](#-week-11)| [Week 14](#-week-14-13-20-desember-2026)

---

## ⚙️ Setup Lokal

1. Jalankan `npm install` untuk memasang seluruh dependensi.
2. Salin `.env.example` menjadi `.env`, lalu sesuaikan konfigurasi PostgreSQL (`DB_PASSWORD`, `DB_NAME`, dll.) serta secret key JWT (`JWT_ACCESS_SECRET` dan `JWT_REFRESH_SECRET`).
3. Buat database `dailybakery_db` di PostgreSQL (pgAdmin) dan jalankan seluruh query pada file `schema.sql`.
4. Jalankan server dengan perintah `node index.js` (server berjalan di `http://localhost:3000`).

---

## 🔌 Endpoint API (Release 1.0 — Auth)

| Method | Endpoint | Akses | Keterangan |
| :---: | :--- | :---: | :--- |
| `GET` | `/` | Publik | Cek status server API |
| `POST` | `/api/auth/register` | Publik | Registrasi akun pembeli baru (`role` default `'PEMBELI'`) |
| `POST` | `/api/auth/login` | Publik | Login dan menghasilkan `access_token` & `refresh_token` |
| `POST` | `/api/auth/refresh` | Publik | Pembaruan otomatis `access_token` menggunakan `refresh_token` |
| `POST` | `/api/auth/logout` | Bearer JWT | Mencabut `refresh_token` sesi aktif di database |

---

## 📌 Week 11

### Ringkasan Eksekutif Week 11

Pada Week 11, pengerjaan backend API **DailyBakery** mencakup inisialisasi server Express.js, penyelarasan skema 6 tabel basis data PostgreSQL dengan SRS Bab 6.1.2, serta implementasi penuh fitur Autentikasi & Manajemen Sesi JWT (SRS Bab 3.1):

1. **Inisialisasi Project Express.js**: Setup `package.json`, instalasi dependensi inti (`express`, `pg`, `dotenv`, `cors`, `bcryptjs`, `jsonwebtoken`), `.gitignore`, dan `.env.example` (termasuk konfigurasi `JWT_ACCESS_SECRET` & `JWT_REFRESH_SECRET`).
2. **Skema 6 Tabel Database & Koneksi PostgreSQL**: Penyesuaian file `schema.sql` mencakup 6 tabel relasional (`users`, `products`, `po_schedules`, `orders`, `order_items`, `reviews`) lengkap dengan `CHECK`, `UNIQUE`, dan `FOREIGN KEY`, serta optimasi pelepasan koneksi pool (`release()`) pada `db.js`.
3. **Implementasi Autentikasi JWT Lengkap**: Penyempurnaan endpoint `POST /api/auth/register` (validasi input, cek duplikasi email `409 Conflict`, hash `bcryptjs`), `POST /api/auth/login` (penerbitan Access & Refresh Token), `POST /api/auth/refresh` (auto-refresh token), dan `POST /api/auth/logout` (middleware `verifyToken` & pencabutan token sesi) pada `index.js`.

**📜 Daftar Riwayat Commit — Week 11**

| No | Hash Commit | Pesan Commit | Tanggal |
| :---: | :---: | :--- | :--- |
| 1 | `79358b5` | chore: initial setup express backend and dependencies | Sun Nov 29 2026 +0700 |
| 2 | `7c16971` | feat: add postgresql schema and database connection | Sun Nov 29 2026 +0700 |
| 3 | `0cbca55` | feat: implement register and login endpoints | Sun Nov 29 2026 +0700 |
| 4 | `e2ebe4a` | Create README.md | Sun Nov 29 2026 +0700 |
| 5 | `bff1658` | refactor: sesuaikan skema 6 tabel PostgreSQL dan konfigurasi DB sesuai SRS | Sun Nov 29 2026 +0700 |
| 6 | `7132f95` | feat: implementasi autentikasi JWT (register, login, refresh, logout) sesuai SRS | Sun Nov 29 2026 +0700 |

---

## 📌 Week 14 (13-20 Desember 2026)

### Ringkasan Eksekutif Week 14

Pada Week 14, pengerjaan backend API **DailyBakery** berfokus pada perapian arsitektur kode menjadi *layered architecture* (`src/`) serta implementasi modul **Manajemen Pesanan (Orders)** dan **Unggah Bukti Pembayaran (Multipart File Upload)**:

1. **Refactoring Layered Architecture (`src/`)**: Pemisahan struktur backend ke dalam folder `routes`, `controllers`, `services`, dan `middlewares` agar kode lebih modular dan mudah dipelihara.
2. **Modul Pesanan (`orders`)**: Implementasi endpoint pembuatan pesanan (*checkout*), riwayat pesanan pembeli, daftar seluruh pesanan untuk admin (dengan filter status), serta pembaruan status pesanan & pembayaran.
3. **Upload Bukti Pembayaran (`multer`)**: Instalasi library `multer`, pembuatan middleware penyimpanan file lokal (`upload.middleware.js`), penambahan query `uploadPaymentProof` pada `order.service.js`, handler di `order.controller.js`, serta endpoint `POST /api/orders/:id/payment-proof` pada `order.routes.js`.

**🔌 Endpoint Baru — Orders & Payment Proof**

| Method | Endpoint | Akses | Keterangan |
| :---: | :--- | :---: | :--- |
| `POST` | `/api/orders` | Pembeli (JWT) | Membuat pesanan baru (*checkout*) dan memperbarui kuota PO |
| `GET` | `/api/orders/my` | Pembeli (JWT) | Mengambil daftar riwayat pesanan milik pembeli yang login |
| `GET` | `/api/orders` | Admin (JWT) | Mengambil seluruh daftar pesanan (mendukung filter `status_pesanan`) |
| `PATCH` | `/api/orders/:id/status` | Admin (JWT) | Memperbarui `status_pesanan` dan `status_pembayaran` |
| `POST` | `/api/orders/:id/payment-proof` | Pembeli (JWT) | Mengunggah foto bukti pembayaran (`multipart/form-data`) |

**📜 Daftar Riwayat Commit — Week 14**

| No | Hash Commit | Pesan Commit | Tanggal |
| :---: | :---: | :--- | :--- |
| 1 | `6b83e1f` | refactor: rapikan struktur layered architecture src/ dan tambah modul orders | Mon Dec 14 2026 +0700 |
| 2 | `fbc1990` | chore: install multer for payment proof upload | Sun Dec 20 2026 +0700 |
| 3 | `1219b1e` | feat: add multer upload middleware for payment proof | Sun Dec 20 2026 +0700 |
| 4 | `d8b672c` | feat: add uploadPaymentProof service query | Sun Dec 20 2026 +0700 |
| 5 | `b632c6a` | feat: add uploadPaymentProof controller handler | Sun Dec 20 2026 +0700 |
| 6 | `aa53e68` | feat: add POST payment-proof endpoint in order routes | Sun Dec 20 2026 +0700 |
