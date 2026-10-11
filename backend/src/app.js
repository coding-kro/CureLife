import express from 'express';
import cors from 'cors';
import { clerkMiddleware } from '@clerk/express';
import { doctorRouter } from './routes/doctor.route.js';

export const app = express();

// middleware
app.use(
  cors({
    origin: process.env.CLIENT_URL || 'http://localhost:5173',
    credentials: true,
  }),
);

app.use(express.json({ limit: '10mb' }));
app.use(
  express.urlencoded({
    limit: '10mb',
    extended: true,
  }),
);

app.use(clerkMiddleware());

// Routes
app.use('/api/doctors', doctorRouter);

app.get('/', (req, res) => {
  res.send('API WORKING');
});

// 404 Handler

app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
});
