const express = require('express');
const multer = require('multer');
const router = express.Router();
const productController = require('../controllers/product.controller');
const { verifyToken, verifyAdmin } = require('../middlewares/auth.middleware');
const upload = require('../middlewares/upload.middleware');

// Jalankan Multer hanya untuk multipart/form-data agar request JSON lama tetap berjalan normal
const handleProductPhotoUpload = (req, res, next) => {
  if (!req.is('multipart/form-data')) {
    return next();
  }

  upload.single('foto')(req, res, (err) => {
    if (!err) {
      return next();
    }

    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ message: 'Ukuran foto produk maksimal 2 MB' });
      }
      if (err.code === 'LIMIT_UNEXPECTED_FILE') {
        return res.status(400).json({
          message: "Gunakan field 'foto' untuk mengunggah 1 gambar produk",
        });
      }
      if (err.code === 'LIMIT_FILE_COUNT') {
        return res.status(400).json({ message: 'Maksimal 1 foto produk per permintaan' });
      }
      return res.status(400).json({ message: 'Gagal memproses unggahan foto produk' });
    }

    const rawStatus = Number.isInteger(err?.status)
      ? err.status
      : Number.isInteger(err?.statusCode)
        ? err.statusCode
        : 400;
    const status = rawStatus >= 400 && rawStatus < 500 ? rawStatus : 500;

    if (status >= 500) {
      console.error('[product.routes] Gagal mengunggah foto produk:', err);
      return res.status(500).json({ message: 'Gagal mengunggah foto produk' });
    }

    return res.status(status).json({
      message: err?.message || 'File foto produk tidak valid',
    });
  });
};

router.get('/', verifyToken, productController.getProducts);
router.post('/', verifyToken, verifyAdmin, handleProductPhotoUpload, productController.createProduct);
router.put('/:id', verifyToken, verifyAdmin, handleProductPhotoUpload, productController.updateProduct);
router.delete('/:id', verifyToken, verifyAdmin, productController.deleteProduct);

module.exports = router;