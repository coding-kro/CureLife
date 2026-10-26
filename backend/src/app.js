import express from 'express';
import cors from 'cors';
import { clerkMiddleware } from '@clerk/express';

import { doctorRouter } from './routes/doctor.route.js';
import { serviceRouter } from './routes/service.route.js';
import { appointmentRouter } from './routes/appointment.route.js';
import { serviceAppointmentRouter } from './routes/serviceAppointment.router.js';

export const app = express();

const allowedOrigins = [
  process.env.CLIENT_URL || 'http://localhost:5173',
  process.env.ADMIN_URL || 'http://localhost:5174',
];

// CORS middleware
app.use(
  cors({
    origin(origin, callback) {
      // Allow requests without an Origin header, such as server-to-server calls.
      if (!origin) {
        return callback(null, true);
      }

      if (allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      return callback(new Error(`Not allowed by CORS: ${origin}`));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  }),
);

// Body parsing middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ limit: '10mb', extended: true }));

// Clerk authentication middleware
app.use(clerkMiddleware());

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

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
});

// Error handler
app.use((err, req, res, next) => {
  console.error('API Error:', err.message);

  if (res.headersSent) {
    return next(err);
  }

  if (err.message?.startsWith('Not allowed by CORS:')) {
    return res.status(403).json({
      success: false,
      message: 'Origin not allowed by CORS',
    });
  }

  return res.status(err.status || 500).json({
    success: false,
    message:
      process.env.NODE_ENV === 'production'
        ? 'Internal server error'
        : err.message || 'Something went wrong',
  });
});
