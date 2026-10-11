import { Router } from 'express';
import multer from 'multer';

import {
  createServiceController,
  getServicesController,
  getServiceByIdController,
  updateServiceController,
  deleteServiceController,
} from '../controllers/service.controller.js';

const upload = multer({ dest: '/tmp' });

export const serviceRouter = Router();

// Get all services
serviceRouter.get('/', getServicesController);

// Get a service by ID
serviceRouter.get('/:id', getServiceByIdController);

// Create a service
serviceRouter.post('/', upload.single('image'), createServiceController);

// Update a service
serviceRouter.put('/:id', upload.single('image'), updateServiceController);

// Delete a service
serviceRouter.delete('/:id', deleteServiceController);
