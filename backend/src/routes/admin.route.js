import { Router } from 'express';

import {
  adminLoginController,
  adminLogoutController,
  getAdminProfileController,
} from '../controllers/admin.controller.js';

import { adminAuth } from '../middlewares/adminAuth.js';

export const adminRouter = Router();

// Public login
adminRouter.post('/login', adminLoginController);

// Protected routes
adminRouter.post('/logout', adminAuth, adminLogoutController);
adminRouter.get('/me', adminAuth, getAdminProfileController);
