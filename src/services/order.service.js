const pool = require('../config/database');

const generateInvoiceCode = () => {
    const now = new Date();
    const datePart = now.toISOString().slice(0, 10).replace(/-/g, '');
    const randomPart = Math.floor(1000 + Math.random() * 9000);
    return `INV-${datePart}-${randomPart}`;
};

// 1. Buat Pesanan Baru (Transaksi Atomik)
const createOrder = async (id_user, { id_schedule, catatan, items }) => {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');

        // Kunci baris jadwal PO agar kuota aman saat banyak pesanan bersamaan
        const poRes = await client.query(
            'SELECT * FROM po_schedules WHERE id_schedule = $1 FOR UPDATE',
            [id_schedule]
        );
        const schedule = poRes.rows[0];
        if (!schedule) {
            const err = new Error('Jadwal PO tidak ditemukan');
            err.statusCode = 404;
            throw err;
        }
        if (schedule.status_po !== 'OPEN') {
            const err = new Error(`Jadwal PO sudah ${schedule.status_po}`);
            err.statusCode = 400;
            throw err;
        }

        // Hitung total jumlah item & cek kuota
        const totalQty = items.reduce((sum, item) => sum + Number(item.jumlah), 0);
        if (schedule.kuota_terisi + totalQty > schedule.kuota_maksimal) {
            const sisa = schedule.kuota_maksimal - schedule.kuota_terisi;
            const err = new Error(`Kuota PO tidak mencukupi (sisa kuota: ${sisa})`);
            err.statusCode = 400;
            throw err;
        }

        // Ambil harga produk asli dari database & hitung subtotal
        let total_harga = 0;
        const preparedItems = [];

        for (const item of items) {
            const prodRes = await client.query(
                'SELECT id_product, nama_produk, harga, is_available FROM products WHERE id_product = $1',
                [item.id_product]
            );
            const product = prodRes.rows[0];
            if (!product) {
                const err = new Error(`Produk ID ${item.id_product} tidak ditemukan`);
                err.statusCode = 404;
                throw err;
            }
            if (!product.is_available) {
                const err = new Error(`Produk "${product.nama_produk}" sedang tidak tersedia`);
                err.statusCode = 400;
                throw err;
            }

            const harga_satuan = Number(product.harga);
            const jumlah = Number(item.jumlah);
            const subtotal = harga_satuan * jumlah;
            total_harga += subtotal;

            preparedItems.push({
                id_product: product.id_product,
                nama_produk: product.nama_produk,
                jumlah,
                harga_satuan,
                subtotal,
            });
        }

        // Simpan ke tabel orders
        const kode_invoice = generateInvoiceCode();
        const orderRes = await client.query(
            `INSERT INTO orders (kode_invoice, id_user, id_schedule, total_harga, catatan)
             VALUES ($1, $2, $3, $4, $5)
             RETURNING *`,
            [kode_invoice, id_user, id_schedule, total_harga, catatan || null]
        );
        const newOrder = orderRes.rows[0];

        // Simpan ke tabel order_items
        for (const item of preparedItems) {
            await client.query(
                `INSERT INTO order_items (id_order, id_product, jumlah, harga_satuan, subtotal)
                 VALUES ($1, $2, $3, $4, $5)`,
                [newOrder.id_order, item.id_product, item.jumlah, item.harga_satuan, item.subtotal]
            );
        }

        // Perbarui kuota_terisi & otomatis ubah status menjadi FULL jika penuh
        const newKuotaTerisi = schedule.kuota_terisi + totalQty;
        const newStatusPo = newKuotaTerisi >= schedule.kuota_maksimal ? 'FULL' : 'OPEN';
        await client.query(
            `UPDATE po_schedules
             SET kuota_terisi = $1, status_po = $2
             WHERE id_schedule = $3`,
            [newKuotaTerisi, newStatusPo, id_schedule]
        );

        await client.query('COMMIT');
        return { ...newOrder, items: preparedItems };
    } catch (err) {
        await client.query('ROLLBACK');
        throw err;
    } finally {
        client.release();
    }
};

