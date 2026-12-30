const poService = require('../services/po.service');

const handleControllerError = (res, err, fallbackMessage) => {
  const status =
    Number.isInteger(err?.status) && err.status >= 400 && err.status < 500
      ? err.status
      : 500;

  if (status >= 500) {
    console.error(`[po.controller] ${fallbackMessage}:`, err);
    return res.status(500).json({ message: fallbackMessage });
  }

  return res.status(status).json({
    message: err?.message || fallbackMessage,
  });
};

const getPoSchedules = async (req, res) => {
  try {
    const data = await poService.getPoSchedules(req.query);
    return res.status(200).json({ data });
  } catch (err) {
    return handleControllerError(res, err, 'Gagal mengambil jadwal PO');
  }
};

const createPoSchedule = async (req, res) => {
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    return res.status(400).json({ message: 'Data jadwal PO tidak valid' });
  }

  try {
    const data = await poService.createPoSchedule(req.body);
    return res.status(201).json({ message: 'Jadwal PO berhasil dibuat', data });
  } catch (err) {
    return handleControllerError(res, err, 'Gagal membuat jadwal PO');
  }
};

const updatePoSchedule = async (req, res) => {
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    return res.status(400).json({ message: 'Data pembaruan jadwal PO tidak valid' });
  }

  try {
    const data = await poService.updatePoSchedule(req.params.id, req.body);
    if (!data) {
      return res.status(404).json({ message: 'Jadwal PO tidak ditemukan' });
    }
    return res.status(200).json({ message: 'Jadwal PO berhasil diperbarui', data });
  } catch (err) {
    return handleControllerError(res, err, 'Gagal memperbarui jadwal PO');
  }
};

const deletePoSchedule = async (req, res) => {
  try {
    const deleted = await poService.deletePoSchedule(req.params.id);
    if (!deleted) {
      return res.status(404).json({ message: 'Jadwal PO tidak ditemukan' });
    }
    return res.status(200).json({ message: 'Jadwal PO berhasil dihapus' });
  } catch (err) {
    return handleControllerError(res, err, 'Gagal menghapus jadwal PO');
  }
};

module.exports = { getPoSchedules, createPoSchedule, updatePoSchedule, deletePoSchedule };