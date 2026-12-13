const poService = require('../services/po.service');

const getPoSchedules = async (req, res) => {
    try {
        const data = await poService.getPoSchedules(req.query);
        res.status(200).json({ data });
    } catch (err) {
        res.status(500).json({ message: 'Gagal mengambil jadwal PO', error: err.message });
    }
};

const createPoSchedule = async (req, res) => {
    const { nama_batch, batas_pemesanan, tanggal_pengambilan, kuota_maksimal } = req.body;
    if (!nama_batch || !batas_pemesanan || !tanggal_pengambilan || !kuota_maksimal || Number(kuota_maksimal) <= 0) {
        return res.status(400).json({ message: 'Semua field jadwal PO wajib diisi dengan benar' });
    }
    try {
        const data = await poService.createPoSchedule(req.body);
        res.status(201).json({ message: 'Jadwal PO berhasil dibuat', data });
    } catch (err) {
        res.status(500).json({ message: 'Gagal membuat jadwal PO', error: err.message });
    }
};

const updatePoSchedule = async (req, res) => {
    try {
        const data = await poService.updatePoSchedule(req.params.id, req.body);
        if (!data) return res.status(404).json({ message: 'Jadwal PO tidak ditemukan' });
        res.status(200).json({ message: 'Jadwal PO berhasil diperbarui', data });
    } catch (err) {
        res.status(500).json({ message: 'Gagal memperbarui jadwal PO', error: err.message });
    }
};

const deletePoSchedule = async (req, res) => {
    try {
        const deleted = await poService.deletePoSchedule(req.params.id);
        if (!deleted) return res.status(404).json({ message: 'Jadwal PO tidak ditemukan' });
        res.status(200).json({ message: 'Jadwal PO berhasil dihapus' });
    } catch (err) {
        res.status(500).json({ message: 'Gagal menghapus jadwal PO', error: err.message });
    }
};

module.exports = { getPoSchedules, createPoSchedule, updatePoSchedule, deletePoSchedule };