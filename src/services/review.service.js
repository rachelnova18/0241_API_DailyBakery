const pool = require('../config/database');

const PG_INT_MAX = 2147483647;
const MAX_COMMENT_LENGTH = 500; // pengaman tambahan; sesuaikan jika perlu
const MAX_SEARCH_LENGTH = 100;

const parsePositiveInt = (value, fieldName) => {
  if (typeof value !== 'number' && typeof value !== 'string') {
    throw { status: 400, message: `${fieldName} harus berupa bilangan bulat positif.` };
  }
  const str = String(value).trim();
  if (!/^\d+$/.test(str)) {
    throw { status: 400, message: `${fieldName} harus berupa bilangan bulat positif.` };
  }
  const parsed = Number(str);
  if (!Number.isSafeInteger(parsed) || parsed <= 0 || parsed > PG_INT_MAX) {
    throw { status: 400, message: `${fieldName} harus berupa bilangan bulat positif.` };
  }
  return parsed;
};

const parseRating = (value, fieldName = 'Rating') => {
  if (typeof value !== 'number' && typeof value !== 'string') {
    throw { status: 400, message: `${fieldName} harus berupa bilangan bulat antara 1 sampai 5.` };
  }
  const str = String(value).trim();
  if (!/^[1-5]$/.test(str)) {
    throw { status: 400, message: `${fieldName} harus berupa bilangan bulat antara 1 sampai 5.` };
  }
  return Number(str);
};

const normalizeKomentar = (value) => {
  if (value === undefined || value === null) {
    return null;
  }
  if (typeof value !== 'string') {
    throw { status: 400, message: 'Komentar harus berupa teks.' };
  }
  const trimmed = value.trim();
  if (trimmed === '') {
    return null;
  }
  if (trimmed.length > MAX_COMMENT_LENGTH) {
    throw { status: 400, message: `Komentar maksimal ${MAX_COMMENT_LENGTH} karakter.` };
  }
  return trimmed;
};

const escapeLike = (text) => text.replace(/[\\%_]/g, '\\$&');

