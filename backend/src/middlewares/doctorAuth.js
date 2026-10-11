import jwt from 'jsonwebtoken';
import { doctorModel } from '../models/doctor.model.js';

export const doctorAuth = async (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer')) {
    return res.status(401).json({
      success: false,
      message: 'Doctor not authorized , token missing.',
    });
  }

  const parts = authHeader.split(' ');
  if (parts.length !== 2) {
    return res.status(401).json({
      success: false,
      message: 'Token format invalid. Use: Bearer <token>',
    });
  }

  const token = parts[1];

  try {
    const secret = process.env.JWT_SECRET;
    if (!secret) {
      console.error('JWT_SECRET is not defined in environment variables.');
      return res.status(500).json({
        success: false,
        message: 'Server Misconfigured',
      });
    }

    // verify token
    const payload = jwt.verify(token, secret);

    if (payload.role && payload.role !== 'doctor') {
      return res.status(403).json({
        success: false,
        message: 'Access Denied (not a doctor)',
      });
    }

    // fetch doctor

    const doctor = await doctorModel.findById(payload?.id).select('-password');

    if (!doctor) {
      return res.status(401).json({
        success: false,
        message: 'Doctor not found',
      });
    }

    // attach doctor to req
    req.doctor = doctor;
    next();
  } catch (err) {
    return res.status(401).json({
      success: false,
      message: 'Token invalid or expired',
    });
  }
};
