import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';

import { adminModel } from '../models/admin.model.js';

export const adminAuth = async (req, res, next) => {
  try {
    // 1. Read admin token from HTTP-only cookie
    const token = req.cookies?.adminToken;

    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Admin authentication required. Please login.',
      });
    }

    // 2. Check JWT secret
    const secret = process.env.ADMIN_JWT_SECRET;

    if (!secret) {
      console.error('ADMIN_JWT_SECRET is missing.');

      return res.status(500).json({
        success: false,
        message: 'Server authentication configuration error.',
      });
    }

    // 3. Verify JWT
    const decoded = jwt.verify(token, secret);

    if (
      decoded.role !== 'admin' ||
      !decoded.id ||
      !mongoose.Types.ObjectId.isValid(decoded.id)
    ) {
      return res.status(403).json({
        success: false,
        message: 'Admin access denied.',
      });
    }

    // 4. Verify admin account in database
    const admin = await adminModel.findById(decoded.id).select('-password');

    if (!admin || !admin.isActive) {
      return res.status(401).json({
        success: false,
        message: 'Admin account is unavailable.',
      });
    }

    // 5. Attach authenticated admin
    req.admin = admin;

    return next();
  } catch (error) {
    console.error('Admin authentication error:', error.message);

    return res.status(401).json({
      success: false,
      message: 'Invalid or expired Admin session. Please login again.',
    });
  }
};
