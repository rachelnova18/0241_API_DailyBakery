const productService = require('../services/product.service');

const getProducts = async (req, res) => {
    try {
        const data = await productService.getProducts(req.query);
        res.status(200).json({ data });
    } catch (err) {
        res.status(500).json({ message: 'Gagal mengambil data produk', error: err.message });
    }
};

const createProduct = async (req, res) => {
    const { nama_produk, kategori, harga } = req.body;
    if (!nama_produk || !kategori || !harga || Number(harga) <= 0) {
        return res.status(400).json({ message: 'Nama produk, kategori, dan harga (> 0) wajib diisi' });
    }
    try {
        const data = await productService.createProduct(req.body);
        res.status(201).json({ message: 'Produk berhasil ditambahkan', data });
    } catch (err) {
        res.status(500).json({ message: 'Gagal menambahkan produk', error: err.message });
    }
};

const updateProduct = async (req, res) => {
    try {
        const data = await productService.updateProduct(req.params.id, req.body);
        if (!data) return res.status(404).json({ message: 'Produk tidak ditemukan' });
        res.status(200).json({ message: 'Produk berhasil diperbarui', data });
    } catch (err) {
        res.status(500).json({ message: 'Gagal memperbarui produk', error: err.message });
    }
};

const deleteProduct = async (req, res) => {
    try {
        const deleted = await productService.deleteProduct(req.params.id);
        if (!deleted) return res.status(404).json({ message: 'Produk tidak ditemukan' });
        res.status(200).json({ message: 'Produk berhasil dihapus' });
    } catch (err) {
        res.status(500).json({ message: 'Gagal menghapus produk (mungkin sudah dipakai di pesanan)', error: err.message });
    }
};

module.exports = { getProducts, createProduct, updateProduct, deleteProduct };