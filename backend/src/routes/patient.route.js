import { Router } from 'express';

import {
  patientRegisterController,
  patientLoginController,
  patientLogoutController,
  getPatientProfileController,
} from '../controllers/patient.controller.js';

import { patientAuth } from '../middlewares/patientAuth.js';

export const patientRouter = Router();

// Public routes
patientRouter.post('/register', patientRegisterController);
patientRouter.post('/login', patientLoginController);
patientRouter.post('/logout', patientLogoutController);

// Protected routes
patientRouter.get('/me', patientAuth, getPatientProfileController);