// REQ-31 & REQ-32: Tambah ulasan (hanya untuk pesanan SELESAI milik pembeli)
const createReview = async (payload = {}) => {
  if (payload === null || typeof payload !== 'object' || Array.isArray(payload)) {
    throw { status: 400, message: 'Data ulasan tidak valid.' };
  }

  const { idUser, idOrder, idProduct, rating, komentar } = payload;

  const validUserId = parsePositiveInt(idUser, 'ID pengguna');
  const validOrderId = parsePositiveInt(idOrder, 'ID pesanan');
  const validProductId = parsePositiveInt(idProduct, 'ID produk');
  const validRating = parseRating(rating);
  const validKomentar = normalizeKomentar(komentar);

  // Pastikan pesanan milik user dan statusnya SELESAI
  const orderCheck = await pool.query(
    `SELECT id_order, status_pesanan
     FROM orders
     WHERE id_order = $1 AND id_user = $2`,
    [validOrderId, validUserId]
  );

  if (orderCheck.rows.length === 0) {
    throw { status: 404, message: 'Pesanan tidak ditemukan.' };
  }
  if (orderCheck.rows[0].status_pesanan !== 'SELESAI') {
    throw { status: 400, message: 'Ulasan hanya dapat diberikan untuk pesanan yang sudah SELESAI.' };
  }

  // Pastikan produk benar-benar dibeli pada pesanan tersebut
  const itemCheck = await pool.query(
    `SELECT id_order_item
     FROM order_items
     WHERE id_order = $1 AND id_product = $2`,
    [validOrderId, validProductId]
  );
  if (itemCheck.rows.length === 0) {
    throw { status: 400, message: 'Produk tidak ditemukan dalam pesanan ini.' };
  }

  // Cek apakah user sudah pernah mengulas produk ini di pesanan yang sama
  const existing = await pool.query(
    `SELECT id_review
     FROM reviews
     WHERE id_order = $1 AND id_product = $2 AND id_user = $3`,
    [validOrderId, validProductId, validUserId]
  );
  if (existing.rows.length > 0) {
    throw { status: 409, message: 'Kamu sudah memberikan ulasan untuk produk ini pada pesanan tersebut.' };
  }

  try {
    const result = await pool.query(
      `INSERT INTO reviews (id_order, id_product, id_user, rating, komentar)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [validOrderId, validProductId, validUserId, validRating, validKomentar]
    );
    return result.rows[0];
  } catch (err) {
    if (err && err.code === '23505') {
      throw { status: 409, message: 'Kamu sudah memberikan ulasan untuk produk ini pada pesanan tersebut.' };
    }
    if (err && err.code === '23514') {
      throw { status: 400, message: 'Rating harus berupa bilangan bulat antara 1 sampai 5.' };
    }
    if (err && err.code === '23503') {
      throw { status: 400, message: 'Referensi pesanan, produk, atau pengguna tidak valid.' };
    }
    throw err;
  }
};

// REQ-33 & REQ-34: Ambil ulasan per produk + rata-rata rating + filter bintang & search
const getReviewsByProduct = async (idProduct, query = {}) => {
  const validProductId = parsePositiveInt(idProduct, 'ID produk');
  const { rating, search } =
    query && typeof query === 'object' && !Array.isArray(query) ? query : {};

  // Pastikan produk ada agar ID tak dikenal mengembalikan 404
  const productCheck = await pool.query(
    `SELECT id_product FROM products WHERE id_product = $1`,
    [validProductId]
  );
  if (productCheck.rows.length === 0) {
    throw { status: 404, message: 'Produk tidak ditemukan.' };
  }

  const params = [validProductId];
  let whereClause = 'WHERE r.id_product = $1';

  if (rating !== undefined && rating !== null && String(rating).trim() !== '') {
    const validRating = parseRating(rating, 'Filter rating');
    params.push(validRating);
    whereClause += ` AND r.rating = $${params.length}`;
  }

  if (search !== undefined && search !== null) {
    if (typeof search !== 'string') {
      throw { status: 400, message: 'Kata kunci pencarian harus berupa teks.' };
    }
    const trimmedSearch = search.trim();
    if (trimmedSearch !== '') {
      if (trimmedSearch.length > MAX_SEARCH_LENGTH) {
        throw { status: 400, message: `Kata kunci pencarian maksimal ${MAX_SEARCH_LENGTH} karakter.` };
      }
      params.push(`%${escapeLike(trimmedSearch)}%`);
      whereClause += ` AND (COALESCE(r.komentar, '') ILIKE $${params.length} ESCAPE '\\' OR u.nama_lengkap ILIKE $${params.length} ESCAPE '\\')`;
    }
  }

  const reviewsQuery = await pool.query(
    `SELECT r.id_review, r.id_order, r.id_product, r.id_user,
            u.nama_lengkap AS nama_pembeli,
            r.rating, r.komentar, r.created_at
     FROM reviews r
     JOIN users u ON r.id_user = u.id_user
     ${whereClause}
     ORDER BY r.created_at DESC`,
    params
  );

  const statsQuery = await pool.query(
    `SELECT COALESCE(ROUND(AVG(rating)::numeric, 1), 0) AS average_rating,
            COUNT(*)::int AS total_reviews
     FROM reviews
     WHERE id_product = $1`,
    [validProductId]
  );

  return {
    average_rating: parseFloat(statsQuery.rows[0].average_rating),
    total_reviews: statsQuery.rows[0].total_reviews,
    reviews: reviewsQuery.rows,
  };
};

// REQ-35: Edit ulasan milik sendiri
const updateReview = async (idReview, idUser, payload = {}) => {
  const validReviewId = parsePositiveInt(idReview, 'ID ulasan');
  const validUserId = parsePositiveInt(idUser, 'ID pengguna');

  if (payload === null || typeof payload !== 'object' || Array.isArray(payload)) {
    throw { status: 400, message: 'Data pembaruan ulasan tidak valid.' };
  }

  const { rating, komentar } = payload;
  const hasRating = rating !== undefined;
  const hasKomentar = komentar !== undefined;

  if (!hasRating && !hasKomentar) {
    throw { status: 400, message: 'Minimal isi rating atau komentar yang ingin diperbarui.' };
  }

  const validRating = hasRating ? parseRating(rating) : null;
  const validKomentar = hasKomentar ? normalizeKomentar(komentar) : null;

  const check = await pool.query(
    `SELECT id_review, id_user FROM reviews WHERE id_review = $1`,
    [validReviewId]
  );
  if (check.rows.length === 0) {
    throw { status: 404, message: 'Ulasan tidak ditemukan.' };
  }
  if (Number(check.rows[0].id_user) !== validUserId) {
    throw { status: 403, message: 'Kamu hanya dapat mengubah ulasan milikmu sendiri.' };
  }

  const fields = [];
  const params = [];

  if (hasRating) {
    params.push(validRating);
    fields.push(`rating = $${params.length}`);
  }
  if (hasKomentar) {
    params.push(validKomentar);
    fields.push(`komentar = $${params.length}`);
  }

  params.push(validReviewId, validUserId);
  const result = await pool.query(
    `UPDATE reviews
     SET ${fields.join(', ')}
     WHERE id_review = $${params.length - 1} AND id_user = $${params.length}
     RETURNING *`,
    params
  );

  if (result.rows.length === 0) {
    throw { status: 404, message: 'Ulasan tidak ditemukan.' };
  }
  return result.rows[0];
};

// REQ-36: Hapus ulasan (oleh pemilik ulasan atau ADMIN)
const deleteReview = async (idReview, idUser, userRole) => {
  const validReviewId = parsePositiveInt(idReview, 'ID ulasan');
  const validUserId = parsePositiveInt(idUser, 'ID pengguna');
  const normalizedRole = typeof userRole === 'string' ? userRole.trim().toUpperCase() : '';

  const check = await pool.query(
    `SELECT id_review, id_user FROM reviews WHERE id_review = $1`,
    [validReviewId]
  );
  if (check.rows.length === 0) {
    throw { status: 404, message: 'Ulasan tidak ditemukan.' };
  }
  if (Number(check.rows[0].id_user) !== validUserId && normalizedRole !== 'ADMIN') {
    throw { status: 403, message: 'Tidak memiliki izin untuk menghapus ulasan ini.' };
  }

  const deleted = await pool.query(
    `DELETE FROM reviews WHERE id_review = $1 RETURNING id_review`,
    [validReviewId]
  );
  if (deleted.rows.length === 0) {
    throw { status: 404, message: 'Ulasan tidak ditemukan.' };
  }
  return { message: 'Ulasan berhasil dihapus.' };
};

module.exports = {
  createReview,
  getReviewsByProduct,
  updateReview,
  deleteReview,
};