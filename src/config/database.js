const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
    user: process.env.DB_USER,
    host: process.env.DB_HOST,
    database: process.env.DB_NAME,
    password: process.env.DB_PASSWORD,
    port: process.env.DB_PORT,
});

pool.connect((err, client, release) => {
    if (err) {
        console.error('Gagal terhubung ke PostgreSQL:', err.message);
    } else {
        console.log('Berhasil terhubung ke PostgreSQL (dailybakery_db)');
        release();
    }
});

module.exports = pool;