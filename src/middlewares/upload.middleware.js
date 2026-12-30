const crypto = require('crypto');
const fs = require('fs');
const multer = require('multer');
const path = require('path');

const MAX_FILE_SIZE_BYTES = 2 * 1024 * 1024; // Maksimal 2 MB (SRS Bab 5.1)
const ALLOWED_MIME_TO_EXT = new Map([
  ['image/jpeg', '.jpg'],
  ['image/jpg', '.jpg'],
  ['image/png', '.png'],
  ['image/webp', '.webp'],
]);
const ALLOWED_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp']);

const uploadDir = path.join(__dirname, '../../uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const mime = String(file.mimetype || '').trim().toLowerCase();
    const extFromMime = ALLOWED_MIME_TO_EXT.get(mime);
    const extFromName = path.extname(String(file.originalname || '')).toLowerCase();
    const safeExt = extFromMime || (ALLOWED_EXTENSIONS.has(extFromName) ? extFromName : '.jpg');
    const prefix = file.fieldname === 'foto' ? 'produk' : 'bukti';
    const uniqueSuffix = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}`;
    cb(null, `${prefix}-${uniqueSuffix}${safeExt}`);
  },
});

const fileFilter = (req, file, cb) => {
  const ext = path.extname(String(file.originalname || '')).toLowerCase();
  const mime = String(file.mimetype || '').trim().toLowerCase();

  if (ALLOWED_EXTENSIONS.has(ext) && ALLOWED_MIME_TO_EXT.has(mime)) {
    return cb(null, true);
  }

  const err = new Error('Hanya file gambar (JPG, PNG, WEBP) yang diperbolehkan');
  err.status = 400;
  err.statusCode = 400;
  return cb(err, false);
};

const upload = multer({
  storage,
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: 1,
  },
  fileFilter,
});

module.exports = upload;