// 2. Riwayat Pesanan Pembeli
const getMyOrders = async (id_user) => {
    const result = await pool.query(
        `SELECT o.*, p.nama_batch, p.tanggal_pengambilan,
                COALESCE(
                    json_agg(
                        json_build_object(
                            'id_order_item', oi.id_order_item,
                            'id_product', oi.id_product,
                            'nama_produk', pr.nama_produk,
                            'jumlah', oi.jumlah,
                            'harga_satuan', oi.harga_satuan,
                            'subtotal', oi.subtotal
                        )
                    ) FILTER (WHERE oi.id_order_item IS NOT NULL), '[]'
                ) AS items
         FROM orders o
         JOIN po_schedules p ON o.id_schedule = p.id_schedule
         LEFT JOIN order_items oi ON o.id_order = oi.id_order
         LEFT JOIN products pr ON oi.id_product = pr.id_product
         WHERE o.id_user = $1
         GROUP BY o.id_order, p.nama_batch, p.tanggal_pengambilan
         ORDER BY o.created_at DESC`,
        [id_user]
    );
    return result.rows;
};

// 3. Semua Pesanan (Khusus Admin, dukung filter ?status_pesanan=...&id_schedule=...)
const getAllOrders = async ({ status_pesanan, id_schedule }) => {
    let query = `
        SELECT o.*, u.nama_lengkap AS nama_pembeli, u.no_hp AS no_hp_pembeli,
               p.nama_batch, p.tanggal_pengambilan,
               COALESCE(
                   json_agg(
                       json_build_object(
                           'id_order_item', oi.id_order_item,
                           'id_product', oi.id_product,
                           'nama_produk', pr.nama_produk,
                           'jumlah', oi.jumlah,
                           'harga_satuan', oi.harga_satuan,
                           'subtotal', oi.subtotal
                       )
                   ) FILTER (WHERE oi.id_order_item IS NOT NULL), '[]'
               ) AS items
        FROM orders o
        JOIN users u ON o.id_user = u.id_user
        JOIN po_schedules p ON o.id_schedule = p.id_schedule
        LEFT JOIN order_items oi ON o.id_order = oi.id_order
        LEFT JOIN products pr ON oi.id_product = pr.id_product
        WHERE 1=1
    `;
    const params = [];

    if (status_pesanan && status_pesanan !== 'ALL') {
        params.push(status_pesanan);
        query += ` AND o.status_pesanan = $${params.length}`;
    }
    if (id_schedule) {
        params.push(id_schedule);
        query += ` AND o.id_schedule = $${params.length}`;
    }

    query += ' GROUP BY o.id_order, u.nama_lengkap, u.no_hp, p.nama_batch, p.tanggal_pengambilan ORDER BY o.created_at DESC';
    const result = await pool.query(query, params);
    return result.rows;
};

// 4. Ubah Status Pesanan / Pembayaran (Khusus Admin)
const updateOrderStatus = async (id_order, { status_pesanan, status_pembayaran }) => {
    const result = await pool.query(
        `UPDATE orders
         SET status_pesanan = COALESCE($1, status_pesanan),
             status_pembayaran = COALESCE($2, status_pembayaran)
         WHERE id_order = $3
         RETURNING *`,
        [status_pesanan || null, status_pembayaran || null, id_order]
    );
    return result.rows[0] || null;
};

const uploadPaymentProof = async (orderId, userId, buktiBayarUrl) => {
  const query = `
    UPDATE orders
    SET bukti_bayar_url = $1
    WHERE id_order = $2 AND id_user = $3
    RETURNING *;
  `;
  const result = await pool.query(query, [buktiBayarUrl, orderId, userId]);
  if (result.rows.length === 0) {
    throw new Error('Pesanan tidak ditemukan atau bukan milik Anda');
  }
  return result.rows[0];
};

module.exports = { createOrder, getMyOrders, getAllOrders, updateOrderStatus, uploadPaymentProof };