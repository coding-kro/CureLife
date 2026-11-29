import { Router } from 'express';
import multer from 'multer';

import {
  createDoctorController,
  getDoctorsController,
  getDoctorByIdController,
  updateDoctorController,
  deleteDoctorController,
  toggleAvailabity,
  doctorLoginController,
} from '../controllers/doctor.controller.js';

import { doctorAuth } from '../middlewares/doctorAuth.js';
import { adminAuth } from '../middlewares/adminAuth.js';

const upload = multer({ dest: '/tmp' });

export const doctorRouter = Router();

// ========================================
// PUBLIC ROUTES
// ========================================

// Get all doctors
doctorRouter.get('/', getDoctorsController);

// Doctor login
doctorRouter.post('/login', doctorLoginController);

// Get doctor by ID
doctorRouter.get('/:id', getDoctorByIdController);

// ========================================
// ADMIN ROUTES
// ========================================

// Create doctor
doctorRouter.post(
  '/',
  adminAuth,
  upload.single('image'),
  createDoctorController,
);

// Delete doctor
doctorRouter.delete('/:id', adminAuth, deleteDoctorController);

// ========================================
// DOCTOR ROUTES
// ========================================

// Update doctor profile
doctorRouter.put(
  '/:id',
  doctorAuth,
  upload.single('image'),
  updateDoctorController,
);

// Toggle doctor availability
doctorRouter.post('/:id/toggle-availability', doctorAuth, toggleAvailabity);
