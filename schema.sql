-- 1. Tabel users
CREATE TABLE IF NOT EXISTS users (
    id_user SERIAL PRIMARY KEY,
    nama_lengkap VARCHAR(100) NOT NULL,
    email VARCHAR(100) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    no_hp VARCHAR(20) NOT NULL,
    role VARCHAR(20) NOT NULL DEFAULT 'PEMBELI' CHECK (role IN ('ADMIN', 'PEMBELI')),
    refresh_token TEXT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 2. Tabel products
CREATE TABLE IF NOT EXISTS products (
    id_product SERIAL PRIMARY KEY,
    nama_produk VARCHAR(120) NOT NULL,
    kategori VARCHAR(30) NOT NULL CHECK (kategori IN ('ROTI_MANIS', 'PASTRY', 'SOURDOUGH', 'CAKE', 'LAINNYA')),
    deskripsi TEXT NULL,
    harga DECIMAL(12,2) NOT NULL CHECK (harga > 0),
    foto_url VARCHAR(255) NULL,
    is_available BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 3. Tabel po_schedules
CREATE TABLE IF NOT EXISTS po_schedules (
    id_schedule SERIAL PRIMARY KEY,
    nama_batch VARCHAR(100) NOT NULL,
    batas_pemesanan TIMESTAMP NOT NULL,
    tanggal_pengambilan DATE NOT NULL,
    kuota_maksimal INT NOT NULL CHECK (kuota_maksimal > 0),
    kuota_terisi INT NOT NULL DEFAULT 0 CHECK (kuota_terisi >= 0),
    status_po VARCHAR(20) NOT NULL DEFAULT 'OPEN' CHECK (status_po IN ('OPEN', 'FULL', 'CLOSED')),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 4. Tabel orders
CREATE TABLE IF NOT EXISTS orders (
    id_order SERIAL PRIMARY KEY,
    kode_invoice VARCHAR(30) NOT NULL UNIQUE,
    id_user INT NOT NULL REFERENCES users(id_user),
    id_schedule INT NOT NULL REFERENCES po_schedules(id_schedule),
    total_harga DECIMAL(12,2) NOT NULL,
    catatan TEXT NULL,
    bukti_bayar_url VARCHAR(255) NULL,
    status_pembayaran VARCHAR(30) NOT NULL DEFAULT 'BELUM_BAYAR'
        CHECK (status_pembayaran IN ('BELUM_BAYAR', 'MENUNGGU_VERIFIKASI', 'TERVERIFIKASI', 'DITOLAK')),
    status_pesanan VARCHAR(30) NOT NULL DEFAULT 'MENUNGGU_BAYAR'
        CHECK (status_pesanan IN ('MENUNGGU_BAYAR', 'DIPROSES', 'SIAP_DIAMBIL', 'SELESAI', 'DIBATALKAN')),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 5. Tabel order_items
CREATE TABLE IF NOT EXISTS order_items (
    id_order_item SERIAL PRIMARY KEY,
    id_order INT NOT NULL REFERENCES orders(id_order) ON DELETE CASCADE,
    id_product INT NOT NULL REFERENCES products(id_product),
    jumlah INT NOT NULL CHECK (jumlah > 0),
    harga_satuan DECIMAL(12,2) NOT NULL,
    subtotal DECIMAL(12,2) NOT NULL
);

-- 6. Tabel reviews
CREATE TABLE IF NOT EXISTS reviews (
    id_review SERIAL PRIMARY KEY,
    id_order INT NOT NULL REFERENCES orders(id_order),
    id_product INT NOT NULL REFERENCES products(id_product),
    id_user INT NOT NULL REFERENCES users(id_user),
    rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
    komentar TEXT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (id_order, id_product, id_user)
);