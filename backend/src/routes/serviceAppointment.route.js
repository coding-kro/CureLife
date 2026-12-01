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
import { adminAuth } from '../middlewares/adminAuth.js';

export const serviceAppointmentRouter = Router();

// ========================================
// PATIENT ROUTES — Clerk Authentication
// ========================================

serviceAppointmentRouter.post(
  '/',
  clerkMiddleware(),
  requireClerkAuth,
  createServiceAppointmentController,
);

serviceAppointmentRouter.post(
  '/confirm',
  clerkMiddleware(),
  requireClerkAuth,
  confirmServicePaymentController,
);

serviceAppointmentRouter.get(
  '/me',
  clerkMiddleware(),
  requireClerkAuth,
  getServicesAppointementsByPatient,
);

serviceAppointmentRouter.post(
  '/:id/cancel',
  clerkMiddleware(),
  requireClerkAuth,
  cancelServiceAppointmentsController,
);

// ========================================
// ADMIN ROUTES — Admin JWT Authentication
// ========================================

serviceAppointmentRouter.get(
  '/stats/summary',
  adminAuth,
  getServiceAppointmentsStatsController,
);

serviceAppointmentRouter.get('/', adminAuth, getServiceAppointmentsController);

serviceAppointmentRouter.put(
  '/:id',
  adminAuth,
  updateServiceAppointmentController,
);

serviceAppointmentRouter.get(
  '/:id',
  adminAuth,
  getServiceAppointmentByIdController,
);
