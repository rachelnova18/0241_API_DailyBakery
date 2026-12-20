const orderService = require('../services/order.service');

const VALID_STATUS_PESANAN = ['MENUNGGU_BAYAR', 'DIPROSES', 'SIAP_DIAMBIL', 'SELESAI', 'DIBATALKAN'];
const VALID_STATUS_PEMBAYARAN = ['BELUM_BAYAR', 'MENUNGGU_VERIFIKASI', 'TERVERIFIKASI', 'DITOLAK'];

const createOrder = async (req, res) => {
    const { id_schedule, items } = req.body;
    if (!id_schedule || !Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ message: 'id_schedule dan minimal 1 item produk wajib diisi' });
    }
    for (const item of items) {
        if (!item.id_product || !item.jumlah || Number(item.jumlah) <= 0) {
            return res.status(400).json({ message: 'Setiap item wajib memiliki id_product dan jumlah (> 0)' });
        }
    }

    try {
        const data = await orderService.createOrder(req.user.id_user, req.body);
        res.status(201).json({ message: 'Pesanan berhasil dibuat', data });
    } catch (err) {
        res.status(err.statusCode || 500).json({
            message: err.statusCode ? err.message : 'Gagal membuat pesanan',
            error: err.message,
        });
    }
};

const getMyOrders = async (req, res) => {
    try {
        const data = await orderService.getMyOrders(req.user.id_user);
        res.status(200).json({ data });
    } catch (err) {
        res.status(500).json({ message: 'Gagal mengambil riwayat pesanan', error: err.message });
    }
};

const getAllOrders = async (req, res) => {
    try {
        const data = await orderService.getAllOrders(req.query);
        res.status(200).json({ data });
    } catch (err) {
        res.status(500).json({ message: 'Gagal mengambil daftar pesanan', error: err.message });
    }
};

const updateOrderStatus = async (req, res) => {
    const { status_pesanan, status_pembayaran } = req.body;
    if (!status_pesanan && !status_pembayaran) {
        return res.status(400).json({ message: 'Isi minimal status_pesanan atau status_pembayaran' });
    }
    if (status_pesanan && !VALID_STATUS_PESANAN.includes(status_pesanan)) {
        return res.status(400).json({ message: 'status_pesanan tidak valid' });
    }
    if (status_pembayaran && !VALID_STATUS_PEMBAYARAN.includes(status_pembayaran)) {
        return res.status(400).json({ message: 'status_pembayaran tidak valid' });
    }

    try {
        const data = await orderService.updateOrderStatus(req.params.id, req.body);
        if (!data) return res.status(404).json({ message: 'Pesanan tidak ditemukan' });
        res.status(200).json({ message: 'Status pesanan berhasil diperbarui', data });
    } catch (err) {
        res.status(500).json({ message: 'Gagal memperbarui status pesanan', error: err.message });
    }
};

const uploadPaymentProof = async (req, res) => {
  try {
    const orderId = req.params.id;
    const userId = req.user.id_user; // Sesuaikan jika payload JWT kamu pakai req.user.id

    if (!req.file) {
      return res.status(400).json({ message: 'File bukti bayar wajib diunggah' });
    }

    const fileUrl = `/uploads/${req.file.filename}`;
    const updatedOrder = await orderService.uploadPaymentProof(orderId, userId, fileUrl);

    res.status(200).json({
      message: 'Bukti bayar berhasil diunggah',
      data: updatedOrder
    });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

module.exports = { createOrder, getMyOrders, getAllOrders, updateOrderStatus, uploadPaymentProof };