import express from 'express';
import cors from 'cors';
import { clerkMiddleware } from '@clerk/express';

import { doctorRouter } from './routes/doctor.route.js';
import { serviceRouter } from './routes/service.route.js';
import { appointmentRouter } from './routes/appointment.route.js';

export const app = express();

// CORS middleware
app.use(
  cors({
    origin: process.env.CLIENT_URL || 'http://localhost:5173',
    credentials: true,
  }),
);

// Body parsing middleware
app.use(express.json({ limit: '10mb' }));

app.use(
  express.urlencoded({
    limit: '10mb',
    extended: true,
  }),
);

// Clerk authentication middleware
app.use(clerkMiddleware());

// Health check
app.get('/', (req, res) => {
  res.status(200).send('CureLife API is working!');
});

// API routes
app.use('/api/doctors', doctorRouter);
app.use('/api/services', serviceRouter);
app.use('/api/appointments', appointmentRouter);

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
});
