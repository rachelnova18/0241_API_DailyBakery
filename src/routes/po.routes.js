const express = require('express');
const router = express.Router();
const poController = require('../controllers/po.controller');
const { verifyToken, verifyAdmin } = require('../middlewares/auth.middleware');

router.get('/', verifyToken, poController.getPoSchedules);
router.post('/', verifyToken, verifyAdmin, poController.createPoSchedule);
router.put('/:id', verifyToken, verifyAdmin, poController.updatePoSchedule);
router.delete('/:id', verifyToken, verifyAdmin, poController.deletePoSchedule);

module.exports = router;