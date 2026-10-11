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

const upload = multer({ dest: '/tmp' });

export const doctorRouter = Router();

// Get all doctors
doctorRouter.get('/', getDoctorsController);

// Doctor login
doctorRouter.post('/login', doctorLoginController);

// Get doctor by ID
doctorRouter.get('/:id', getDoctorByIdController);

// Create doctor
doctorRouter.post('/', upload.single('image'), createDoctorController);

// Update doctor profile (authenticated doctor only)
doctorRouter.put(
  '/:id',
  doctorAuth,
  upload.single('image'),
  updateDoctorController,
);

// Toggle doctor availability (authenticated doctor only)
doctorRouter.post('/:id/toggle-availability', doctorAuth, toggleAvailabity);

// Delete doctor (must be protected by admin authorization middleware)
doctorRouter.delete('/:id', deleteDoctorController);
