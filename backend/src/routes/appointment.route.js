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
  updateAppointementController,
} from '../controllers/appointment.controller.js';

import { requireClerkAuth } from '../middlewares/auth.middleware.js';

export const appointmentRouter = Router();

// Initialize Clerk authentication
appointmentRouter.use(clerkMiddleware());

// Patient routes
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

// Doctor and admin routes
appointmentRouter.get('/', requireClerkAuth, getAppointementsController);

appointmentRouter.get(
  '/doctor/:doctorId',
  requireClerkAuth,
  getAppointmentByDoctorController,
);

appointmentRouter.put('/:id', requireClerkAuth, updateAppointementController);

appointmentRouter.get('/stats/summary', requireClerkAuth, getStatsController);

appointmentRouter.get(
  '/patients/count',
  requireClerkAuth,
  getRegisterUserCountController,
);
