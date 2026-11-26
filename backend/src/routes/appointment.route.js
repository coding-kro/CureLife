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
  updateAppointementController,
} from '../controllers/appointment.controller.js';

import { requireClerkAuth } from '../middlewares/auth.middleware.js';
import { doctorAuth } from '../middlewares/doctorAuth.js';

export const appointmentRouter = Router();

// Patient routes — Clerk authentication
appointmentRouter.post('/', requireClerkAuth, createAppointmentController);

appointmentRouter.get(
  '/me',
  requireClerkAuth,
  getAppointementsByPatientController,
);

appointmentRouter.post('/confirm', requireClerkAuth, confirmPaymentController);

appointmentRouter.post(
  '/:id/cancel',
  requireClerkAuth,
  cancelAppointmentController,
);

// Doctor routes — Custom JWT authentication
appointmentRouter.get(
  '/doctor/:doctorId',
  doctorAuth,
  getAppointmentByDoctorController,
);

appointmentRouter.put('/:id', doctorAuth, updateAppointementController);

// Admin routes — Clerk authentication
appointmentRouter.get('/', requireClerkAuth, getAppointementsController);

appointmentRouter.get('/stats/summary', requireClerkAuth, getStatsController);

appointmentRouter.get(
  '/patients/count',
  requireClerkAuth,
  getRegisterUserCountController,
);
