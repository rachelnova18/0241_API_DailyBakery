const authService = require('../services/auth.service');

const handleControllerError = (res, err, fallbackMessage) => {
  const rawStatus = Number.isInteger(err?.status)
    ? err.status
    : Number.isInteger(err?.statusCode)
      ? err.statusCode
      : 500;
  const status = rawStatus >= 400 && rawStatus < 500 ? rawStatus : 500;

  if (status >= 500) {
    console.error(`[auth.controller] ${fallbackMessage}:`, err);
    return res.status(500).json({ message: fallbackMessage });
  }

  return res.status(status).json({
    message: err?.message || fallbackMessage,
  });
};

const register = async (req, res) => {
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    return res.status(400).json({ message: 'Data registrasi tidak valid' });
  }

  try {
    const user = await authService.register(req.body);
    return res.status(201).json({ message: 'Registrasi berhasil', user });
  } catch (err) {
    return handleControllerError(res, err, 'Terjadi kesalahan server');
  }
};

const login = async (req, res) => {
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    return res.status(400).json({ message: 'Data login tidak valid' });
  }

  try {
    const data = await authService.login(req.body);
    return res.status(200).json({ message: 'Login berhasil', ...data });
  } catch (err) {
    return handleControllerError(res, err, 'Terjadi kesalahan server');
  }
};

const refresh = async (req, res) => {
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    return res.status(401).json({ message: 'Refresh token wajib disertakan' });
  }

  try {
    const tokens = await authService.refresh(req.body.refresh_token);
    return res.status(200).json(tokens);
  } catch (err) {
    return handleControllerError(res, err, 'Terjadi kesalahan server');
  }
};

const logout = async (req, res) => {
  const userId = req.user?.id_user;
  if (!userId) {
    return res.status(401).json({ message: 'Sesi tidak valid, silakan login kembali' });
  }

  try {
    await authService.logout(userId);
    return res.status(200).json({ message: 'Logout berhasil' });
  } catch (err) {
    return handleControllerError(res, err, 'Terjadi kesalahan server');
  }
};

module.exports = { register, login, refresh, logout };