require('dotenv').config();

const fs = require('fs');
const path = require('path');
const express = require('express');
const cors = require('cors');

const routes = require('./routes');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const uploadDir = path.join(__dirname, '../uploads');

if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

app.disable('x-powered-by');
app.use(cors());
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

app.use(
  '/uploads',
  express.static(uploadDir, {
    dotfiles: 'ignore',
    index: false,
    setHeaders: (res) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
    },
  })
);

app.get('/', (req, res) => {
  return res.status(200).json({ message: 'DailyBakery API is running!' });
});

app.use('/api', routes);

// Handler 404 untuk endpoint atau file upload yang tidak ditemukan
app.use((req, res) => {
  return res.status(404).json({ message: 'Endpoint atau resource tidak ditemukan' });
});

// Global error handler agar JSON rusak atau error tak tertangani tetap mengembalikan JSON aman
app.use((err, req, res, next) => {
  if (res.headersSent) {
    return next(err);
  }

  if (err?.type === 'entity.parse.failed' || (err instanceof SyntaxError && err.status === 400)) {
    return res.status(400).json({ message: 'Format JSON pada request tidak valid' });
  }

  if (err?.type === 'entity.too.large') {
    return res.status(413).json({ message: 'Ukuran payload request terlalu besar' });
  }

  console.error('[server] Unhandled error:', err);
  return res.status(500).json({ message: 'Terjadi kesalahan pada server' });
});

app.listen(PORT, '0.0.0.0', (err) => {
  if (err) {
    process.exitCode = 1;
    console.error('[server] Gagal menjalankan server:', err.code || err.message);
    return;
  }
  console.log(`DailyBakery API running on http://localhost:${PORT}`);
});