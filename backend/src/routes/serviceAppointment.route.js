import { Router } from 'express';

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

import { patientAuth } from '../middlewares/patientAuth.js';
import { adminAuth } from '../middlewares/adminAuth.js';

export const serviceAppointmentRouter = Router();

// ========================================
// PATIENT ROUTES — CUSTOM JWT AUTHENTICATION
// ========================================

serviceAppointmentRouter.post(
  '/',
  patientAuth,
  createServiceAppointmentController,
);

serviceAppointmentRouter.post(
  '/confirm',
  patientAuth,
  confirmServicePaymentController,
);

serviceAppointmentRouter.get(
  '/me',
  patientAuth,
  getServicesAppointementsByPatient,
);

serviceAppointmentRouter.post(
  '/:id/cancel',
  patientAuth,
  cancelServiceAppointmentsController,
);

// ========================================
// ADMIN ROUTES — ADMIN JWT AUTHENTICATION
// ========================================

serviceAppointmentRouter.get(
  '/stats/summary',
  adminAuth,
  getServiceAppointmentsStatsController,
);

serviceAppointmentRouter.get('/', adminAuth, getServiceAppointmentsController);

serviceAppointmentRouter.get(
  '/:id',
  adminAuth,
  getServiceAppointmentByIdController,
);

serviceAppointmentRouter.put(
  '/:id',
  adminAuth,
  updateServiceAppointmentController,
);
