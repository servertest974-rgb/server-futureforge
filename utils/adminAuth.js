const AdminUser = require('../models/AdminUser');
const { hashPassword, verifyPassword, signToken, verifyToken } = require('./cryptoTokens');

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
    if (!decoded || decoded.scope === 'portal') {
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
