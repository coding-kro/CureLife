import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';

import { patientModel } from '../models/patient.model.js';

export const patientAuth = async (req, res, next) => {
  try {
    const token = req.cookies?.patientToken;

    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Unauthorized. Please sign in first.',
      });
    }

    const secret = process.env.PATIENT_JWT_SECRET;

    if (!secret) {
      throw new Error('PATIENT_JWT_SECRET is not configured.');
    }

    const decoded = jwt.verify(token, secret);

    if (
      decoded.role !== 'patient' ||
      !mongoose.Types.ObjectId.isValid(decoded.id)
    ) {
      return res.status(401).json({
        success: false,
        message: 'Invalid patient authentication token.',
      });
    }

    const patient = await patientModel.findById(decoded.id);

    if (!patient || !patient.isActive) {
      return res.status(401).json({
        success: false,
        message: 'Patient account not found or disabled.',
      });
    }

    req.patient = patient;

    return next();
  } catch (error) {
    if (
      error.name !== 'JsonWebTokenError' &&
      error.name !== 'TokenExpiredError'
    ) {
      console.error('Patient authentication error:', error.message);
    }

    return res.status(401).json({
      success: false,
      message: 'Your session is invalid or expired. Please sign in again.',
    });
  }
};
