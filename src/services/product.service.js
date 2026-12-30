const fs = require('fs');
const path = require('path');
const pool = require('../config/database');

const PG_INT_MAX = 2147483647;
const MAX_NAME_LENGTH = 120; // VARCHAR(120) di Kamus Data SRS
const MAX_FOTO_URL_LENGTH = 255; // VARCHAR(255) di Kamus Data SRS
const MAX_PRICE = 9999999999.99; // DECIMAL(12,2) di Kamus Data SRS
const MAX_DESC_LENGTH = 2000;
const MAX_SEARCH_LENGTH = 100;
const ALLOWED_CATEGORIES = ['ROTI_MANIS', 'PASTRY', 'SOURDOUGH', 'CAKE', 'LAINNYA'];
const PRICE_REGEX = /^\d+(\.\d{1,2})?$/;
const UNSAFE_URL_SCHEME_REGEX = /^(javascript|vbscript|data):/i;
const UPLOAD_DIR = path.resolve(__dirname, '../../uploads');

const isLocalProductUpload = (fotoUrl) =>
  typeof fotoUrl === 'string' && fotoUrl.startsWith('/uploads/produk-');

const deleteLocalProductFile = async (fotoUrl) => {
  if (!isLocalProductUpload(fotoUrl)) return;
  const filename = path.basename(fotoUrl);
  if (!filename || filename !== fotoUrl.slice('/uploads/'.length)) return;
  const targetPath = path.resolve(UPLOAD_DIR, filename);
  if (!targetPath.startsWith(UPLOAD_DIR + path.sep)) return;
  try {
    await fs.promises.unlink(targetPath);
  } catch (err) {
    if (err && err.code !== 'ENOENT') {
      console.error('[product.service] Gagal menghapus file foto lama:', err.message);
    }
  }
};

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

const parseCategory = (value, { allowAll = false } = {}) => {
  if (typeof value !== 'string') {
    throw { status: 400, message: 'Kategori produk tidak valid.' };
  }
  const normalized = value.trim().toUpperCase();
  if (allowAll && normalized === 'ALL') {
    return 'ALL';
  }
  if (!ALLOWED_CATEGORIES.includes(normalized)) {
    throw {
      status: 400,
      message: `Kategori harus salah satu dari: ${ALLOWED_CATEGORIES.join(', ')}.`,
    };
  }
  return normalized;
};

const parseNamaProduk = (value) => {
  if (typeof value !== 'string') {
    throw { status: 400, message: 'Nama produk wajib diisi.' };
  }
  const trimmed = value.trim();
  if (trimmed === '') {
    throw { status: 400, message: 'Nama produk wajib diisi.' };
  }
  if (trimmed.length > MAX_NAME_LENGTH) {
    throw { status: 400, message: `Nama produk maksimal ${MAX_NAME_LENGTH} karakter.` };
  }
  return trimmed;
};

const parseDeskripsi = (value) => {
  if (value === undefined || value === null) {
    return null;
  }
  if (typeof value !== 'string') {
    throw { status: 400, message: 'Deskripsi produk harus berupa teks.' };
  }
  const trimmed = value.trim();
  if (trimmed === '') {
    return null;
  }
  if (trimmed.length > MAX_DESC_LENGTH) {
    throw { status: 400, message: `Deskripsi produk maksimal ${MAX_DESC_LENGTH} karakter.` };
  }
  return trimmed;
};

const parseHarga = (value) => {
  if (typeof value !== 'number' && typeof value !== 'string') {
    throw { status: 400, message: 'Harga produk harus berupa angka lebih dari 0.' };
  }
  const str = String(value).trim();
  if (str === '' || !PRICE_REGEX.test(str)) {
    throw { status: 400, message: 'Harga produk harus berupa angka lebih dari 0 (maks. 2 angka desimal).' };
  }
  const parsed = Number(str);
  if (!Number.isFinite(parsed) || parsed <= 0 || parsed > MAX_PRICE) {
    throw { status: 400, message: 'Harga produk harus lebih dari 0.' };
  }
  return parsed;
};

const parseFotoUrl = (value) => {
  if (value === undefined || value === null) {
    return null;
  }
  if (typeof value !== 'string') {
    throw { status: 400, message: 'URL foto produk tidak valid.' };
  }
  const trimmed = value.trim();
  if (trimmed === '') {
    return null;
  }
  if (UNSAFE_URL_SCHEME_REGEX.test(trimmed)) {
    throw { status: 400, message: 'URL foto produk tidak valid.' };
  }
  if (trimmed.length > MAX_FOTO_URL_LENGTH) {
    throw { status: 400, message: `URL foto produk maksimal ${MAX_FOTO_URL_LENGTH} karakter.` };
  }
  return trimmed;
};

const parseBoolean = (value, defaultValue = true) => {
  if (value === undefined || value === null || value === '') {
    return defaultValue;
  }
  if (typeof value === 'boolean') {
    return value;
  }
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (normalized === 'true' || normalized === '1') return true;
    if (normalized === 'false' || normalized === '0') return false;
  }
  throw { status: 400, message: 'Status ketersediaan produk harus berupa true atau false.' };
};

const escapeLike = (text) => text.replace(/[\\%_]/g, '\\$&');

const mapDbError = (err) => {
  if (err && err.code === '23514') {
    throw { status: 400, message: 'Nilai produk tidak memenuhi batas validasi (harga harus > 0).' };
  }
  if (err && err.code === '22001') {
    throw { status: 400, message: 'Panjang teks melebihi batas kolom database.' };
  }
  if (err && err.code === '22P02') {
    throw { status: 400, message: 'Format input produk tidak valid.' };
  }
  throw err;
};

