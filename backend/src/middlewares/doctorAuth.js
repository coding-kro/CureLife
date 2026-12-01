import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { doctorModel } from '../models/doctor.model.js';

export const doctorAuth = async (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      success: false,
      message: 'Doctor not authorized. Token missing.',
    });
  }

  const parts = authHeader.trim().split(/\s+/);

  if (parts.length !== 2 || !parts[1]) {
    return res.status(401).json({
      success: false,
      message: 'Invalid token format. Use: Bearer <token>',
    });
  }

  try {
    const secret = process.env.JWT_SECRET;

    if (!secret) {
      console.error('JWT_SECRET is not configured.');

      return res.status(500).json({
        success: false,
        message: 'Server misconfigured.',
      });
    }

    const payload = jwt.verify(parts[1], secret);

    if (!payload || typeof payload !== 'object') {
      return res.status(401).json({
        success: false,
        message: 'Invalid doctor token.',
      });
    }

    if (payload.role !== 'doctor') {
      return res.status(403).json({
        success: false,
        message: 'Access denied. Doctor account required.',
      });
    }

    if (!payload.id || !mongoose.isValidObjectId(payload.id)) {
      return res.status(401).json({
        success: false,
        message: 'Invalid doctor token.',
      });
    }

    const doctor = await doctorModel
      .findById(payload.id)
      .select('-password')
      .lean();

    if (!doctor) {
      return res.status(401).json({
        success: false,
        message: 'Doctor account not found.',
      });
    }

    // Attach authenticated doctor to request.
    req.doctor = doctor;

    return next();
  } catch (error) {
    if (
      error.name === 'JsonWebTokenError' ||
      error.name === 'TokenExpiredError' ||
      error.name === 'NotBeforeError'
    ) {
      return res.status(401).json({
        success: false,
        message: 'Token invalid or expired.',
      });
    }

    console.error('Doctor authentication error:', error);

    return res.status(500).json({
      success: false,
      message: 'Authentication server error.',
    });
  }
};
