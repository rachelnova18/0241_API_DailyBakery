const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('./db');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use('/uploads', express.static('uploads'));

// Helper: Generate Access & Refresh Token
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

// Middleware: Verifikasi Access Token
const verifyToken = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    if (!token) return res.status(401).json({ message: 'Token tidak ditemukan' });

    jwt.verify(token, process.env.JWT_ACCESS_SECRET || 'dailybakery_access_secret', (err, decoded) => {
        if (err) return res.status(401).json({ message: 'Access token tidak valid atau kedaluwarsa' });
        req.user = decoded;
        next();
    });
};

// Cek server berjalan
app.get('/', (req, res) => {
    res.json({ message: 'DailyBakery API is running!' });
});

// 1. Endpoint Register
app.post('/api/auth/register', async (req, res) => {
    const { nama_lengkap, email, password, no_hp } = req.body;
    if (!nama_lengkap || !email || !password || !no_hp || password.length < 8) {
        return res.status(400).json({ message: 'Data tidak lengkap atau password minimal 8 karakter' });
    }

    try {
        const existing = await pool.query('SELECT id_user FROM users WHERE email = $1', [email]);
        if (existing.rows.length > 0) {
            return res.status(409).json({ message: 'Email sudah terdaftar' });
        }

        const password_hash = await bcrypt.hash(password, 10);
        const result = await pool.query(
            `INSERT INTO users (nama_lengkap, email, password_hash, no_hp, role)
             VALUES ($1, $2, $3, $4, 'PEMBELI')
             RETURNING id_user, nama_lengkap, email, no_hp, role`,
            [nama_lengkap, email, password_hash, no_hp]
        );

        res.status(201).json({
            message: 'Registrasi berhasil',
            user: result.rows[0]
        });
    } catch (err) {
        res.status(500).json({ message: 'Terjadi kesalahan server', error: err.message });
    }
});

// 2. Endpoint Login
app.post('/api/auth/login', async (req, res) => {
    const { email, password } = req.body;
    if (!email || !password) {
        return res.status(400).json({ message: 'Email dan password wajib diisi' });
    }

    try {
        const result = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
        const user = result.rows[0];
        if (!user || !(await bcrypt.compare(password, user.password_hash))) {
            return res.status(401).json({ message: 'Email atau kata sandi salah' });
        }

        const { access_token, refresh_token } = generateTokens(user);
        await pool.query('UPDATE users SET refresh_token = $1 WHERE id_user = $2', [refresh_token, user.id_user]);

        res.status(200).json({
            message: 'Login berhasil',
            access_token,
            refresh_token,
            user: {
                id_user: user.id_user,
                nama_lengkap: user.nama_lengkap,
                email: user.email,
                no_hp: user.no_hp,
                role: user.role
            }
        });
    } catch (err) {
        res.status(500).json({ message: 'Terjadi kesalahan server', error: err.message });
    }
});

// 3. Endpoint Auto-Refresh Token
app.post('/api/auth/refresh', async (req, res) => {
    const { refresh_token } = req.body;
    if (!refresh_token) return res.status(401).json({ message: 'Refresh token wajib disertakan' });

    try {
        const decoded = jwt.verify(refresh_token, process.env.JWT_REFRESH_SECRET || 'dailybakery_refresh_secret');
        const result = await pool.query(
            'SELECT * FROM users WHERE id_user = $1 AND refresh_token = $2',
            [decoded.id_user, refresh_token]
        );
        const user = result.rows[0];
        if (!user) return res.status(403).json({ message: 'Refresh token tidak valid' });

        const tokens = generateTokens(user);
        await pool.query('UPDATE users SET refresh_token = $1 WHERE id_user = $2', [tokens.refresh_token, user.id_user]);

        res.status(200).json(tokens);
    } catch (err) {
        res.status(403).json({ message: 'Refresh token kedaluwarsa' });
    }
});

// 4. Endpoint Logout
app.post('/api/auth/logout', verifyToken, async (req, res) => {
    try {
        await pool.query('UPDATE users SET refresh_token = NULL WHERE id_user = $1', [req.user.id_user]);
        res.status(200).json({ message: 'Logout berhasil' });
    } catch (err) {
        res.status(500).json({ message: 'Terjadi kesalahan server', error: err.message });
    }
});

app.listen(PORT, () => {
    console.log(`DailyBakery API running on http://localhost:${PORT}`);
});