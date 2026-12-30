const crypto = require('crypto');
const pool = require('../config/database');

const PG_INT_MAX = 2147483647;
const MAX_MONEY = 9999999999.99; // DECIMAL(12,2) di Kamus Data SRS
const MAX_NOTE_LENGTH = 250; // Selaras dengan CartScreen.kt
const MAX_PROOF_URL_LENGTH = 255; // VARCHAR(255) di Kamus Data SRS
const MAX_SEARCH_LENGTH = 100;

const ALLOWED_ORDER_STATUSES = [
  'MENUNGGU_BAYAR',
  'DIPROSES',
  'SIAP_DIAMBIL',
  'SELESAI',
  'DIBATALKAN',
];
const ALLOWED_PAYMENT_STATUSES = [
  'BELUM_BAYAR',
  'MENUNGGU_VERIFIKASI',
  'TERVERIFIKASI',
  'DITOLAK',
];
const CLOSED_STATUSES_FOR_BUYER = ['DIPROSES', 'SIAP_DIAMBIL', 'SELESAI', 'DIBATALKAN'];

const createHttpError = (status, message) => {
  const err = new Error(message);
  err.status = status;
  err.statusCode = status;
  return err;
};

const roundMoney = (val) => Math.round(val * 100) / 100;

const escapeLike = (text) => text.replace(/[\\%_]/g, '\\$&');

const parsePositiveInt = (value, fieldName) => {
  if (typeof value !== 'number' && typeof value !== 'string') {
    throw createHttpError(400, `${fieldName} harus berupa bilangan bulat positif.`);
  }
  const str = String(value).trim();
  if (!/^\d+$/.test(str)) {
    throw createHttpError(400, `${fieldName} harus berupa bilangan bulat positif.`);
  }
  const parsed = Number(str);
  if (!Number.isSafeInteger(parsed) || parsed <= 0 || parsed > PG_INT_MAX) {
    throw createHttpError(400, `${fieldName} harus berupa bilangan bulat positif.`);
  }
  return parsed;
};

const parseCatatan = (value) => {
  if (value === undefined || value === null) {
    return null;
  }
  if (typeof value !== 'string') {
    throw createHttpError(400, 'Catatan pesanan harus berupa teks.');
  }
  const trimmed = value.trim();
  if (trimmed === '') {
    return null;
  }
  if (trimmed.length > MAX_NOTE_LENGTH) {
    throw createHttpError(400, `Catatan pesanan maksimal ${MAX_NOTE_LENGTH} karakter.`);
  }
  return trimmed;
};

const parseEnumStatus = (value, allowed, fieldName, { allowAll = false } = {}) => {
  if (typeof value !== 'string') {
    throw createHttpError(400, `${fieldName} tidak valid.`);
  }
  const normalized = value.trim().toUpperCase();
  if (allowAll && normalized === 'ALL') {
    return 'ALL';
  }
  if (!allowed.includes(normalized)) {
    throw createHttpError(400, `${fieldName} harus salah satu dari: ${allowed.join(', ')}.`);
  }
  return normalized;
};

const parseSearchKeyword = (value) => {
  if (value === undefined || value === null) {
    return null;
  }
  if (typeof value !== 'string') {
    throw createHttpError(400, 'Kata kunci pencarian harus berupa teks.');
  }
  const trimmed = value.trim();
  if (trimmed === '') {
    return null;
  }
  if (trimmed.length > MAX_SEARCH_LENGTH) {
    throw createHttpError(400, `Kata kunci pencarian maksimal ${MAX_SEARCH_LENGTH} karakter.`);
  }
  return trimmed;
};

