const express = require('express');
const router = express.Router();
const orderController = require('../controllers/order.controller');
const { verifyToken, verifyAdmin } = require('../middlewares/auth.middleware');
const upload = require('../middlewares/upload.middleware');

const handleUploadBuktiBayar = (req, res, next) => {
  upload.single('bukti_bayar')(req, res, (err) => {
    if (!err) {
      return next();
    }
    if (err.name === 'MulterError') {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(413).json({ message: 'Ukuran file bukti bayar maksimal 2 MB' });
      }
      if (err.code === 'LIMIT_UNEXPECTED_FILE') {
        return res.status(400).json({ message: 'Nama field file harus bukti_bayar' });
      }
      return res.status(400).json({ message: 'Gagal memproses file bukti bayar' });
    }
    const status =
      Number.isInteger(err.status) && err.status >= 400 && err.status < 500
        ? err.status
        : 400;
    return res.status(status).json({
      message: err.message || 'Format file bukti bayar tidak valid',
    });
  });
};

router.post('/', verifyToken, orderController.createOrder);
// Rute /my harus di atas /:id agar tidak tertangkap sebagai parameter ID
router.get('/my', verifyToken, orderController.getMyOrders);
router.get('/', verifyToken, verifyAdmin, orderController.getAllOrders);
router.get('/:id', verifyToken, orderController.getOrderById);
router.put('/:id', verifyToken, orderController.updateOrder);
router.delete('/:id', verifyToken, orderController.cancelOrder);
router.patch('/:id/status', verifyToken, verifyAdmin, orderController.updateOrderStatus);
router.post(
  '/:id/payment-proof',
  verifyToken,
  handleUploadBuktiBayar,
  orderController.uploadPaymentProof
);

module.exports = router;