import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';

import { patientModel } from '../models/patient.model.js';

const COOKIE_NAME = 'patientToken';

const getCookieOptions = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
  path: '/',
});

const getPatientData = (patient) => ({
  id: patient._id,
  name: patient.name,
  email: patient.email,
  mobile: patient.mobile,
});

const createPatientToken = (patient) => {
  const secret = process.env.PATIENT_JWT_SECRET;

  if (!secret) {
    throw new Error('PATIENT_JWT_SECRET is not configured.');
  }

  return jwt.sign(
    {
      id: patient._id.toString(),
      role: 'patient',
    },
    secret,
    { expiresIn: '7d' },
  );
};

export const patientRegisterController = async (req, res) => {
  try {
    const { name, email, password, mobile } = req.body;

    if (!name?.trim() || !email?.trim() || !password) {
      return res.status(400).json({
        success: false,
        message: 'Name, email and password are required.',
      });
    }

    if (name.trim().length < 2 || name.trim().length > 100) {
      return res.status(400).json({
        success: false,
        message: 'Name must contain between 2 and 100 characters.',
      });
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid email address.',
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 8 characters long.',
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    const existingPatient = await patientModel.findOne({
      email: normalizedEmail,
    });

    if (existingPatient) {
      return res.status(409).json({
        success: false,
        message: 'An account with this email already exists.',
      });
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    const patient = await patientModel.create({
      name: name.trim(),
      email: normalizedEmail,
      password: hashedPassword,
      mobile: mobile?.trim() || '',
    });

    const token = createPatientToken(patient);

    res.cookie(COOKIE_NAME, token, {
      ...getCookieOptions(),
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    return res.status(201).json({
      success: true,
      message: 'Patient account created successfully.',
      patient: getPatientData(patient),
    });
  } catch (error) {
    console.error('Patient registration error:', error.message);

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: 'An account with this email already exists.',
      });
    }

    return res.status(500).json({
      success: false,
      message: 'Unable to create your account. Please try again.',
    });
  }
};

export const patientLoginController = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email?.trim() || !password) {
      return res.status(400).json({
        success: false,
        message: 'Email and password are required.',
      });
    }

    const patient = await patientModel
      .findOne({ email: email.trim().toLowerCase() })
      .select('+password');

    if (!patient || !patient.isActive) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password.',
      });
    }

    const isPasswordValid = await bcrypt.compare(password, patient.password);

    if (!isPasswordValid) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password.',
      });
    }

    const token = createPatientToken(patient);

    res.cookie(COOKIE_NAME, token, {
      ...getCookieOptions(),
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    return res.status(200).json({
      success: true,
      message: 'Patient login successful.',
      patient: getPatientData(patient),
    });
  } catch (error) {
    console.error('Patient login error:', error.message);

    return res.status(500).json({
      success: false,
      message: 'Unable to login. Please try again.',
    });
  }
};

export const patientLogoutController = (req, res) => {
  res.clearCookie(COOKIE_NAME, getCookieOptions());

  return res.status(200).json({
    success: true,
    message: 'Patient logged out successfully.',
  });
};

export const getPatientProfileController = (req, res) => {
  return res.status(200).json({
    success: true,
    patient: getPatientData(req.patient),
  });
};