const normalizeOrderItems = (items) => {
  if (!Array.isArray(items) || items.length === 0) {
    throw createHttpError(400, 'Pesanan harus memiliki minimal 1 item produk.');
  }

  const aggregated = new Map();
  for (const rawItem of items) {
    if (!rawItem || typeof rawItem !== 'object' || Array.isArray(rawItem)) {
      throw createHttpError(400, 'Format item pesanan tidak valid.');
    }
    const id_product = parsePositiveInt(rawItem.id_product, 'ID produk');
    const jumlah = parsePositiveInt(rawItem.jumlah, 'Jumlah item');
    const nextQty = (aggregated.get(id_product) || 0) + jumlah;
    if (!Number.isSafeInteger(nextQty) || nextQty > PG_INT_MAX) {
      throw createHttpError(400, 'Total jumlah item melebihi batas yang diizinkan.');
    }
    aggregated.set(id_product, nextQty);
  }

  return Array.from(aggregated.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([id_product, jumlah]) => ({ id_product, jumlah }));
};

const generateInvoiceCode = () => {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const year = parts.find((p) => p.type === 'year')?.value;
  const month = parts.find((p) => p.type === 'month')?.value;
  const day = parts.find((p) => p.type === 'day')?.value;
  const randomPart = crypto.randomInt(100000, 1000000);
  return `INV-${year}${month}${day}-${randomPart}`;
};

const insertOrderWithUniqueInvoice = async (client, { id_user, id_schedule, total_harga, catatan }) => {
  const maxAttempts = 5;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const kode_invoice = generateInvoiceCode();
    await client.query('SAVEPOINT sp_insert_order');
    try {
      const orderRes = await client.query(
        `INSERT INTO orders (kode_invoice, id_user, id_schedule, total_harga, catatan)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING *`,
        [kode_invoice, id_user, id_schedule, total_harga, catatan]
      );
      await client.query('RELEASE SAVEPOINT sp_insert_order');
      return orderRes.rows[0];
    } catch (err) {
      await client.query('ROLLBACK TO SAVEPOINT sp_insert_order');
      const isInvoiceConflict =
        err?.code === '23505' && (!err.constraint || err.constraint.includes('kode_invoice'));
      if (isInvoiceConflict && attempt < maxAttempts) {
        continue;
      }
      throw err;
    }
  }
  throw createHttpError(500, 'Gagal menghasilkan kode invoice unik.');
};

const restoreQuotaForOrder = async (client, id_order, id_schedule) => {
  const itemsRes = await client.query(
    `SELECT COALESCE(SUM(jumlah), 0)::int AS total_qty
     FROM order_items
     WHERE id_order = $1`,
    [id_order]
  );
  const totalQty = Number(itemsRes.rows[0]?.total_qty) || 0;
  if (totalQty <= 0) {
    return;
  }

  const poRes = await client.query(
    'SELECT kuota_terisi, kuota_maksimal, status_po FROM po_schedules WHERE id_schedule = $1 FOR UPDATE',
    [id_schedule]
  );
  const schedule = poRes.rows[0];
  if (!schedule) {
    return;
  }

  const currentFilled = Number(schedule.kuota_terisi) || 0;
  const maxQuota = Number(schedule.kuota_maksimal) || 0;
  const newKuotaTerisi = Math.max(0, currentFilled - totalQty);
  const currentStatus = String(schedule.status_po || 'OPEN').toUpperCase();
  const newStatusPo =
    currentStatus === 'FULL' && newKuotaTerisi < maxQuota ? 'OPEN' : currentStatus;

  await client.query(
    `UPDATE po_schedules
     SET kuota_terisi = $1, status_po = $2
     WHERE id_schedule = $3`,
    [newKuotaTerisi, newStatusPo, id_schedule]
  );
};