// REQ-8 & REQ-9: Lihat, cari, & filter kategori produk
const getProducts = async (queryParams = {}) => {
  const safeQuery =
    queryParams && typeof queryParams === 'object' && !Array.isArray(queryParams) ? queryParams : {};
  const { search, kategori } = safeQuery;

  let query = 'SELECT * FROM products WHERE 1=1';
  const params = [];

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
      query += ` AND (nama_produk ILIKE $${params.length} ESCAPE '\\' OR COALESCE(deskripsi, '') ILIKE $${params.length} ESCAPE '\\')`;
    }
  }

  if (kategori !== undefined && kategori !== null && String(kategori).trim() !== '') {
    const validCategory = parseCategory(String(kategori), { allowAll: true });
    if (validCategory !== 'ALL') {
      params.push(validCategory);
      query += ` AND kategori = $${params.length}`;
    }
  }

  query += ' ORDER BY created_at DESC, id_product DESC';
  const result = await pool.query(query, params);
  return result.rows;
};

// REQ-11 & REQ-12: Tambah produk baru (ADMIN)
const createProduct = async (payload = {}) => {
  if (payload === null || typeof payload !== 'object' || Array.isArray(payload)) {
    throw { status: 400, message: 'Data produk tidak valid.' };
  }

  const validNama = parseNamaProduk(payload.nama_produk);
  const validKategori = parseCategory(payload.kategori, { allowAll: false });
  const validDeskripsi = parseDeskripsi(payload.deskripsi);
  const validHarga = parseHarga(payload.harga);
  const validFotoUrl = parseFotoUrl(payload.foto_url);
  const validAvailable = parseBoolean(payload.is_available, true);

  try {
    const result = await pool.query(
      `INSERT INTO products (nama_produk, kategori, deskripsi, harga, foto_url, is_available)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [validNama, validKategori, validDeskripsi, validHarga, validFotoUrl, validAvailable]
    );
    return result.rows[0];
  } catch (err) {
    mapDbError(err);
  }
};

// REQ-12 & REQ-13: Ubah produk (ADMIN) — mengembalikan null jika tidak ditemukan
const updateProduct = async (id, payload = {}) => {
  const validId = parsePositiveInt(id, 'ID produk');
  if (payload === null || typeof payload !== 'object' || Array.isArray(payload)) {
    throw { status: 400, message: 'Data pembaruan produk tidak valid.' };
  }

  const existingResult = await pool.query('SELECT * FROM products WHERE id_product = $1', [validId]);
  if (existingResult.rows.length === 0) {
    return null;
  }
  const existing = existingResult.rows[0];

  const validNama =
    payload.nama_produk !== undefined ? parseNamaProduk(payload.nama_produk) : existing.nama_produk;
  const validKategori =
    payload.kategori !== undefined
      ? parseCategory(payload.kategori, { allowAll: false })
      : existing.kategori;
  const validDeskripsi =
    payload.deskripsi !== undefined ? parseDeskripsi(payload.deskripsi) : existing.deskripsi;
  const validHarga = payload.harga !== undefined ? parseHarga(payload.harga) : existing.harga;
  const validFotoUrl =
    payload.foto_url !== undefined ? parseFotoUrl(payload.foto_url) : existing.foto_url;
  const validAvailable =
    payload.is_available !== undefined
      ? parseBoolean(payload.is_available, existing.is_available)
      : existing.is_available;

  try {
    const result = await pool.query(
      `UPDATE products
       SET nama_produk = $1, kategori = $2, deskripsi = $3, harga = $4, foto_url = $5, is_available = $6
       WHERE id_product = $7
       RETURNING *`,
      [validNama, validKategori, validDeskripsi, validHarga, validFotoUrl, validAvailable, validId]
    );
    const updated = result.rows[0] || null;
    if (updated && existing.foto_url && existing.foto_url !== validFotoUrl) {
      await deleteLocalProductFile(existing.foto_url);
    }
    return updated;
  } catch (err) {
    mapDbError(err);
  }
};

// REQ-14: Hapus produk (ADMIN) — tolak 409 jika sudah direferensikan di order_items
const deleteProduct = async (id) => {
  const validId = parsePositiveInt(id, 'ID produk');

  const existingResult = await pool.query(
    'SELECT id_product, foto_url FROM products WHERE id_product = $1',
    [validId]
  );
  if (existingResult.rows.length === 0) {
    return null;
  }
  const existingFotoUrl = existingResult.rows[0].foto_url;

  const refCheck = await pool.query(
    'SELECT id_order_item FROM order_items WHERE id_product = $1 LIMIT 1',
    [validId]
  );
  if (refCheck.rows.length > 0) {
    throw { status: 409, message: 'Produk tidak dapat dihapus karena sudah pernah dipesan.' };
  }

  try {
    const result = await pool.query(
      'DELETE FROM products WHERE id_product = $1 RETURNING id_product',
      [validId]
    );
    const deleted = result.rows[0] || null;
    if (deleted && existingFotoUrl) {
      await deleteLocalProductFile(existingFotoUrl);
    }
    return deleted;
  } catch (err) {
    if (err && err.code === '23503') {
      throw { status: 409, message: 'Produk tidak dapat dihapus karena sudah pernah dipesan.' };
    }
    throw err;
  }
};

module.exports = { getProducts, createProduct, updateProduct, deleteProduct };