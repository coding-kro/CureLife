import { Router } from 'express';

import {
  cancelAppointmentController,
  confirmPaymentController,
  createAppointmentController,
  getAppointementsByPatientController,
  getAppointementsController,
  getAppointmentByDoctorController,
  getRegisterUserCountController,
  getStatsController,
  reschedulePatientAppointmentController,
  updateAppointementController,
} from '../controllers/appointment.controller.js';

import { patientAuth } from '../middlewares/patientAuth.js';
import { doctorAuth } from '../middlewares/doctorAuth.js';
import { adminAuth } from '../middlewares/adminAuth.js';

export const appointmentRouter = Router();

// ========================================
// PATIENT ROUTES — CUSTOM JWT
// ========================================

appointmentRouter.post('/', patientAuth, createAppointmentController);

appointmentRouter.get('/me', patientAuth, getAppointementsByPatientController);

appointmentRouter.post('/confirm', patientAuth, confirmPaymentController);

appointmentRouter.post('/:id/cancel', patientAuth, cancelAppointmentController);

appointmentRouter.put(
  '/:id/reschedule',
  patientAuth,
  reschedulePatientAppointmentController,
);

// ========================================
// DOCTOR ROUTES — DOCTOR JWT
// ========================================

appointmentRouter.get(
  '/doctor/:doctorId',
  doctorAuth,
  getAppointmentByDoctorController,
);

appointmentRouter.put('/:id', doctorAuth, updateAppointementController);

// ========================================
// ADMIN ROUTES — ADMIN JWT
// ========================================

appointmentRouter.get('/', adminAuth, getAppointementsController);

appointmentRouter.get('/stats/summary', adminAuth, getStatsController);

appointmentRouter.get(
  '/patients/count',
  adminAuth,
  getRegisterUserCountController,
);
