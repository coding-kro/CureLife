import { Router } from 'express';
import multer from 'multer';

import {
  createServiceController,
  getServicesController,
  getServiceByIdController,
  updateServiceController,
  deleteServiceController,
} from '../controllers/service.controller.js';

import { adminAuth } from '../middlewares/adminAuth.js';

const upload = multer({ dest: '/tmp' });

export const serviceRouter = Router();

// Public routes
serviceRouter.get('/', getServicesController);
serviceRouter.get('/:id', getServiceByIdController);

// Admin-only routes
serviceRouter.post(
  '/',
  adminAuth,
  upload.single('image'),
  createServiceController,
);

serviceRouter.put(
  '/:id',
  adminAuth,
  upload.single('image'),
  updateServiceController,
);

serviceRouter.delete('/:id', adminAuth, deleteServiceController);
