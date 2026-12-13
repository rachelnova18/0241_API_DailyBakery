const authService = require('../services/auth.service');

const register = async (req, res) => {
    const { nama_lengkap, email, password, no_hp } = req.body;
    if (!nama_lengkap || !email || !password || !no_hp || password.length < 8) {
        return res.status(400).json({ message: 'Data tidak lengkap atau password minimal 8 karakter' });
    }
    try {
        const user = await authService.register(req.body);
        res.status(201).json({ message: 'Registrasi berhasil', user });
    } catch (err) {
        res.status(err.statusCode || 500).json({ message: err.statusCode ? err.message : 'Terjadi kesalahan server', error: err.message });
    }
};

const login = async (req, res) => {
    const { email, password } = req.body;
    if (!email || !password) {
        return res.status(400).json({ message: 'Email dan password wajib diisi' });
    }
    try {
        const data = await authService.login(req.body);
        res.status(200).json({ message: 'Login berhasil', ...data });
    } catch (err) {
        res.status(err.statusCode || 500).json({ message: err.statusCode ? err.message : 'Terjadi kesalahan server', error: err.message });
    }
};

const refresh = async (req, res) => {
    const { refresh_token } = req.body;
    if (!refresh_token) return res.status(401).json({ message: 'Refresh token wajib disertakan' });
    try {
        const tokens = await authService.refresh(refresh_token);
        res.status(200).json(tokens);
    } catch (err) {
        res.status(403).json({ message: err.statusCode ? err.message : 'Refresh token kedaluwarsa' });
    }
};

const logout = async (req, res) => {
    try {
        await authService.logout(req.user.id_user);
        res.status(200).json({ message: 'Logout berhasil' });
    } catch (err) {
        res.status(500).json({ message: 'Terjadi kesalahan server', error: err.message });
    }
};

module.exports = { register, login, refresh, logout };