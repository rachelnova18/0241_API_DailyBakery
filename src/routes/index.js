const express = require('express');
const router = express.Router();

const authRoutes = require('./auth.routes');
const productRoutes = require('./product.routes');
const poRoutes = require('./po.routes');
const orderRoutes = require('./order.routes');
const reviewRoutes = require('./review.routes'); // <-- tambahkan ini

router.use('/auth', authRoutes);
router.use('/products', productRoutes);
router.use('/po-schedules', poRoutes);
router.use('/orders', orderRoutes);
router.use('/reviews', reviewRoutes); // <-- tambahkan ini

module.exports = router;