import { Router } from 'express';

import upload from '../middlewares/multer.middleware.js';

import {
  createDoctorController,
  doctorLoginController,
} from '../controllers/doctor.controller.js';

import { doctorAuth } from '../middlewares/doctorAuth.js';

export const doctorRouter = Router();

doctorRouter.post('/login', doctorLoginController);

doctorRouter.post('/', upload.single('image'), createDoctorController);
