import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';

import { doctorRouter } from './routes/doctor.route.js';
import { serviceRouter } from './routes/service.route.js';
import { appointmentRouter } from './routes/appointment.route.js';
import { serviceAppointmentRouter } from './routes/serviceAppointment.route.js';
import { adminRouter } from './routes/admin.route.js';

export const app = express();

const allowedOrigins = [
  process.env.ADMIN_URL || 'http://localhost:5173',
  process.env.CLIENT_URL || 'http://localhost:5174',
];

// CORS
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      return callback(new Error(`Not allowed by CORS: ${origin}`));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  }),
);

// IMPORTANT:
// Razorpay webhook must be mounted here, BEFORE express.json(),
// using express.raw({ type: 'application/json' }).
// We'll add it after creating the webhook controller.

// Body parsers
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ limit: '10mb', extended: true }));

// Cookies
app.use(cookieParser());

// Health check
app.get('/', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'CureLife API is working!',
  });
});

// API routes
app.use('/api/doctors', doctorRouter);
app.use('/api/services', serviceRouter);
app.use('/api/appointments', appointmentRouter);
app.use('/api/service-appointments', serviceAppointmentRouter);
app.use('/api/admin', adminRouter);

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
});

// Global error handler
app.use((error, req, res, next) => {
  console.error('API Error:', error);

  if (res.headersSent) {
    return next(error);
  }

  res.status(error.status || 500).json({
    success: false,
    message: error.message || 'Internal server error',
  });
});
