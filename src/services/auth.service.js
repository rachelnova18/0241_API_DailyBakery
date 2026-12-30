const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('../config/database');

const PG_INT_MAX = 2147483647;
const MAX_NAME_LENGTH = 100; // VARCHAR(100) di schema.sql
const MAX_EMAIL_LENGTH = 100; // VARCHAR(100) di schema.sql
const MAX_PHONE_LENGTH = 20; // VARCHAR(20) di schema.sql
const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_BYTES = 72; // Batas input aman bcrypt

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_CHARS_REGEX = /^\+?[\d\s-]+$/;

const createHttpError = (status, message) => {
  const err = new Error(message);
  err.status = status;
  err.statusCode = status;
  return err;
};

const getJwtSecret = (envKey, devFallback) => {
  const secret = process.env[envKey];
  if (secret) return secret;
  if (process.env.NODE_ENV === 'production') {
    throw new Error(`${envKey} wajib diatur pada environment produksi`);
  }
  return devFallback;
};

const parsePositiveInt = (value, fieldName, status = 400) => {
  if (typeof value !== 'number' && typeof value !== 'string') {
    throw createHttpError(status, `${fieldName} tidak valid`);
  }
  const str = String(value).trim();
  if (!/^\d+$/.test(str)) {
    throw createHttpError(status, `${fieldName} tidak valid`);
  }
  const parsed = Number(str);
  if (!Number.isSafeInteger(parsed) || parsed <= 0 || parsed > PG_INT_MAX) {
    throw createHttpError(status, `${fieldName} tidak valid`);
  }
  return parsed;
};

const parseNamaLengkap = (value) => {
  if (typeof value !== 'string') {
    throw createHttpError(400, 'Nama lengkap wajib diisi');
  }
  const trimmed = value.trim();
  if (!trimmed) {
    throw createHttpError(400, 'Nama lengkap wajib diisi');
  }
  if (trimmed.length > MAX_NAME_LENGTH) {
    throw createHttpError(400, `Nama lengkap maksimal ${MAX_NAME_LENGTH} karakter`);
  }
  return trimmed;
};

const parseEmail = (value, { strict = true, status = 400, message } = {}) => {
  if (typeof value !== 'string') {
    throw createHttpError(status, message || 'Email wajib diisi');
  }
  const normalized = value.trim().toLowerCase();
  if (!normalized) {
    throw createHttpError(status, message || 'Email wajib diisi');
  }
  if (normalized.length > MAX_EMAIL_LENGTH) {
    throw createHttpError(status, message || `Email maksimal ${MAX_EMAIL_LENGTH} karakter`);
  }
  if (strict && !EMAIL_REGEX.test(normalized)) {
    throw createHttpError(status, message || 'Format email tidak valid');
  }
  return normalized;
};

const parseNoHp = (value) => {
  if (typeof value !== 'string') {
    throw createHttpError(400, 'Nomor HP wajib diisi');
  }
  const trimmed = value.trim();
  if (!trimmed) {
    throw createHttpError(400, 'Nomor HP wajib diisi');
  }
  if (trimmed.length > MAX_PHONE_LENGTH || !PHONE_CHARS_REGEX.test(trimmed)) {
    throw createHttpError(400, 'Format nomor HP tidak valid');
  }
  const digitsOnly = trimmed.replace(/\D/g, '');
  if (digitsOnly.length < 8 || digitsOnly.length > 15) {
    throw createHttpError(400, 'Nomor HP harus terdiri dari 8 sampai 15 digit');
  }
  return trimmed;
};

const parseNewPassword = (value) => {
  if (typeof value !== 'string' || value.length < MIN_PASSWORD_LENGTH || value.trim().length === 0) {
    throw createHttpError(400, `Password minimal ${MIN_PASSWORD_LENGTH} karakter`);
  }
  if (Buffer.byteLength(value, 'utf8') > MAX_PASSWORD_BYTES) {
    throw createHttpError(400, `Password maksimal ${MAX_PASSWORD_BYTES} karakter`);
  }
  return value;
};

const generateTokens = (user) => {
  const accessSecret = getJwtSecret('JWT_ACCESS_SECRET', 'dailybakery_access_secret');
  const refreshSecret = getJwtSecret('JWT_REFRESH_SECRET', 'dailybakery_refresh_secret');
  const basePayload = { id_user: user.id_user, email: user.email, role: user.role };

  const access_token = jwt.sign(
    { ...basePayload, token_type: 'access' },
    accessSecret,
    { algorithm: 'HS256', expiresIn: process.env.JWT_ACCESS_EXPIRES || '15m' }
  );
  const refresh_token = jwt.sign(
    { ...basePayload, token_type: 'refresh', jti: crypto.randomBytes(16).toString('hex') },
    refreshSecret,
    { algorithm: 'HS256', expiresIn: process.env.JWT_REFRESH_EXPIRES || '7d' }
  );

  return { access_token, refresh_token };
};

