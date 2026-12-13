const pool = require('../config/database');

const getPoSchedules = async ({ status }) => {
    let query = 'SELECT * FROM po_schedules';
    const params = [];

    if (status && status !== 'ALL') {
        params.push(status);
        query += ' WHERE status_po = $1';
    }

    query += ' ORDER BY tanggal_pengambilan ASC';
    const result = await pool.query(query, params);
    return result.rows;
};

const createPoSchedule = async ({ nama_batch, batas_pemesanan, tanggal_pengambilan, kuota_maksimal }) => {
    const result = await pool.query(
        `INSERT INTO po_schedules (nama_batch, batas_pemesanan, tanggal_pengambilan, kuota_maksimal)
         VALUES ($1, $2, $3, $4)
         RETURNING *`,
        [nama_batch, batas_pemesanan, tanggal_pengambilan, kuota_maksimal]
    );
    return result.rows[0];
};

const updatePoSchedule = async (id, { nama_batch, batas_pemesanan, tanggal_pengambilan, kuota_maksimal, status_po }) => {
    const result = await pool.query(
        `UPDATE po_schedules
         SET nama_batch = $1, batas_pemesanan = $2, tanggal_pengambilan = $3, kuota_maksimal = $4, status_po = $5
         WHERE id_schedule = $6
         RETURNING *`,
        [nama_batch, batas_pemesanan, tanggal_pengambilan, kuota_maksimal, status_po || 'OPEN', id]
    );
    return result.rows[0] || null;
};

const deletePoSchedule = async (id) => {
    const result = await pool.query('DELETE FROM po_schedules WHERE id_schedule = $1 RETURNING id_schedule', [id]);
    return result.rows[0] || null;
};

module.exports = { getPoSchedules, createPoSchedule, updatePoSchedule, deletePoSchedule };