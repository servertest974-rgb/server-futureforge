const crypto = require('crypto');
const AdminUser = require('../models/AdminUser');

const getJwtSecret = () => {
  if (process.env.ADMIN_JWT_SECRET && process.env.ADMIN_JWT_SECRET.trim()) {
    return process.env.ADMIN_JWT_SECRET.trim();
  }
  const seed = process.env.MONGODB_URI || 'future-forge-local-admin-secret';
  return crypto.createHash('sha256').update(`ff-admin-jwt:${seed}`).digest('hex');
};

const toBase64Url = (input) =>
  Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');

const fromBase64Url = (input) => {
  const normalized = String(input).replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  return Buffer.from(normalized + '='.repeat(padLen), 'base64').toString('utf8');
};

/**
 * Hash a plaintext password with a per-user random salt using scrypt.
 */
const hashPassword = (password) => {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${derived}`;
};

/**
 * Verify a plaintext password against a stored salt:hash string.
 */
const verifyPassword = (password, storedHash) => {
  const [salt, originalHex] = String(storedHash || '').split(':');
  if (!salt || !originalHex) return false;
  const candidate = crypto.scryptSync(String(password), salt, 64);
  const original = Buffer.from(originalHex, 'hex');
  if (candidate.length !== original.length) return false;
  return crypto.timingSafeEqual(candidate, original);
};

/**
 * Create a compact HS256 JWT token valid for 7 days by default.
 */
const signToken = (payload, ttlSeconds = 60 * 60 * 24 * 7) => {
  const header = toBase64Url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const now = Math.floor(Date.now() / 1000);
  const body = toBase64Url(
    JSON.stringify({
      ...payload,
      iat: now,
      exp: now + ttlSeconds,
    })
  );
  const signature = crypto
    .createHmac('sha256', getJwtSecret())
    .update(`${header}.${body}`)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
  return `${header}.${body}.${signature}`;
};

/**
 * Verify and decode an HS256 JWT token; returns payload object or null.
 */
const verifyToken = (token) => {
  const parts = String(token || '').split('.');
  if (parts.length !== 3) return null;
  const [header, body, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getJwtSecret())
    .update(`${header}.${body}`)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const payload = JSON.parse(fromBase64Url(body));
    const now = Math.floor(Date.now() / 1000);
    if (!payload.sub || (payload.exp && payload.exp < now)) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
};

/**
 * Express middleware enforcing authenticated active admin access (and optional role check).
 */
const requireAdmin = (allowedRoles = null) => async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) {
      return res.status(401).json({ success: false, message: 'Authentication required.' });
    }

    const decoded = verifyToken(token);
    if (!decoded) {
      return res.status(401).json({ success: false, message: 'Invalid or expired admin session.' });
    }

    const user = await AdminUser.findById(decoded.sub).select('-passwordHash').lean();
    if (!user || user.status !== 'Active') {
      return res.status(401).json({ success: false, message: 'Admin account is inactive or missing.' });
    }

    if (Array.isArray(allowedRoles) && allowedRoles.length > 0 && !allowedRoles.includes(user.role)) {
      return res.status(403).json({ success: false, message: 'Insufficient permissions for this action.' });
    }

    req.admin = user;
    return next();
  } catch (err) {
    return next(err);
  }
};

module.exports = {
  hashPassword,
  verifyPassword,
  signToken,
  verifyToken,
  requireAdmin,
};
