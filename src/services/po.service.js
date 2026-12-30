const pool = require('../config/database');

const PG_INT_MAX = 2147483647;
const MAX_BATCH_NAME_LENGTH = 100; // VARCHAR(100) di Kamus Data SRS
const MAX_SEARCH_LENGTH = 100;
const ALLOWED_PO_STATUSES = ['OPEN', 'FULL', 'CLOSED'];

const DATE_ONLY_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const DATE_PREFIX_REGEX = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})?)?$/i;
const NAIVE_TIMESTAMP_REGEX = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?)?$/;
const TZ_TIMESTAMP_REGEX = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?(Z|([+-])(\d{2}):(\d{2}))$/i;

const pad2 = (num) => String(num).padStart(2, '0');

const formatLocalDate = (date) =>
  `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;

const formatLocalTimestamp = (date) =>
  `${formatLocalDate(date)} ${pad2(date.getHours())}:${pad2(date.getMinutes())}:${pad2(date.getSeconds())}`;

const isValidCalendarDate = (year, month, day) => {
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
};

const isValidTime = (hour, minute, second) =>
  hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59 && second >= 0 && second <= 59;

const escapeLike = (text) => text.replace(/[\\%_]/g, '\\$&');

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

const parseNamaBatch = (value) => {
  if (typeof value !== 'string') {
    throw { status: 400, message: 'Nama batch PO wajib diisi.' };
  }
  const trimmed = value.trim();
  if (trimmed === '') {
    throw { status: 400, message: 'Nama batch PO wajib diisi.' };
  }
  if (trimmed.length > MAX_BATCH_NAME_LENGTH) {
    throw { status: 400, message: `Nama batch PO maksimal ${MAX_BATCH_NAME_LENGTH} karakter.` };
  }
  return trimmed;
};

const parseStatusPo = (value, { allowAll = false } = {}) => {
  if (typeof value !== 'string') {
    throw { status: 400, message: 'Status jadwal PO tidak valid.' };
  }
  const normalized = value.trim().toUpperCase();
  if (allowAll && normalized === 'ALL') {
    return 'ALL';
  }
  if (!ALLOWED_PO_STATUSES.includes(normalized)) {
    throw {
      status: 400,
      message: `Status jadwal PO harus salah satu dari: ${ALLOWED_PO_STATUSES.join(', ')}.`,
    };
  }
  return normalized;
};

const parseDateOnly = (value, fieldName) => {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) {
      throw { status: 400, message: `${fieldName} tidak valid.` };
    }
    return formatLocalDate(value);
  }
  if (typeof value !== 'string') {
    throw { status: 400, message: `${fieldName} wajib diisi dengan format YYYY-MM-DD.` };
  }
  const trimmed = value.trim();
  const match = DATE_ONLY_REGEX.exec(trimmed) || DATE_PREFIX_REGEX.exec(trimmed);
  if (!match) {
    throw { status: 400, message: `${fieldName} harus berformat YYYY-MM-DD.` };
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!isValidCalendarDate(year, month, day)) {
    throw { status: 400, message: `${fieldName} bukan tanggal yang valid.` };
  }
  return `${match[1]}-${match[2]}-${match[3]}`;
};

const parseDeadlineTimestamp = (value) => {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) {
      throw { status: 400, message: 'Batas pemesanan tidak valid.' };
    }
    return {
      dbValue: formatLocalTimestamp(value),
      dateOnly: formatLocalDate(value),
    };
  }
  if (typeof value !== 'string') {
    throw { status: 400, message: 'Batas pemesanan wajib diisi.' };
  }
  const trimmed = value.trim();
  if (trimmed === '') {
    throw { status: 400, message: 'Batas pemesanan wajib diisi.' };
  }

  const naiveMatch = NAIVE_TIMESTAMP_REGEX.exec(trimmed);
  if (naiveMatch) {
    const year = Number(naiveMatch[1]);
    const month = Number(naiveMatch[2]);
    const day = Number(naiveMatch[3]);
    const hour = naiveMatch[4] !== undefined ? Number(naiveMatch[4]) : 23;
    const minute = naiveMatch[5] !== undefined ? Number(naiveMatch[5]) : 59;
    const second =
      naiveMatch[6] !== undefined ? Number(naiveMatch[6]) : naiveMatch[4] !== undefined ? 0 : 59;

    if (!isValidCalendarDate(year, month, day) || !isValidTime(hour, minute, second)) {
      throw { status: 400, message: 'Format tanggal atau jam batas pemesanan tidak valid.' };
    }
    const dateOnly = `${naiveMatch[1]}-${naiveMatch[2]}-${naiveMatch[3]}`;
    return {
      dbValue: `${dateOnly} ${pad2(hour)}:${pad2(minute)}:${pad2(second)}`,
      dateOnly,
    };
  }

  const tzMatch = TZ_TIMESTAMP_REGEX.exec(trimmed);
  if (tzMatch) {
    const year = Number(tzMatch[1]);
    const month = Number(tzMatch[2]);
    const day = Number(tzMatch[3]);
    const hour = Number(tzMatch[4]);
    const minute = Number(tzMatch[5]);
    const second = tzMatch[6] !== undefined ? Number(tzMatch[6]) : 0;

    if (!isValidCalendarDate(year, month, day) || !isValidTime(hour, minute, second)) {
      throw { status: 400, message: 'Format tanggal atau jam batas pemesanan tidak valid.' };
    }
    if (tzMatch[7].toUpperCase() !== 'Z') {
      const offsetHour = Number(tzMatch[9]);
      const offsetMin = Number(tzMatch[10]);
      if (offsetHour > 23 || offsetMin > 59) {
        throw { status: 400, message: 'Zona waktu batas pemesanan tidak valid.' };
      }
    }
    const parsed = new Date(trimmed);
    if (Number.isNaN(parsed.getTime())) {
      throw { status: 400, message: 'Batas pemesanan tidak valid.' };
    }
    return {
      dbValue: formatLocalTimestamp(parsed),
      dateOnly: formatLocalDate(parsed),
    };
  }

  throw {
    status: 400,
    message: 'Batas pemesanan harus berformat YYYY-MM-DD atau YYYY-MM-DD HH:mm:ss.',
  };
};

const validatePickupAfterDeadline = (pickupDateOnly, deadlineDateOnly) => {
  if (pickupDateOnly < deadlineDateOnly) {
    throw {
      status: 400,
      message: 'Tanggal pengambilan tidak boleh lebih awal dari batas pemesanan.',
    };
  }
};

const mapDbError = (err) => {
  if (err && err.code === '23514') {
    throw { status: 400, message: 'Nilai jadwal PO tidak memenuhi batas validasi database.' };
  }
  if (err && err.code === '22001') {
    throw { status: 400, message: 'Panjang nama batch melebihi batas kolom database.' };
  }
  if (err && (err.code === '22007' || err.code === '22008' || err.code === '22P02')) {
    throw { status: 400, message: 'Format tanggal, jam, atau angka jadwal PO tidak valid.' };
  }
  throw err;
};

// Otomatis menutup jadwal PO (OPEN/FULL) yang sudah melewati batas_pemesanan (zona WIB)
const autoCloseExpiredSchedules = async (client = pool) => {
  await client.query(
    `UPDATE po_schedules
     SET status_po = 'CLOSED'
     WHERE status_po IN ('OPEN', 'FULL')
       AND batas_pemesanan <= (NOW() AT TIME ZONE 'Asia/Jakarta')`
  );
};

// REQ-17 & REQ-18: Lihat jadwal PO + sisa kuota + pencarian nama_batch & filter status_po
const getPoSchedules = async (queryParams = {}) => {
  const safeQuery =
    queryParams && typeof queryParams === 'object' && !Array.isArray(queryParams) ? queryParams : {};
  const { status, search } = safeQuery;

  await autoCloseExpiredSchedules();

  let query = `
    SELECT po_schedules.*,
           GREATEST(kuota_maksimal - kuota_terisi, 0)::int AS sisa_kuota
    FROM po_schedules
    WHERE 1=1
  `;
  const params = [];

  if (status !== undefined && status !== null && String(status).trim() !== '') {
    const validStatus = parseStatusPo(String(status), { allowAll: true });
    if (validStatus !== 'ALL') {
      params.push(validStatus);
      query += ` AND status_po = $${params.length}`;
    }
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
      query += ` AND nama_batch ILIKE $${params.length} ESCAPE '\\'`;
    }
  }

  query += ' ORDER BY tanggal_pengambilan ASC, id_schedule ASC';
  const result = await pool.query(query, params);
  return result.rows;
};

// REQ-15 & REQ-16: Buat jadwal PO baru (ADMIN)
const createPoSchedule = async (payload = {}) => {
  if (payload === null || typeof payload !== 'object' || Array.isArray(payload)) {
    throw { status: 400, message: 'Data jadwal PO tidak valid.' };
  }

  const validNamaBatch = parseNamaBatch(payload.nama_batch);
  const validDeadline = parseDeadlineTimestamp(payload.batas_pemesanan);
  const validPickupDate = parseDateOnly(payload.tanggal_pengambilan, 'Tanggal pengambilan');
  const validKuotaMaks = parsePositiveInt(payload.kuota_maksimal, 'Kuota maksimal');

  validatePickupAfterDeadline(validPickupDate, validDeadline.dateOnly);

  try {
    const result = await pool.query(
      `INSERT INTO po_schedules (nama_batch, batas_pemesanan, tanggal_pengambilan, kuota_maksimal, kuota_terisi, status_po)
       VALUES ($1, $2, $3, $4, 0, 'OPEN')
       RETURNING *, GREATEST(kuota_maksimal - kuota_terisi, 0)::int AS sisa_kuota`,
      [validNamaBatch, validDeadline.dbValue, validPickupDate, validKuotaMaks]
    );
    return result.rows[0];
  } catch (err) {
    mapDbError(err);
  }
};

// REQ-16, REQ-19 & REQ-20: Ubah jadwal PO (ADMIN) — mengembalikan null jika tidak ditemukan
const updatePoSchedule = async (id, payload = {}) => {
  const validId = parsePositiveInt(id, 'ID jadwal PO');
  if (payload === null || typeof payload !== 'object' || Array.isArray(payload)) {
    throw { status: 400, message: 'Data pembaruan jadwal PO tidak valid.' };
  }

  await autoCloseExpiredSchedules();

  const existingResult = await pool.query(
    'SELECT * FROM po_schedules WHERE id_schedule = $1',
    [validId]
  );
  if (existingResult.rows.length === 0) {
    return null;
  }
  const existing = existingResult.rows[0];
  const existingKuotaTerisi = Number(existing.kuota_terisi) || 0;

  const validNamaBatch =
    payload.nama_batch !== undefined ? parseNamaBatch(payload.nama_batch) : existing.nama_batch;
  const validDeadline =
    payload.batas_pemesanan !== undefined
      ? parseDeadlineTimestamp(payload.batas_pemesanan)
      : parseDeadlineTimestamp(existing.batas_pemesanan);
  const validPickupDate =
    payload.tanggal_pengambilan !== undefined
      ? parseDateOnly(payload.tanggal_pengambilan, 'Tanggal pengambilan')
      : parseDateOnly(existing.tanggal_pengambilan, 'Tanggal pengambilan');
  const validKuotaMaks =
    payload.kuota_maksimal !== undefined
      ? parsePositiveInt(payload.kuota_maksimal, 'Kuota maksimal')
      : Number(existing.kuota_maksimal);

  if (validKuotaMaks < existingKuotaTerisi) {
    throw {
      status: 400,
      message: `Kuota maksimal tidak boleh kurang dari kuota terisi (${existingKuotaTerisi}).`,
    };
  }

  validatePickupAfterDeadline(validPickupDate, validDeadline.dateOnly);

  const hasExplicitStatus =
    payload.status_po !== undefined &&
    payload.status_po !== null &&
    String(payload.status_po).trim() !== '';

  let nextStatus = hasExplicitStatus
    ? parseStatusPo(String(payload.status_po), { allowAll: false })
    : existing.status_po || 'OPEN';

  const expiredCheck = await pool.query(
    "SELECT ($1::timestamp <= (NOW() AT TIME ZONE 'Asia/Jakarta')) AS is_expired",
    [validDeadline.dbValue]
  );
  const isDeadlineExpired = Boolean(expiredCheck.rows[0] && expiredCheck.rows[0].is_expired);

  if (isDeadlineExpired && nextStatus !== 'CLOSED') {
    if (hasExplicitStatus && nextStatus === 'OPEN') {
      throw {
        status: 400,
        message: 'Batas pemesanan sudah lewat. Perpanjang batas pemesanan terlebih dahulu untuk membuka jadwal PO.',
      };
    }
    nextStatus = 'CLOSED';
  }

  // REQ-20: otomatis FULL jika kuota terisi sudah mencapai kuota maksimal
  if (nextStatus === 'OPEN' && existingKuotaTerisi >= validKuotaMaks) {
    nextStatus = 'FULL';
  }

  try {
    const result = await pool.query(
      `UPDATE po_schedules
       SET nama_batch = $1,
           batas_pemesanan = $2,
           tanggal_pengambilan = $3,
           kuota_maksimal = $4,
           status_po = $5
       WHERE id_schedule = $6
       RETURNING *, GREATEST(kuota_maksimal - kuota_terisi, 0)::int AS sisa_kuota`,
      [validNamaBatch, validDeadline.dbValue, validPickupDate, validKuotaMaks, nextStatus, validId]
    );
    return result.rows[0] || null;
  } catch (err) {
    mapDbError(err);
  }
};

// REQ-21: Hapus jadwal PO (ADMIN) — tolak 409 jika sudah direferensikan di orders
const deletePoSchedule = async (id) => {
  const validId = parsePositiveInt(id, 'ID jadwal PO');

  const existingResult = await pool.query(
    'SELECT id_schedule FROM po_schedules WHERE id_schedule = $1',
    [validId]
  );
  if (existingResult.rows.length === 0) {
    return null;
  }

  const refCheck = await pool.query(
    'SELECT id_order FROM orders WHERE id_schedule = $1 LIMIT 1',
    [validId]
  );
  if (refCheck.rows.length > 0) {
    throw {
      status: 409,
      message: 'Jadwal PO tidak dapat dihapus karena sudah memiliki pesanan terkait.',
    };
  }

  try {
    const result = await pool.query(
      'DELETE FROM po_schedules WHERE id_schedule = $1 RETURNING id_schedule',
      [validId]
    );
    return result.rows[0] || null;
  } catch (err) {
    if (err && err.code === '23503') {
      throw {
        status: 409,
        message: 'Jadwal PO tidak dapat dihapus karena sudah memiliki pesanan terkait.',
      };
    }
    throw err;
  }
};

module.exports = {
  getPoSchedules,
  createPoSchedule,
  updatePoSchedule,
  deletePoSchedule,
  autoCloseExpiredSchedules,
};