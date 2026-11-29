import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';

import { adminModel } from '../models/admin.model.js';

const COOKIE_NAME = 'adminToken';

const getCookieOptions = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
  path: '/',
});

export const adminLoginController = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Email and password are required.',
      });
    }

    const admin = await adminModel
      .findOne({ email: email.trim().toLowerCase() })
      .select('+password');

    if (!admin || !admin.isActive) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password.',
      });
    }

    const isPasswordValid = await bcrypt.compare(password, admin.password);

    if (!isPasswordValid) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password.',
      });
    }

    const secret = process.env.ADMIN_JWT_SECRET;

    if (!secret) {
      throw new Error('ADMIN_JWT_SECRET is not configured.');
    }

    const token = jwt.sign(
      {
        id: admin._id.toString(),
        role: 'admin',
      },
      secret,
      {
        expiresIn: '7d',
      },
    );

    res.cookie(COOKIE_NAME, token, {
      ...getCookieOptions(),
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    return res.status(200).json({
      success: true,
      message: 'Admin login successful.',
      admin: {
        id: admin._id,
        name: admin.name,
        email: admin.email,
        role: admin.role,
      },
    });
  } catch (error) {
    console.error('Admin login error:', error.message);

    return res.status(500).json({
      success: false,
      message: 'Unable to login. Please try again.',
    });
  }
};

export const adminLogoutController = (req, res) => {
  res.clearCookie(COOKIE_NAME, getCookieOptions());

  return res.status(200).json({
    success: true,
    message: 'Admin logged out successfully.',
  });
};

export const getAdminProfileController = (req, res) => {
  return res.status(200).json({
    success: true,
    admin: {
      id: req.admin._id,
      name: req.admin.name,
      email: req.admin.email,
      role: req.admin.role,
    },
  });
};
