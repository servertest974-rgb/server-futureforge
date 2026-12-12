const express = require('express');
const mongoose = require('mongoose');
const UploadedFile = require('../models/UploadedFile');

const router = express.Router();

const MAX_UPLOAD_BYTES = 2 * 1024 * 1024; // 2 MB keeps JSON base64 payloads well below Vercel's 4.5 MB limit
const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'image/jpeg',
  'image/png',
  'image/webp',
]);

// Upload a file (resume, photo, talent work sample, inquiry attachment, blog media)
router.post('/', async (req, res, next) => {
  try {
    const fileName = String(req.body.fileName || '').trim().slice(0, 180);
    const mimeType = String(req.body.mimeType || '').trim().toLowerCase();
    const category = String(req.body.category || 'general').trim().slice(0, 60);
    const visibility = req.body.visibility === 'public' ? 'public' : 'private';
    const rawBase64 = String(req.body.dataBase64 || '');

    if (!fileName || !mimeType || !rawBase64) {
      return res.status(400).json({
        success: false,
        message: 'File name, type, and file contents are required.',
      });
    }
    if (!ALLOWED_MIME_TYPES.has(mimeType)) {
      return res.status(400).json({
        success: false,
        message: 'Unsupported file format. Allowed: PDF, DOC, DOCX, JPG, PNG, WEBP.',
      });
    }

    const stripped = rawBase64.includes(';base64,') ? rawBase64.split(';base64,')[1] : rawBase64;
    const buffer = Buffer.from(stripped, 'base64');

    if (!buffer.length || buffer.length > MAX_UPLOAD_BYTES) {
      return res.status(400).json({
        success: false,
        message: 'Uploaded file must be between 1 byte and 2 MB.',
      });
    }

    const doc = await UploadedFile.create({
      originalName: fileName.replace(/[^\w.\-() ]+/g, '_'),
      mimeType,
      size: buffer.length,
      category,
      visibility,
      data: buffer,
    });

    res.status(201).json({
      success: true,
      file: {
        fileId: String(doc._id),
        fileName: doc.originalName,
        mimeType: doc.mimeType,
        size: doc.size,
        url: `/api/uploads/${doc._id}`,
      },
    });
  } catch (err) {
    next(err);
  }
});

// Serve public files (e.g., approved public blog photos). Private attachments are only downloadable via /api/admin/uploads/:id.
router.get('/:id', async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid file ID.' });
    }
    const file = await UploadedFile.findById(req.params.id).lean();
    if (!file) {
      return res.status(404).json({ success: false, message: 'File not found.' });
    }
    if (file.visibility !== 'public') {
      return res.status(403).json({
        success: false,
        message: 'Private applicant attachments require Admin authentication.',
      });
    }

    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', 'sandbox');
    res.setHeader('Content-Disposition', `inline; filename="${file.originalName}"`);
    return res.send(Buffer.from(file.data.buffer || file.data));
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
