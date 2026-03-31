require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');

const { initFirebase } = require('./config/firebase');

const authRoutes = require('./routes/auth');
const trackingRoutes = require('./routes/tracking');
const canteenRoutes = require('./routes/canteen');
const marketplaceRoutes = require('./routes/marketplace');
const announcementRoutes = require('./routes/announcements');
const materialRoutes = require('./routes/materials');
const userRoutes = require('./routes/user');

const { errorHandler, notFound } = require('./middleware/errorHandler');

try {
  initFirebase();
} catch (err) {
  console.error('\n❌ STARTUP FAILED:', err.message, '\n');
  process.exit(1);
}

const app = express();

// ✅ FIX: Helmet must come BEFORE cors, and we loosen some helmet defaults for API use
app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' },
  contentSecurityPolicy: false,
}));

// ✅ FIX: CORS — allow ALL origins (Flutter web localhost + APK + any deployed frontend)
// For a hackathon this is fine. Lock down to specific origins in production.
app.use(cors({
  origin: '*',
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'Accept'],
  exposedHeaders: ['Content-Length', 'X-Request-Id'],
  optionsSuccessStatus: 200,
}));

// ✅ Handle preflight OPTIONS requests for ALL routes
app.options('*', cors());

// Body parsing
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

if (process.env.NODE_ENV !== 'test') {
  app.use(morgan('dev'));
}

// Health check
app.get('/health', (req, res) => {
  res.json({
    success: true,
    message: 'OneCampus API is running ✅',
    timestamp: new Date().toISOString(),
    version: '1.0.0',
  });
});

app.get('/', (req, res) => {
  res.json({ success: true, message: 'Welcome to OneCampus API 🚀' });
});

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/tracking', trackingRoutes);
app.use('/api/canteen', canteenRoutes);
app.use('/api/marketplace', marketplaceRoutes);
app.use('/api/announcements', announcementRoutes);
app.use('/api/materials', materialRoutes);
app.use('/api/users', userRoutes);

app.use(notFound);
app.use(errorHandler);

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`🚀 OneCampus Backend running on port ${PORT}`);
  console.log(`📡 Environment: ${process.env.NODE_ENV || 'development'}`);
  console.log(`🔗 Health: http://127.0.0.1:${PORT}/health`);
  console.log(`🌐 CORS: open to all origins`);
});

module.exports = app;
