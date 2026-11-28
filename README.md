# Laporan Riwayat Perubahan — Backend API

**Proyek:** DailyBakery API (`0241_API_DailyBakery`)  
**Pengembang:** Rachel Nova Sari (20240140241)  
**Tech Stack:** Node.js, Express.js, PostgreSQL, JWT, bcryptjs  
**Navigasi:** [Setup Lokal](#-setup-lokal) | [Week 11](#-week-11)

---

## ⚙️ Setup Lokal

1. Jalankan `npm install` untuk memasang seluruh dependensi.
2. Salin `.env.example` menjadi `.env`, lalu sesuaikan konfigurasi PostgreSQL (`DB_PASSWORD`, `DB_NAME`, dll.).
3. Buat database `dailybakery_db` di PostgreSQL dan jalankan query pada file `schema.sql`.
4. Jalankan server dengan perintah `node index.js`.

---

## 📌 Week 11

### Ringkasan Eksekutif Week 11

Pada Week 11, pengerjaan backend API **DailyBakery** mencakup inisialisasi server Express.js, perancangan skema database PostgreSQL, dan pembuatan fitur autentikasi dasar:

1. **Inisialisasi Project Express.js**: Setup `package.json`, instalasi dependensi inti (`express`, `pg`, `dotenv`, `cors`, `bcryptjs`, `jsonwebtoken`), `.gitignore`, dan `.env.example`.
2. **Skema Database & Koneksi PostgreSQL**: Pembuatan file `schema.sql` (`users`, `products`, `po_schedules`) serta konfigurasi koneksi pool pada `db.js`.
3. **Implementasi Endpoint Autentikasi**: Pembuatan endpoint `POST /api/auth/register` (dengan enkripsi password `bcryptjs`) dan `POST /api/auth/login` (dengan token JWT) pada `index.js`.

**📜 Daftar Riwayat Commit — Week 11**

| No | Hash Commit | Pesan Commit | Tanggal |
| :---: | :---: | :--- | :--- |
| 1 | `79358b5` | chore: initial setup express backend and dependencies | Sun Nov 29 2026 +0700 |
| 2 | `7c16971` | feat: add postgresql schema and database connection | Sun Nov 29 2026 +0700 |
| 3 | `0cbca55` | feat: implement register and login endpoints | Sun Nov 29 2026 +0700 |
