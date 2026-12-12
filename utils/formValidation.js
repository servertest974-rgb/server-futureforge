const mongoose = require('mongoose');
const UploadedFile = require('../models/UploadedFile');
const { normalizeMobileNumber } = require('./volunteerValidation');

const ALLOWED_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Sanitize optional free-form details object for registration category fields.
 */
const sanitizeDetails = (raw = {}) => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out = {};
  const entries = Object.entries(raw).slice(0, 45);

  for (const [rawKey, rawVal] of entries) {
    const key = String(rawKey || '').trim().replace(/^\$+|\./g, '_').slice(0, 60);
    if (!key) continue;

    if (typeof rawVal === 'boolean' || typeof rawVal === 'number') {
      out[key] = rawVal;
    } else if (Array.isArray(rawVal)) {
      out[key] = rawVal.slice(0, 20).map((item) => String(item ?? '').trim().slice(0, 120)).filter(Boolean);
    } else if (rawVal !== undefined && rawVal !== null) {
      const strVal = String(rawVal).trim().slice(0, 1500);
      if (strVal !== '') out[key] = strVal;
    }
  }
  return out;
};

/**
 * Verify and sanitize one UploadedFile reference so spoofed IDs cannot be saved.
 */
const verifyAttachmentRef = async (ref, defaultLabel = 'Attachment') => {
  if (!ref || !ref.fileId || !mongoose.Types.ObjectId.isValid(ref.fileId)) {
    return null;
  }
  const stored = await UploadedFile.findById(ref.fileId).select('originalName mimeType size').lean();
  if (!stored) return null;

  return {
    label: String(ref.label || defaultLabel).trim().slice(0, 80),
    fileId: stored._id,
    fileName: stored.originalName,
    mimeType: stored.mimeType,
    size: stored.size,
  };
};

/**
 * Verify and sanitize an array of UploadedFile references (max 5).
 */
const verifyAttachmentList = async (list = []) => {
  if (!Array.isArray(list) || list.length === 0) return [];
  const verified = [];
  for (const item of list.slice(0, 5)) {
    const clean = await verifyAttachmentRef(item, item?.label || 'Document');
    if (clean) verified.push(clean);
  }
  return verified;
};

/**
 * Safely parse numeric age between 1 and 120 when supplied.
 */
const parseOptionalAge = (val) => {
  if (val === undefined || val === null || String(val).trim() === '') return null;
  const num = Number(val);
  if (!Number.isFinite(num) || num < 1 || num > 120) return Number.NaN;
  return Math.trunc(num);
};

module.exports = {
  ALLOWED_EMAIL_RE,
  normalizeMobileNumber,
  sanitizeDetails,
  verifyAttachmentRef,
  verifyAttachmentList,
  parseOptionalAge,
};
