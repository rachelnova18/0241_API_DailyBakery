const reviewService = require('../services/review.service');

const handleControllerError = (res, err, fallbackMessage) => {
  if (err?.code === '23505') {
    return res.status(409).json({
      message: 'Kamu sudah memberikan ulasan untuk produk ini pada pesanan tersebut.',
    });
  }

  const rawStatus = Number.isInteger(err?.status)
    ? err.status
    : Number.isInteger(err?.statusCode)
      ? err.statusCode
      : 500;
  const status = rawStatus >= 400 && rawStatus < 500 ? rawStatus : 500;

  if (status >= 500) {
    console.error(`[review.controller] ${fallbackMessage}:`, err);
    return res.status(500).json({ message: fallbackMessage });
  }

  return res.status(status).json({
    message: err?.message || fallbackMessage,
  });
};

const getAuthenticatedUserId = (req) => req.user?.id_user ?? req.user?.id;

const createReview = async (req, res) => {
  const idUser = getAuthenticatedUserId(req);
  if (!idUser) {
    return res.status(401).json({ message: 'Sesi tidak valid, silakan login kembali.' });
  }
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    return res.status(400).json({ message: 'Data ulasan tidak valid.' });
  }

  try {
    const { id_order, id_product, rating, komentar } = req.body;
    const review = await reviewService.createReview({
      idUser,
      idOrder: id_order,
      idProduct: id_product,
      rating,
      komentar,
    });

    return res.status(201).json({ message: 'Ulasan berhasil dikirim.', data: review });
  } catch (err) {
    return handleControllerError(res, err, 'Gagal mengirim ulasan.');
  }
};

const getReviewsByProduct = async (req, res) => {
  try {
    const data = await reviewService.getReviewsByProduct(req.params.productId, req.query);
    return res.status(200).json({ message: 'Berhasil mengambil ulasan.', data });
  } catch (err) {
    return handleControllerError(res, err, 'Gagal mengambil ulasan.');
  }
};

const updateReview = async (req, res) => {
  const idUser = getAuthenticatedUserId(req);
  if (!idUser) {
    return res.status(401).json({ message: 'Sesi tidak valid, silakan login kembali.' });
  }
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    return res.status(400).json({ message: 'Data pembaruan ulasan tidak valid.' });
  }

  try {
    const payload = {};
    if (req.body.rating !== undefined && req.body.rating !== null) {
      payload.rating = req.body.rating;
    }
    if (req.body.komentar !== undefined) {
      payload.komentar = req.body.komentar;
    }

    const updated = await reviewService.updateReview(req.params.id, idUser, payload);
    return res.status(200).json({ message: 'Ulasan berhasil diperbarui.', data: updated });
  } catch (err) {
    return handleControllerError(res, err, 'Gagal memperbarui ulasan.');
  }
};

const deleteReview = async (req, res) => {
  const idUser = getAuthenticatedUserId(req);
  if (!idUser) {
    return res.status(401).json({ message: 'Sesi tidak valid, silakan login kembali.' });
  }

  try {
    const result = await reviewService.deleteReview(req.params.id, idUser, req.user?.role);
    return res.status(200).json(result);
  } catch (err) {
    return handleControllerError(res, err, 'Gagal menghapus ulasan.');
  }
};

module.exports = {
  createReview,
  getReviewsByProduct,
  updateReview,
  deleteReview,
};