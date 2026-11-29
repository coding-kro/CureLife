import jwt from 'jsonwebtoken';
import { adminModel } from '../models/admin.model.js';

export const adminAuth = async (req, res, next) => {
  try {
    const token = req.cookies?.adminToken;

    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Admin authentication required. Please login.',
      });
    }

    const secret = process.env.ADMIN_JWT_SECRET;

    if (!secret) {
      console.error('ADMIN_JWT_SECRET is missing.');

      return res.status(500).json({
        success: false,
        message: 'Server authentication configuration error.',
      });
    }

    const decoded = jwt.verify(token, secret);

    if (decoded.role !== 'admin' || !decoded.id) {
      return res.status(403).json({
        success: false,
        message: 'Admin access denied.',
      });
    }

    const admin = await adminModel.findById(decoded.id).select('-password');

    if (!admin || !admin.isActive) {
      return res.status(401).json({
        success: false,
        message: 'Admin account is unavailable.',
      });
    }

    req.admin = admin;

    next();
  } catch (error) {
    console.error('Admin authentication error:', error.message);

    return res.status(401).json({
      success: false,
      message: 'Invalid or expired Admin session. Please login again.',
    });
  }
};
