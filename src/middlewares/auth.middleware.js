const jwt = require('jsonwebtoken');

const getAccessSecret = () => {
  const secret = process.env.JWT_ACCESS_SECRET;
  if (secret) return secret;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('JWT_ACCESS_SECRET wajib diatur pada environment produksi');
  }
  return 'dailybakery_access_secret';
};

const verifyToken = (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (typeof authHeader !== 'string') {
    return res.status(401).json({ message: 'Token tidak ditemukan' });
  }

  const parts = authHeader.trim().split(/\s+/);
  if (parts.length !== 2 || parts[0].toLowerCase() !== 'bearer' || !parts[1]) {
    return res.status(401).json({ message: 'Format header Authorization harus Bearer <token>' });
  }

  let accessSecret;
  try {
    accessSecret = getAccessSecret();
  } catch (err) {
    console.error('[auth.middleware] Konfigurasi JWT tidak valid:', err.message);
    return res.status(500).json({ message: 'Konfigurasi autentikasi server belum lengkap' });
  }

  jwt.verify(parts[1], accessSecret, { algorithms: ['HS256'] }, (err, decoded) => {
    if (
      err ||
      !decoded ||
      typeof decoded !== 'object' ||
      decoded.token_type !== 'access' ||
      !Number.isInteger(decoded.id_user) ||
      decoded.id_user <= 0
    ) {
      return res.status(401).json({ message: 'Access token tidak valid atau kedaluwarsa' });
    }

    req.user = decoded;
    return next();
  });
};

const verifyAdmin = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ message: 'Sesi tidak valid, silakan login kembali' });
  }
  if (String(req.user.role || '').trim().toUpperCase() !== 'ADMIN') {
    return res.status(403).json({ message: 'Akses ditolak: hanya untuk Admin' });
  }
  return next();
};

module.exports = { verifyToken, verifyAdmin };