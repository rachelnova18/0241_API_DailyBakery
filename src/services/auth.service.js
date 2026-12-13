const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('../config/database');

const generateTokens = (user) => {
    const payload = { id_user: user.id_user, email: user.email, role: user.role };
    const access_token = jwt.sign(
        payload,
        process.env.JWT_ACCESS_SECRET || 'dailybakery_access_secret',
        { expiresIn: process.env.JWT_ACCESS_EXPIRES || '15m' }
    );
    const refresh_token = jwt.sign(
        payload,
        process.env.JWT_REFRESH_SECRET || 'dailybakery_refresh_secret',
        { expiresIn: process.env.JWT_REFRESH_EXPIRES || '7d' }
    );
    return { access_token, refresh_token };
};

const register = async ({ nama_lengkap, email, password, no_hp }) => {
    const existing = await pool.query('SELECT id_user FROM users WHERE email = $1', [email]);
    if (existing.rows.length > 0) {
        const err = new Error('Email sudah terdaftar');
        err.statusCode = 409;
        throw err;
    }

    const password_hash = await bcrypt.hash(password, 10);
    const result = await pool.query(
        `INSERT INTO users (nama_lengkap, email, password_hash, no_hp, role)
         VALUES ($1, $2, $3, $4, 'PEMBELI')
         RETURNING id_user, nama_lengkap, email, no_hp, role`,
        [nama_lengkap, email, password_hash, no_hp]
    );
    return result.rows[0];
};

const login = async ({ email, password }) => {
    const result = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
    const user = result.rows[0];
    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
        const err = new Error('Email atau kata sandi salah');
        err.statusCode = 401;
        throw err;
    }

    const { access_token, refresh_token } = generateTokens(user);
    await pool.query('UPDATE users SET refresh_token = $1 WHERE id_user = $2', [refresh_token, user.id_user]);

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
    const decoded = jwt.verify(refresh_token, process.env.JWT_REFRESH_SECRET || 'dailybakery_refresh_secret');
    const result = await pool.query(
        'SELECT * FROM users WHERE id_user = $1 AND refresh_token = $2',
        [decoded.id_user, refresh_token]
    );
    const user = result.rows[0];
    if (!user) {
        const err = new Error('Refresh token tidak valid');
        err.statusCode = 403;
        throw err;
    }

    const tokens = generateTokens(user);
    await pool.query('UPDATE users SET refresh_token = $1 WHERE id_user = $2', [tokens.refresh_token, user.id_user]);
    return tokens;
};

const logout = async (id_user) => {
    await pool.query('UPDATE users SET refresh_token = NULL WHERE id_user = $1', [id_user]);
};

module.exports = { register, login, refresh, logout };