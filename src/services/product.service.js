const pool = require('../config/database');

const getProducts = async ({ search, kategori }) => {
    let query = 'SELECT * FROM products WHERE 1=1';
    const params = [];

    if (search) {
        params.push(`%${search}%`);
        query += ` AND (nama_produk ILIKE $${params.length} OR deskripsi ILIKE $${params.length})`;
    }
    if (kategori && kategori !== 'ALL') {
        params.push(kategori);
        query += ` AND kategori = $${params.length}`;
    }

    query += ' ORDER BY created_at DESC';
    const result = await pool.query(query, params);
    return result.rows;
};

const createProduct = async ({ nama_produk, kategori, deskripsi, harga, foto_url, is_available }) => {
    const result = await pool.query(
        `INSERT INTO products (nama_produk, kategori, deskripsi, harga, foto_url, is_available)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING *`,
        [nama_produk, kategori, deskripsi || null, harga, foto_url || null, is_available ?? true]
    );
    return result.rows[0];
};

const updateProduct = async (id, { nama_produk, kategori, deskripsi, harga, foto_url, is_available }) => {
    const result = await pool.query(
        `UPDATE products
         SET nama_produk = $1, kategori = $2, deskripsi = $3, harga = $4, foto_url = $5, is_available = $6
         WHERE id_product = $7
         RETURNING *`,
        [nama_produk, kategori, deskripsi || null, harga, foto_url || null, is_available ?? true, id]
    );
    return result.rows[0] || null;
};

const deleteProduct = async (id) => {
    const result = await pool.query('DELETE FROM products WHERE id_product = $1 RETURNING id_product', [id]);
    return result.rows[0] || null;
};

module.exports = { getProducts, createProduct, updateProduct, deleteProduct };