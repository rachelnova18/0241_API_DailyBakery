const jwt = require('jsonwebtoken');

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

const verifyAdmin = (req, res, next) => {
    if (req.user.role !== 'ADMIN') {
        return res.status(403).json({ message: 'Akses ditolak: hanya untuk Admin' });
    }
    next();
};

module.exports = { verifyToken, verifyAdmin };