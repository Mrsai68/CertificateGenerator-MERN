import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { connectDB } from './config/db.js';
import { errorHandler } from './middleware/errorHandler.js';

import authRoutes from './routes/authRoutes.js';
import requestRoutes from './routes/requestRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import certificateRoutes from './routes/certificateRoutes.js';
import publicRoutes from './routes/publicRoutes.js';
import studentRoutes from './routes/studentRoutes.js';
import documentRoutes from './routes/documentRoutes.js';
import fraudDetectionRoutes from './routes/fraudDetectionRoutes.js';
import imageTamperRoutes from './routes/imageTamperRoutes.js';

dotenv.config();

const app = express();

// CORS: explicitly allow configured frontend origins. Requests without an Origin
// (health checks, server-to-server calls, native clients) are not browser CORS requests.
const configuredOrigins = (process.env.CORS_ORIGINS || process.env.FRONTEND_URL || '')
  .split(',')
  .map(origin => origin.trim())
  .filter(Boolean);
const allowedOrigins = new Set([
  ...configuredOrigins,
  ...(process.env.NODE_ENV !== 'production'
    ? ['http://localhost:5173', 'http://127.0.0.1:5173']
    : [])
]);

app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.has(origin)) return callback(null, true);
    return callback(new Error('Origin is not allowed by CORS.'));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token', 'X-Requested-With']
}));

app.use(express.json({ limit: '6mb' }));
app.use(express.urlencoded({ extended: true }));

// Readiness check is intentionally before the DB gate so it can report outages.
app.get('/api/health', async (req, res) => {
  try {
    await connectDB();
    return res.json({
      status: 'UP',
      database: 'connected',
      message: 'MERN Certificate Generator API Server Ready'
    });
  } catch (err) {
    return res.status(503).json({
      status: 'DOWN',
      database: 'unavailable',
      message: 'Database connection is unavailable.'
    });
  }
});

// Fail closed: application routes must not run without a database connection.
app.use(async (req, res, next) => {
  try {
    await connectDB();
    return next();
  } catch (err) {
    console.error('Database connection unavailable:', err.message);
    return res.status(503).json({
      success: false,
      message: 'Database is temporarily unavailable. Please retry shortly.'
    });
  }
});

// Root Route Fallback
app.get('/', (req, res) => {
  res.json({ status: 'UP', message: 'MERN Certificate Generator API Server Root' });
});

// API Routes
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/requests', requestRoutes);
app.use('/api/v1/admin', adminRoutes);
app.use('/api/v1/certificates', certificateRoutes);
app.use('/api/v1/public', publicRoutes);
app.use('/api/v1/student', studentRoutes);
app.use('/api/v1/requests', documentRoutes);
app.use('/api/v1/fraud', fraudDetectionRoutes);
app.use('/api/v1/tamper', imageTamperRoutes);

// Error Handler Middleware
app.use(errorHandler);

const PORT = process.env.PORT || 8080;

if (process.env.NODE_ENV !== 'production' || !process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`====================================================`);
    console.log(`[MERN Backend] Server running on http://localhost:${PORT}`);
    console.log(`====================================================`);
  });
}

export default app;
