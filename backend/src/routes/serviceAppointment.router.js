import { Router } from 'express';
import { clerkMiddleware } from '@clerk/express';

import {
  cancelServiceAppointmentsController,
  confirmServicePaymentController,
  createServiceAppointmentController,
  getServiceAppointmentByIdController,
  getServiceAppointmentsController,
  getServiceAppointmentsStatsController,
  getServicesAppointementsByPatient,
  updateServiceAppointmentController,
} from '../controllers/serviceAppointment.controller.js';

import { requireClerkAuth } from '../middlewares/auth.middleware.js';

export const serviceAppointmentRouter = Router();

// Initialize Clerk authentication for this router.
serviceAppointmentRouter.use(clerkMiddleware());

// Patient routes
serviceAppointmentRouter.post(
  '/',
  requireClerkAuth,
  createServiceAppointmentController,
);

serviceAppointmentRouter.post(
  '/confirm',
  requireClerkAuth,
  confirmServicePaymentController,
);

serviceAppointmentRouter.get(
  '/me',
  requireClerkAuth,
  getServicesAppointementsByPatient,
);

serviceAppointmentRouter.post(
  '/:id/cancel',
  requireClerkAuth,
  cancelServiceAppointmentsController,
);

// Admin routes
serviceAppointmentRouter.get(
  '/stats/summary',
  requireClerkAuth,
  getServiceAppointmentsStatsController,
);

serviceAppointmentRouter.get(
  '/',
  requireClerkAuth,
  getServiceAppointmentsController,
);

serviceAppointmentRouter.put(
  '/:id',
  requireClerkAuth,
  updateServiceAppointmentController,
);

serviceAppointmentRouter.get(
  '/:id',
  requireClerkAuth,
  getServiceAppointmentByIdController,
);
