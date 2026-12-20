const express = require('express');
const router = express.Router();
const orderController = require('../controllers/order.controller');
const { verifyToken, verifyAdmin } = require('../middlewares/auth.middleware');
const upload = require('../middlewares/upload.middleware');

router.post('/', verifyToken, orderController.createOrder);
router.get('/my', verifyToken, orderController.getMyOrders);
router.get('/', verifyToken, verifyAdmin, orderController.getAllOrders);
router.patch('/:id/status', verifyToken, verifyAdmin, orderController.updateOrderStatus);
router.post(
  '/:id/payment-proof',
  verifyToken,
  upload.single('bukti_bayar'),
  orderController.uploadPaymentProof
);

module.exports = router;