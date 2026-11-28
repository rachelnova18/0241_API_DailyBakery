# Laporan Riwayat Perubahan — Backend API

**Proyek:** DailyBakery API (`0241_API_DailyBakery`)  
**Pengembang:** Rachel Nova Sari (20240140241)  
**Tech Stack:** Node.js, Express.js, PostgreSQL, JWT (Access & Refresh Token), bcryptjs  
**Navigasi:** [Setup Lokal](#-setup-lokal) | [Endpoint API](#-endpoint-api-release-10--auth) | [Week 11](#-week-11)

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