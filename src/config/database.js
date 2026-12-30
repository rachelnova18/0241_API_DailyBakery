const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../../.env') });

const { Pool } = require('pg');

const parsedPort = Number(process.env.DB_PORT);

const pool = new Pool({
  user: process.env.DB_USER,
  host: process.env.DB_HOST,
  database: process.env.DB_NAME,
  password: process.env.DB_PASSWORD,
  port: Number.isInteger(parsedPort) && parsedPort > 0 ? parsedPort : 5432,
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
});

pool.on('error', (err) => {
  console.error('Terjadi error tak terduga pada koneksi idle PostgreSQL:', err.message);
});

pool.connect((err, client, release) => {
  if (err) {
    console.error('Gagal terhubung ke PostgreSQL:', err.message);
    return;
  }
  console.log(`Berhasil terhubung ke PostgreSQL (${process.env.DB_NAME || 'database'})`);
  release();
});

module.exports = pool;