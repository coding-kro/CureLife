import express from 'express';
import cors from 'cors';
import { clerkMiddleware } from '@clerk/express';

export const app = express();

// middleware
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ limit: '10mb', extended: true }));
app.use(clerkMiddleware());

// Routes
app.get('/', (req, res) => {
  res.send('API WORKING');
});
