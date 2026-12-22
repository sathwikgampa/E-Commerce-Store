const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

// Ensure local upload directory exists for development / local-disk fallback
const uploadDir = path.join(__dirname, '../uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

function checkFileType(file, cb) {
  const filetypes = /jpg|jpeg|png|webp/;
  const extname = filetypes.test(path.extname(file.originalname).toLowerCase());
  const mimetype = filetypes.test(file.mimetype);

  if (extname && mimetype) {
    return cb(null, true);
  }
  return cb(new Error('Images only! Allowed formats: JPG, JPEG, PNG, WEBP'));
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 }, // 15 MB max raw photo upload
  fileFilter(req, file, cb) {
    checkFileType(file, cb);
  }
});

const isCloudinaryConfigured = () =>
  Boolean(
    process.env.CLOUDINARY_CLOUD_NAME &&
      process.env.CLOUDINARY_API_KEY &&
      process.env.CLOUDINARY_API_SECRET
  );

const hasValidImageMagicBytes = (buf) => {
  if (!Buffer.isBuffer(buf) || buf.length < 12) return false;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return true;
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return true;
  // WEBP: RIFF....WEBP
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return true;
  return false;
};

/**
 * Persist an uploaded Multer memory file to Cloudinary when configured,
 * falling back cleanly to local disk uploads/ in development.
 */
const persistProductImage = async (file) => {
  if (!file || !file.buffer) {
    throw new Error('No file buffer available');
  }
  if (!hasValidImageMagicBytes(file.buffer)) {
    throw new Error('Invalid image binary content. Allowed formats: JPG, PNG, WEBP');
  }

  if (isCloudinaryConfigured()) {
    const cloudName = process.env.CLOUDINARY_CLOUD_NAME.trim();
    const apiKey = process.env.CLOUDINARY_API_KEY.trim();
    const apiSecret = process.env.CLOUDINARY_API_SECRET.trim();
    const timestamp = Math.floor(Date.now() / 1000);
    const folder = 'srithirumala/products';
    const transformation = 'c_limit,w_1200,h_1200,q_auto:good,f_auto';
    const signaturePayload = `folder=${folder}&timestamp=${timestamp}&transformation=${transformation}${apiSecret}`;
    const signature = crypto.createHash('sha1').update(signaturePayload).digest('hex');

    const formData = new FormData();
    formData.append('file', new Blob([file.buffer], { type: file.mimetype }), file.originalname);
    formData.append('api_key', apiKey);
    formData.append('timestamp', String(timestamp));
    formData.append('folder', folder);
    formData.append('transformation', transformation);
    formData.append('signature', signature);

    const response = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, {
      method: 'POST',
      body: formData
    });

    const data = await response.json();
    if (!response.ok || !data?.secure_url) {
      throw new Error(data?.error?.message || 'Cloudinary upload failed');
    }

    return { imageUrl: data.secure_url, storage: 'cloudinary' };
  }

  const ext = path.extname(file.originalname || '').toLowerCase() || '.jpg';
  const filename = `${file.fieldname || 'image'}-${Date.now()}${ext}`;
  const targetPath = path.join(uploadDir, filename);
  await fs.promises.writeFile(targetPath, file.buffer);
  return { imageUrl: `/uploads/${filename}`, storage: 'local' };
};

module.exports = upload;
module.exports.persistProductImage = persistProductImage;
module.exports.isCloudinaryConfigured = isCloudinaryConfigured;
