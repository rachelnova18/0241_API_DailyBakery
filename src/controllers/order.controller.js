const fs = require('fs');
const orderService = require('../services/order.service');

const cleanupUploadedFile = async (file) => {
  if (file?.path) {
    try {
      await fs.promises.unlink(file.path);
    } catch (_) {
      // abaikan jika file sudah tidak ada
    }
  }
};

const handleControllerError = (res, err, fallbackMessage) => {
  const rawStatus = Number.isInteger(err?.status)
    ? err.status
    : Number.isInteger(err?.statusCode)
      ? err.statusCode
      : 500;
  const status = rawStatus >= 400 && rawStatus < 500 ? rawStatus : 500;

  if (status >= 500) {
    console.error(`[order.controller] ${fallbackMessage}:`, err);
    return res.status(500).json({ message: fallbackMessage });
  }

  return res.status(status).json({
    message: err?.message || fallbackMessage,
  });
};

const getAuthenticatedUserId = (req) => req.user?.id_user;

const createOrder = async (req, res) => {
  const userId = getAuthenticatedUserId(req);
  if (!userId) {
    return res.status(401).json({ message: 'Sesi tidak valid, silakan login kembali' });
  }
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    return res.status(400).json({ message: 'Data pesanan tidak valid' });
  }

  try {
    const data = await orderService.createOrder(userId, req.body);
    return res.status(201).json({ message: 'Pesanan berhasil dibuat', data });
  } catch (err) {
    return handleControllerError(res, err, 'Gagal membuat pesanan');
  }
};

const getMyOrders = async (req, res) => {
  const userId = getAuthenticatedUserId(req);
  if (!userId) {
    return res.status(401).json({ message: 'Sesi tidak valid, silakan login kembali' });
  }

  try {
    const data = await orderService.getMyOrders(userId, req.query);
    return res.status(200).json({ data });
  } catch (err) {
    return handleControllerError(res, err, 'Gagal mengambil riwayat pesanan');
  }
};

const getAllOrders = async (req, res) => {
  try {
    const data = await orderService.getAllOrders(req.query);
    return res.status(200).json({ data });
  } catch (err) {
    return handleControllerError(res, err, 'Gagal mengambil daftar pesanan');
  }
};

const getOrderById = async (req, res) => {
  const userId = getAuthenticatedUserId(req);
  if (!userId) {
    return res.status(401).json({ message: 'Sesi tidak valid, silakan login kembali' });
  }

  try {
    const data = await orderService.getOrderById(req.params.id, userId, req.user?.role);
    return res.status(200).json({ data });
  } catch (err) {
    return handleControllerError(res, err, 'Gagal mengambil detail pesanan');
  }
};

const updateOrder = async (req, res) => {
  const userId = getAuthenticatedUserId(req);
  if (!userId) {
    return res.status(401).json({ message: 'Sesi tidak valid, silakan login kembali' });
  }
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    return res.status(400).json({ message: 'Data pembaruan pesanan tidak valid' });
  }

  try {
    const data = await orderService.updateOrder(
      req.params.id,
      userId,
      req.user?.role,
      req.body
    );
    return res.status(200).json({ message: 'Pesanan berhasil diperbarui', data });
  } catch (err) {
    return handleControllerError(res, err, 'Gagal memperbarui pesanan');
  }
};

const updateOrderStatus = async (req, res) => {
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    return res.status(400).json({ message: 'Data pembaruan status tidak valid' });
  }

  try {
    const data = await orderService.updateOrderStatus(req.params.id, req.body);
    if (!data) {
      return res.status(404).json({ message: 'Pesanan tidak ditemukan' });
    }
    return res.status(200).json({ message: 'Status pesanan berhasil diperbarui', data });
  } catch (err) {
    return handleControllerError(res, err, 'Gagal memperbarui status pesanan');
  }
};

const cancelOrder = async (req, res) => {
  const userId = getAuthenticatedUserId(req);
  if (!userId) {
    return res.status(401).json({ message: 'Sesi tidak valid, silakan login kembali' });
  }

  try {
    const data = await orderService.cancelOrder(req.params.id, userId, req.user?.role);
    return res.status(200).json({ message: 'Pesanan berhasil dibatalkan', data });
  } catch (err) {
    return handleControllerError(res, err, 'Gagal membatalkan pesanan');
  }
};

const uploadPaymentProof = async (req, res) => {
  const userId = getAuthenticatedUserId(req);
  if (!userId) {
    await cleanupUploadedFile(req.file);
    return res.status(401).json({ message: 'Sesi tidak valid, silakan login kembali' });
  }

  if (!req.file) {
    return res.status(400).json({ message: 'File bukti bayar wajib diunggah' });
  }

  try {
    const fileUrl = `/uploads/${req.file.filename}`;
    const updatedOrder = await orderService.uploadPaymentProof(req.params.id, userId, fileUrl);

    return res.status(200).json({
      message: 'Bukti bayar berhasil diunggah',
      data: updatedOrder,
    });
  } catch (err) {
    await cleanupUploadedFile(req.file);
    return handleControllerError(res, err, 'Gagal mengunggah bukti bayar');
  }
};

module.exports = {
  createOrder,
  getMyOrders,
  getAllOrders,
  getOrderById,
  updateOrder,
  updateOrderStatus,
  cancelOrder,
  uploadPaymentProof,
};