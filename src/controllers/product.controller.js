const fs = require('fs');
const productService = require('../services/product.service');

const cleanupUploadedFile = (file) => {
  if (!file || !file.path) return;
  fs.unlink(file.path, (err) => {
    if (err && err.code !== 'ENOENT') {
      console.error('[product.controller] Gagal menghapus file sementara:', err.message);
    }
  });
};

const buildProductPayload = (req) => {
  const body =
    req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : null;
  if (!body) return null;

  if (req.file) {
    return {
      ...body,
      foto_url: `/uploads/${req.file.filename}`,
    };
  }
  return body;
};

const handleControllerError = (res, err, fallbackMessage) => {
  const rawStatus = Number.isInteger(err?.status)
    ? err.status
    : Number.isInteger(err?.statusCode)
      ? err.statusCode
      : 500;
  const status = rawStatus >= 400 && rawStatus < 500 ? rawStatus : 500;

  if (status >= 500) {
    console.error(`[product.controller] ${fallbackMessage}:`, err);
    return res.status(500).json({ message: fallbackMessage });
  }

  return res.status(status).json({
    message: err?.message || fallbackMessage,
  });
};

const getProducts = async (req, res) => {
  try {
    const data = await productService.getProducts(req.query);
    return res.status(200).json({ data });
  } catch (err) {
    return handleControllerError(res, err, 'Gagal mengambil data produk');
  }
};

const createProduct = async (req, res) => {
  const payload = buildProductPayload(req);
  if (!payload) {
    cleanupUploadedFile(req.file);
    return res.status(400).json({ message: 'Data produk tidak valid' });
  }

  try {
    const data = await productService.createProduct(payload);
    return res.status(201).json({ message: 'Produk berhasil ditambahkan', data });
  } catch (err) {
    cleanupUploadedFile(req.file);
    return handleControllerError(res, err, 'Gagal menambahkan produk');
  }
};

const updateProduct = async (req, res) => {
  const payload = buildProductPayload(req);
  if (!payload) {
    cleanupUploadedFile(req.file);
    return res.status(400).json({ message: 'Data pembaruan produk tidak valid' });
  }

  try {
    const data = await productService.updateProduct(req.params.id, payload);
    if (!data) {
      cleanupUploadedFile(req.file);
      return res.status(404).json({ message: 'Produk tidak ditemukan' });
    }
    return res.status(200).json({ message: 'Produk berhasil diperbarui', data });
  } catch (err) {
    cleanupUploadedFile(req.file);
    return handleControllerError(res, err, 'Gagal memperbarui produk');
  }
};

const deleteProduct = async (req, res) => {
  try {
    const deleted = await productService.deleteProduct(req.params.id);
    if (!deleted) {
      return res.status(404).json({ message: 'Produk tidak ditemukan' });
    }
    return res.status(200).json({ message: 'Produk berhasil dihapus' });
  } catch (err) {
    return handleControllerError(res, err, 'Gagal menghapus produk');
  }
};

module.exports = { getProducts, createProduct, updateProduct, deleteProduct };