// 1. REQ-22 & REQ-23: Buat Pesanan Baru (Transaksi Atomik)
const createOrder = async (id_user, payload = {}) => {
  const validUserId = parsePositiveInt(id_user, 'ID pengguna');
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw createHttpError(400, 'Data pesanan tidak valid.');
  }

  const validScheduleId = parsePositiveInt(payload.id_schedule, 'ID jadwal PO');
  const validCatatan = parseCatatan(payload.catatan);
  const normalizedItems = normalizeOrderItems(payload.items);
  const totalQty = normalizedItems.reduce((sum, item) => sum + item.jumlah, 0);

  if (!Number.isSafeInteger(totalQty) || totalQty <= 0 || totalQty > PG_INT_MAX) {
    throw createHttpError(400, 'Total jumlah item tidak valid.');
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Kunci baris jadwal PO agar kuota aman saat banyak pesanan bersamaan
    const poRes = await client.query(
      `SELECT *, (batas_pemesanan < (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Jakarta')) AS is_expired
       FROM po_schedules
       WHERE id_schedule = $1
       FOR UPDATE`,
      [validScheduleId]
    );
    const schedule = poRes.rows[0];
    if (!schedule) {
      throw createHttpError(404, 'Jadwal PO tidak ditemukan.');
    }

    const scheduleStatus = String(schedule.status_po || '').toUpperCase();
    const kuotaTerisi = Number(schedule.kuota_terisi) || 0;
    const kuotaMaksimal = Number(schedule.kuota_maksimal) || 0;

    if (scheduleStatus !== 'OPEN') {
      throw createHttpError(409, `Jadwal PO sudah ${scheduleStatus}.`);
    }
    if (schedule.is_expired) {
      throw createHttpError(409, 'Batas waktu pemesanan untuk jadwal PO ini sudah berakhir.');
    }
    if (kuotaTerisi + totalQty > kuotaMaksimal) {
      const sisa = Math.max(0, kuotaMaksimal - kuotaTerisi);
      throw createHttpError(409, `Kuota PO tidak mencukupi (sisa kuota: ${sisa}).`);
    }

    // Ambil harga produk asli dari database & hitung subtotal
    let total_harga = 0;
    const preparedItems = [];

    for (const item of normalizedItems) {
      const prodRes = await client.query(
        'SELECT id_product, nama_produk, harga, is_available FROM products WHERE id_product = $1',
        [item.id_product]
      );
      const product = prodRes.rows[0];
      if (!product) {
        throw createHttpError(404, `Produk ID ${item.id_product} tidak ditemukan.`);
      }
      if (!product.is_available) {
        throw createHttpError(409, `Produk "${product.nama_produk}" sedang tidak tersedia.`);
      }

      const harga_satuan = roundMoney(Number(product.harga));
      if (!Number.isFinite(harga_satuan) || harga_satuan <= 0) {
        throw createHttpError(400, `Harga produk "${product.nama_produk}" tidak valid.`);
      }

      const subtotal = roundMoney(harga_satuan * item.jumlah);
      total_harga = roundMoney(total_harga + subtotal);
      if (total_harga > MAX_MONEY) {
        throw createHttpError(400, 'Total harga pesanan melebihi batas maksimal sistem.');
      }

      preparedItems.push({
        id_product: product.id_product,
        nama_produk: product.nama_produk,
        jumlah: item.jumlah,
        harga_satuan,
        subtotal,
      });
    }

    const newOrder = await insertOrderWithUniqueInvoice(client, {
      id_user: validUserId,
      id_schedule: validScheduleId,
      total_harga,
      catatan: validCatatan,
    });

    for (const item of preparedItems) {
      await client.query(
        `INSERT INTO order_items (id_order, id_product, jumlah, harga_satuan, subtotal)
         VALUES ($1, $2, $3, $4, $5)`,
        [newOrder.id_order, item.id_product, item.jumlah, item.harga_satuan, item.subtotal]
      );
    }

    // Perbarui kuota_terisi & otomatis ubah status menjadi FULL jika penuh (REQ-20)
    const newKuotaTerisi = kuotaTerisi + totalQty;
    const newStatusPo = newKuotaTerisi >= kuotaMaksimal ? 'FULL' : 'OPEN';
    await client.query(
      `UPDATE po_schedules
       SET kuota_terisi = $1, status_po = $2
       WHERE id_schedule = $3`,
      [newKuotaTerisi, newStatusPo, validScheduleId]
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

// 2. REQ-24 & REQ-25: Riwayat Pesanan Pembeli (mendukung search, status, id_schedule)
const getMyOrders = async (id_user, queryParams = {}) => {
  const validUserId = parsePositiveInt(id_user, 'ID pengguna');
  const safeQuery =
    queryParams && typeof queryParams === 'object' && !Array.isArray(queryParams)
      ? queryParams
      : {};

  const params = [validUserId];
  let query = `
    SELECT o.*, p.nama_batch, p.tanggal_pengambilan,
           COALESCE(
             json_agg(
               json_build_object(
                 'id_order_item', oi.id_order_item,
                 'id_product', oi.id_product,
                 'nama_produk', pr.nama_produk,
                 'jumlah', oi.jumlah,
                 'harga_satuan', oi.harga_satuan,
                 'subtotal', oi.subtotal
               ) ORDER BY oi.id_order_item ASC
             ) FILTER (WHERE oi.id_order_item IS NOT NULL), '[]'
           ) AS items
    FROM orders o
    JOIN po_schedules p ON o.id_schedule = p.id_schedule
    LEFT JOIN order_items oi ON o.id_order = oi.id_order
    LEFT JOIN products pr ON oi.id_product = pr.id_product
    WHERE o.id_user = $1
  `;

  const rawStatus = safeQuery.status_pesanan ?? safeQuery.status;
  if (rawStatus !== undefined && rawStatus !== null && String(rawStatus).trim() !== '') {
    const validStatus = parseEnumStatus(String(rawStatus), ALLOWED_ORDER_STATUSES, 'Status pesanan', {
      allowAll: true,
    });
    if (validStatus !== 'ALL') {
      params.push(validStatus);
      query += ` AND o.status_pesanan = $${params.length}`;
    }
  }

  if (
    safeQuery.id_schedule !== undefined &&
    safeQuery.id_schedule !== null &&
    String(safeQuery.id_schedule).trim() !== ''
  ) {
    const validScheduleId = parsePositiveInt(safeQuery.id_schedule, 'ID jadwal PO');
    params.push(validScheduleId);
    query += ` AND o.id_schedule = $${params.length}`;
  }

  const keyword = parseSearchKeyword(safeQuery.search);
  if (keyword) {
    params.push(`%${escapeLike(keyword)}%`);
    query += ` AND (o.kode_invoice ILIKE $${params.length} ESCAPE '\\' OR p.nama_batch ILIKE $${params.length} ESCAPE '\\')`;
  }

  query +=
    ' GROUP BY o.id_order, p.nama_batch, p.tanggal_pengambilan ORDER BY o.created_at DESC, o.id_order DESC';
  const result = await pool.query(query, params);
  return result.rows;
};

// 3. REQ-24 & REQ-25: Semua Pesanan (Khusus Admin, dukung search, status_pesanan, id_schedule)
const getAllOrders = async (queryParams = {}) => {
  const safeQuery =
    queryParams && typeof queryParams === 'object' && !Array.isArray(queryParams)
      ? queryParams
      : {};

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
               ) ORDER BY oi.id_order_item ASC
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

  const rawStatus = safeQuery.status_pesanan ?? safeQuery.status;
  if (rawStatus !== undefined && rawStatus !== null && String(rawStatus).trim() !== '') {
    const validStatus = parseEnumStatus(String(rawStatus), ALLOWED_ORDER_STATUSES, 'Status pesanan', {
      allowAll: true,
    });
    if (validStatus !== 'ALL') {
      params.push(validStatus);
      query += ` AND o.status_pesanan = $${params.length}`;
    }
  }

  if (
    safeQuery.id_schedule !== undefined &&
    safeQuery.id_schedule !== null &&
    String(safeQuery.id_schedule).trim() !== ''
  ) {
    const validScheduleId = parsePositiveInt(safeQuery.id_schedule, 'ID jadwal PO');
    params.push(validScheduleId);
    query += ` AND o.id_schedule = $${params.length}`;
  }

  const keyword = parseSearchKeyword(safeQuery.search);
  if (keyword) {
    params.push(`%${escapeLike(keyword)}%`);
    query += ` AND (o.kode_invoice ILIKE $${params.length} ESCAPE '\\' OR u.nama_lengkap ILIKE $${params.length} ESCAPE '\\' OR p.nama_batch ILIKE $${params.length} ESCAPE '\\')`;
  }

  query +=
    ' GROUP BY o.id_order, u.nama_lengkap, u.no_hp, p.nama_batch, p.tanggal_pengambilan ORDER BY o.created_at DESC, o.id_order DESC';
  const result = await pool.query(query, params);
  return result.rows;
};

// 4. REQ-24: Detail Pesanan dengan isolasi data berdasarkan role
const getOrderById = async (id_order, id_user, userRole) => {
  const validOrderId = parsePositiveInt(id_order, 'ID pesanan');
  const validUserId = parsePositiveInt(id_user, 'ID pengguna');
  const normalizedRole = typeof userRole === 'string' ? userRole.trim().toUpperCase() : '';

  const result = await pool.query(
    `SELECT o.*, u.nama_lengkap AS nama_pembeli, u.no_hp AS no_hp_pembeli,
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
                ) ORDER BY oi.id_order_item ASC
              ) FILTER (WHERE oi.id_order_item IS NOT NULL), '[]'
            ) AS items
     FROM orders o
     JOIN users u ON o.id_user = u.id_user
     JOIN po_schedules p ON o.id_schedule = p.id_schedule
     LEFT JOIN order_items oi ON o.id_order = oi.id_order
     LEFT JOIN products pr ON oi.id_product = pr.id_product
     WHERE o.id_order = $1
     GROUP BY o.id_order, u.nama_lengkap, u.no_hp, p.nama_batch, p.tanggal_pengambilan`,
    [validOrderId]
  );

  const order = result.rows[0];
  if (!order) {
    throw createHttpError(404, 'Pesanan tidak ditemukan.');
  }
  if (normalizedRole !== 'ADMIN' && Number(order.id_user) !== validUserId) {
    throw createHttpError(403, 'Kamu tidak memiliki izin untuk melihat pesanan ini.');
  }
  return order;
};

// 5. REQ-27 & REQ-30: Ubah item atau catatan pesanan (selama BELUM_BAYAR)
const updateOrder = async (id_order, id_user, userRole, payload = {}) => {
  const validOrderId = parsePositiveInt(id_order, 'ID pesanan');
  const validUserId = parsePositiveInt(id_user, 'ID pengguna');
  const normalizedRole = typeof userRole === 'string' ? userRole.trim().toUpperCase() : '';

  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw createHttpError(400, 'Data pembaruan pesanan tidak valid.');
  }

  const hasItems = payload.items !== undefined;
  const hasCatatan = payload.catatan !== undefined;
  if (!hasItems && !hasCatatan) {
    throw createHttpError(400, 'Minimal isi item pesanan atau catatan yang ingin diperbarui.');
  }

  const validCatatan = hasCatatan ? parseCatatan(payload.catatan) : null;
  const normalizedItems = hasItems ? normalizeOrderItems(payload.items) : null;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const orderRes = await client.query(
      'SELECT * FROM orders WHERE id_order = $1 FOR UPDATE',
      [validOrderId]
    );
    const existingOrder = orderRes.rows[0];
    if (!existingOrder) {
      throw createHttpError(404, 'Pesanan tidak ditemukan.');
    }
    if (normalizedRole !== 'ADMIN' && Number(existingOrder.id_user) !== validUserId) {
      throw createHttpError(403, 'Kamu hanya dapat mengubah pesanan milikmu sendiri.');
    }

    const currentOrderStatus = String(existingOrder.status_pesanan || '').toUpperCase();
    const currentPaymentStatus = String(existingOrder.status_pembayaran || '').toUpperCase();

    if (CLOSED_STATUSES_FOR_BUYER.includes(currentOrderStatus)) {
      throw createHttpError(
        409,
        `Pesanan dengan status ${currentOrderStatus} tidak dapat diubah.`
      );
    }
    if (currentPaymentStatus !== 'BELUM_BAYAR') {
      throw createHttpError(
        409,
        'Pesanan hanya dapat diubah selama status pembayaran masih BELUM_BAYAR.'
      );
    }

    let nextTotalHarga = existingOrder.total_harga;
    let preparedItems = null;

    if (hasItems) {
      const poRes = await client.query(
        'SELECT * FROM po_schedules WHERE id_schedule = $1 FOR UPDATE',
        [existingOrder.id_schedule]
      );
      const schedule = poRes.rows[0];
      if (!schedule) {
        throw createHttpError(404, 'Jadwal PO untuk pesanan ini tidak ditemukan.');
      }

      const oldItemsRes = await client.query(
        'SELECT id_product, jumlah FROM order_items WHERE id_order = $1',
        [validOrderId]
      );
      const oldQtyMap = new Map();
      let oldTotalQty = 0;
      for (const row of oldItemsRes.rows) {
        const qty = Number(row.jumlah) || 0;
        oldTotalQty += qty;
        oldQtyMap.set(Number(row.id_product), (oldQtyMap.get(Number(row.id_product)) || 0) + qty);
      }

      const newTotalQty = normalizedItems.reduce((sum, item) => sum + item.jumlah, 0);
      const deltaQty = newTotalQty - oldTotalQty;
      const kuotaTerisi = Number(schedule.kuota_terisi) || 0;
      const kuotaMaksimal = Number(schedule.kuota_maksimal) || 0;
      const scheduleStatus = String(schedule.status_po || '').toUpperCase();

      if (deltaQty > 0) {
        if (scheduleStatus === 'CLOSED') {
          throw createHttpError(409, 'Jadwal PO sudah CLOSED, jumlah item tidak dapat ditambah.');
        }
        if (kuotaTerisi + deltaQty > kuotaMaksimal) {
          const sisa = Math.max(0, kuotaMaksimal - kuotaTerisi);
          throw createHttpError(409, `Kuota PO tidak mencukupi untuk penambahan (sisa kuota: ${sisa}).`);
        }
      }

      let recalculatedTotal = 0;
      preparedItems = [];

      for (const item of normalizedItems) {
        const prodRes = await client.query(
          'SELECT id_product, nama_produk, harga, is_available FROM products WHERE id_product = $1',
          [item.id_product]
        );
        const product = prodRes.rows[0];
        if (!product) {
          throw createHttpError(404, `Produk ID ${item.id_product} tidak ditemukan.`);
        }
        const prevQty = oldQtyMap.get(item.id_product) || 0;
        if (!product.is_available && item.jumlah > prevQty) {
          throw createHttpError(409, `Produk "${product.nama_produk}" sedang tidak tersedia.`);
        }

        const harga_satuan = roundMoney(Number(product.harga));
        if (!Number.isFinite(harga_satuan) || harga_satuan <= 0) {
          throw createHttpError(400, `Harga produk "${product.nama_produk}" tidak valid.`);
        }

        const subtotal = roundMoney(harga_satuan * item.jumlah);
        recalculatedTotal = roundMoney(recalculatedTotal + subtotal);
        if (recalculatedTotal > MAX_MONEY) {
          throw createHttpError(400, 'Total harga pesanan melebihi batas maksimal sistem.');
        }

        preparedItems.push({
          id_product: product.id_product,
          nama_produk: product.nama_produk,
          jumlah: item.jumlah,
          harga_satuan,
          subtotal,
        });
      }

      await client.query('DELETE FROM order_items WHERE id_order = $1', [validOrderId]);
      for (const item of preparedItems) {
        await client.query(
          `INSERT INTO order_items (id_order, id_product, jumlah, harga_satuan, subtotal)
           VALUES ($1, $2, $3, $4, $5)`,
          [validOrderId, item.id_product, item.jumlah, item.harga_satuan, item.subtotal]
        );
      }

      const newKuotaTerisi = Math.max(0, kuotaTerisi + deltaQty);
      const newStatusPo =
        scheduleStatus === 'CLOSED'
          ? 'CLOSED'
          : newKuotaTerisi >= kuotaMaksimal
            ? 'FULL'
            : 'OPEN';
      await client.query(
        `UPDATE po_schedules
         SET kuota_terisi = $1, status_po = $2
         WHERE id_schedule = $3`,
        [newKuotaTerisi, newStatusPo, existingOrder.id_schedule]
      );

      nextTotalHarga = recalculatedTotal;
    }

    const nextCatatan = hasCatatan ? validCatatan : existingOrder.catatan;
    const updatedRes = await client.query(
      `UPDATE orders
       SET total_harga = $1, catatan = $2
       WHERE id_order = $3
       RETURNING *`,
      [nextTotalHarga, nextCatatan, validOrderId]
    );

    await client.query('COMMIT');
    if (preparedItems) {
      return { ...updatedRes.rows[0], items: preparedItems };
    }
    return updatedRes.rows[0];
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

// 6. REQ-28: Ubah Status Pesanan / Pembayaran (Khusus Admin) + kembalikan kuota jika DIBATALKAN
const updateOrderStatus = async (id_order, payload = {}) => {
  const validOrderId = parsePositiveInt(id_order, 'ID pesanan');
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw createHttpError(400, 'Data pembaruan status tidak valid.');
  }

  const rawOrderStatus = payload.status_pesanan;
  const rawPaymentStatus = payload.status_pembayaran;
  const hasOrderStatus =
    rawOrderStatus !== undefined && rawOrderStatus !== null && String(rawOrderStatus).trim() !== '';
  const hasPaymentStatus =
    rawPaymentStatus !== undefined &&
    rawPaymentStatus !== null &&
    String(rawPaymentStatus).trim() !== '';

  if (!hasOrderStatus && !hasPaymentStatus) {
    throw createHttpError(
      400,
      'Minimal isi status pesanan atau status pembayaran yang ingin diperbarui.'
    );
  }

  const validOrderStatus = hasOrderStatus
    ? parseEnumStatus(String(rawOrderStatus), ALLOWED_ORDER_STATUSES, 'Status pesanan')
    : null;
  const validPaymentStatus = hasPaymentStatus
    ? parseEnumStatus(String(rawPaymentStatus), ALLOWED_PAYMENT_STATUSES, 'Status pembayaran')
    : null;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const existingRes = await client.query(
      'SELECT * FROM orders WHERE id_order = $1 FOR UPDATE',
      [validOrderId]
    );
    const existing = existingRes.rows[0];
    if (!existing) {
      await client.query('ROLLBACK');
      return null;
    }

    const currentOrderStatus = String(existing.status_pesanan || '').toUpperCase();

    if (
      currentOrderStatus === 'DIBATALKAN' &&
      validOrderStatus &&
      validOrderStatus !== 'DIBATALKAN'
    ) {
      throw createHttpError(409, 'Pesanan yang sudah dibatalkan tidak dapat diaktifkan kembali.');
    }
    if (
      currentOrderStatus === 'SELESAI' &&
      validOrderStatus &&
      validOrderStatus !== 'SELESAI'
    ) {
      throw createHttpError(409, 'Pesanan yang sudah selesai tidak dapat diubah statusnya.');
    }

    if (validOrderStatus === 'DIBATALKAN' && currentOrderStatus !== 'DIBATALKAN') {
      await restoreQuotaForOrder(client, validOrderId, existing.id_schedule);
    }

    const result = await client.query(
      `UPDATE orders
       SET status_pesanan = COALESCE($1, status_pesanan),
           status_pembayaran = COALESCE($2, status_pembayaran)
       WHERE id_order = $3
       RETURNING *`,
      [validOrderStatus, validPaymentStatus, validOrderId]
    );

    await client.query('COMMIT');
    return result.rows[0] || null;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

// 7. REQ-29 & REQ-30: Batalkan Pesanan + pengembalian kuota PO atomik
const cancelOrder = async (id_order, id_user, userRole) => {
  const validOrderId = parsePositiveInt(id_order, 'ID pesanan');
  const validUserId = parsePositiveInt(id_user, 'ID pengguna');
  const normalizedRole = typeof userRole === 'string' ? userRole.trim().toUpperCase() : '';

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const orderRes = await client.query(
      'SELECT * FROM orders WHERE id_order = $1 FOR UPDATE',
      [validOrderId]
    );
    const existing = orderRes.rows[0];
    if (!existing) {
      throw createHttpError(404, 'Pesanan tidak ditemukan.');
    }
    if (normalizedRole !== 'ADMIN' && Number(existing.id_user) !== validUserId) {
      throw createHttpError(403, 'Kamu hanya dapat membatalkan pesanan milikmu sendiri.');
    }

    const currentOrderStatus = String(existing.status_pesanan || '').toUpperCase();
    const currentPaymentStatus = String(existing.status_pembayaran || '').toUpperCase();

    if (currentOrderStatus === 'DIBATALKAN') {
      throw createHttpError(409, 'Pesanan ini sudah dibatalkan.');
    }
    if (currentOrderStatus === 'SELESAI') {
      throw createHttpError(409, 'Pesanan yang sudah selesai tidak dapat dibatalkan.');
    }

    if (normalizedRole !== 'ADMIN') {
      if (CLOSED_STATUSES_FOR_BUYER.includes(currentOrderStatus)) {
        throw createHttpError(
          409,
          `Pesanan dengan status ${currentOrderStatus} tidak dapat dibatalkan.`
        );
      }
      if (currentPaymentStatus === 'TERVERIFIKASI') {
        throw createHttpError(
          409,
          'Pesanan yang pembayarannya sudah terverifikasi tidak dapat dibatalkan.'
        );
      }
    }

    await restoreQuotaForOrder(client, validOrderId, existing.id_schedule);

    const updatedRes = await client.query(
      `UPDATE orders
       SET status_pesanan = 'DIBATALKAN'
       WHERE id_order = $1
       RETURNING *`,
      [validOrderId]
    );

    await client.query('COMMIT');
    return updatedRes.rows[0];
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

// 8. REQ-26: Unggah Bukti Pembayaran (set status_pembayaran = MENUNGGU_VERIFIKASI)
const uploadPaymentProof = async (orderId, userId, buktiBayarUrl) => {
  const validOrderId = parsePositiveInt(orderId, 'ID pesanan');
  const validUserId = parsePositiveInt(userId, 'ID pengguna');

  if (typeof buktiBayarUrl !== 'string' || buktiBayarUrl.trim() === '') {
    throw createHttpError(400, 'URL bukti pembayaran wajib diisi.');
  }
  const cleanUrl = buktiBayarUrl.trim();
  if (cleanUrl.length > MAX_PROOF_URL_LENGTH) {
    throw createHttpError(400, `URL bukti pembayaran maksimal ${MAX_PROOF_URL_LENGTH} karakter.`);
  }

  const checkRes = await pool.query(
    'SELECT id_order, id_user, status_pesanan, status_pembayaran FROM orders WHERE id_order = $1',
    [validOrderId]
  );
  const existing = checkRes.rows[0];
  if (!existing) {
    throw createHttpError(404, 'Pesanan tidak ditemukan.');
  }
  if (Number(existing.id_user) !== validUserId) {
    throw createHttpError(403, 'Kamu hanya dapat mengunggah bukti bayar untuk pesanan milikmu sendiri.');
  }

  const currentOrderStatus = String(existing.status_pesanan || '').toUpperCase();
  const currentPaymentStatus = String(existing.status_pembayaran || '').toUpperCase();

  if (CLOSED_STATUSES_FOR_BUYER.includes(currentOrderStatus)) {
    throw createHttpError(
      409,
      `Bukti bayar tidak dapat diunggah untuk pesanan berstatus ${currentOrderStatus}.`
    );
  }
  if (currentPaymentStatus === 'TERVERIFIKASI') {
    throw createHttpError(409, 'Pembayaran pesanan ini sudah terverifikasi.');
  }

  const result = await pool.query(
    `UPDATE orders
     SET bukti_bayar_url = $1,
         status_pembayaran = 'MENUNGGU_VERIFIKASI'
     WHERE id_order = $2
       AND id_user = $3
       AND status_pembayaran <> 'TERVERIFIKASI'
     RETURNING *`,
    [cleanUrl, validOrderId, validUserId]
  );
  if (result.rows.length === 0) {
    throw createHttpError(409, 'Pembayaran pesanan sudah terverifikasi atau status telah berubah.');
  }
  return result.rows[0];
};

module.exports = {
  createOrder,
  getMyOrders,
  getAllOrders,
  getOrderById,
  updateOrder,
  updateOrderStatus,
  cancelOrder,
  uploadPaymentProof,
};