const register = async (payload = {}) => {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw createHttpError(400, 'Data registrasi tidak valid');
  }

  const nama_lengkap = parseNamaLengkap(payload.nama_lengkap);
  const email = parseEmail(payload.email);
  const password = parseNewPassword(payload.password);
  const no_hp = parseNoHp(payload.no_hp);

  const existing = await pool.query(
    'SELECT id_user FROM users WHERE LOWER(email) = $1 LIMIT 1',
    [email]
  );
  if (existing.rows.length > 0) {
    throw createHttpError(409, 'Email sudah terdaftar');
  }

  const password_hash = await bcrypt.hash(password, 10);

  try {
    const result = await pool.query(
      `INSERT INTO users (nama_lengkap, email, password_hash, no_hp, role)
       VALUES ($1, $2, $3, $4, 'PEMBELI')
       RETURNING id_user, nama_lengkap, email, no_hp, role`,
      [nama_lengkap, email, password_hash, no_hp]
    );
    return result.rows[0];
  } catch (err) {
    if (err?.code === '23505') {
      throw createHttpError(409, 'Email sudah terdaftar');
    }
    if (err?.code === '22001' || err?.code === '23514') {
      throw createHttpError(400, 'Data registrasi tidak memenuhi batas kolom database');
    }
    throw err;
  }
};

const login = async (payload = {}) => {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw createHttpError(400, 'Data login tidak valid');
  }

  const email = parseEmail(payload.email, { strict: false });
  if (typeof payload.password !== 'string' || payload.password.length === 0) {
    throw createHttpError(400, 'Email dan password wajib diisi');
  }

  const result = await pool.query(
    `SELECT id_user, nama_lengkap, email, password_hash, no_hp, role
     FROM users
     WHERE LOWER(email) = $1
     ORDER BY id_user ASC
     LIMIT 1`,
    [email]
  );
  const user = result.rows[0];

  if (!user || !(await bcrypt.compare(payload.password, user.password_hash))) {
    throw createHttpError(401, 'Email atau kata sandi salah');
  }

  const { access_token, refresh_token } = generateTokens(user);
  await pool.query(
    'UPDATE users SET refresh_token = $1 WHERE id_user = $2',
    [refresh_token, user.id_user]
  );

  return {
    access_token,
    refresh_token,
    user: {
      id_user: user.id_user,
      nama_lengkap: user.nama_lengkap,
      email: user.email,
      no_hp: user.no_hp,
      role: user.role,
    },
  };
};

const refresh = async (refresh_token) => {
  if (typeof refresh_token !== 'string' || !refresh_token.trim()) {
    throw createHttpError(401, 'Refresh token wajib disertakan');
  }
  const cleanToken = refresh_token.trim();
  const refreshSecret = getJwtSecret('JWT_REFRESH_SECRET', 'dailybakery_refresh_secret');

  let decoded;
  try {
    decoded = jwt.verify(cleanToken, refreshSecret, { algorithms: ['HS256'] });
  } catch (_) {
    throw createHttpError(403, 'Refresh token tidak valid atau kedaluwarsa');
  }

  if (
    !decoded ||
    typeof decoded !== 'object' ||
    decoded.token_type !== 'refresh' ||
    !Number.isInteger(decoded.id_user) ||
    decoded.id_user <= 0
  ) {
    throw createHttpError(403, 'Refresh token tidak valid');
  }

  const result = await pool.query(
    `SELECT id_user, nama_lengkap, email, no_hp, role
     FROM users
     WHERE id_user = $1 AND refresh_token = $2`,
    [decoded.id_user, cleanToken]
  );
  const user = result.rows[0];
  if (!user) {
    throw createHttpError(403, 'Refresh token tidak valid');
  }

  const tokens = generateTokens(user);
  await pool.query(
    'UPDATE users SET refresh_token = $1 WHERE id_user = $2',
    [tokens.refresh_token, user.id_user]
  );
  return tokens;
};

const logout = async (id_user) => {
  const validUserId = parsePositiveInt(id_user, 'ID pengguna', 401);
  await pool.query('UPDATE users SET refresh_token = NULL WHERE id_user = $1', [validUserId]);
};

module.exports = { register, login, refresh, logout };