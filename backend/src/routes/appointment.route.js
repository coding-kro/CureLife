import { Router } from 'express';
import { clerkMiddleware } from '@clerk/express';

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

import { requireClerkAuth } from '../middlewares/auth.middleware.js';
import { doctorAuth } from '../middlewares/doctorAuth.js';
import { adminAuth } from '../middlewares/adminAuth.js';

export const appointmentRouter = Router();

// ========================================
// PATIENT ROUTES — Clerk Authentication
// ========================================

appointmentRouter.post(
  '/',
  clerkMiddleware(),
  requireClerkAuth,
  createAppointmentController,
);

appointmentRouter.get(
  '/me',
  clerkMiddleware(),
  requireClerkAuth,
  getAppointementsByPatientController,
);

appointmentRouter.post(
  '/confirm',
  clerkMiddleware(),
  requireClerkAuth,
  confirmPaymentController,
);

appointmentRouter.post(
  '/:id/cancel',
  clerkMiddleware(),
  requireClerkAuth,
  cancelAppointmentController,
);

appointmentRouter.put(
  '/:id/reschedule',
  clerkMiddleware(),
  requireClerkAuth,
  reschedulePatientAppointmentController,
);

// ========================================
// DOCTOR ROUTES — Doctor JWT Authentication
// ========================================

appointmentRouter.get(
  '/doctor/:doctorId',
  doctorAuth,
  getAppointmentByDoctorController,
);

appointmentRouter.put('/:id', doctorAuth, updateAppointementController);

// ========================================
// ADMIN ROUTES — Admin JWT Authentication
// ========================================

appointmentRouter.get('/', adminAuth, getAppointementsController);

appointmentRouter.get('/stats/summary', adminAuth, getStatsController);

appointmentRouter.get(
  '/patients/count',
  adminAuth,
  getRegisterUserCountController,
);
