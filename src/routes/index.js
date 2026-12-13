const express = require('express');
const router = express.Router();

router.use('/auth', require('./auth.routes'));
router.use('/products', require('./product.routes'));
router.use('/po-schedules', require('./po.routes'));
router.use('/orders', require('./order.routes'));

module.exports = router;