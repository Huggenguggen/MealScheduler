import dotenv from 'dotenv';
dotenv.config();

export const env = {
  port: parseInt(process.env.PORT || '4000', 10),
  databaseUrl: process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/mealscheduler',
  jwtSecret: process.env.JWT_SECRET || 'dev-jwt-secret-change-me-please-32-chars',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  adminEmail: process.env.ADMIN_EMAIL || '',
  geoBlockEnabled: process.env.GEO_BLOCK_ENABLED === 'true',
  googleClientId: process.env.GOOGLE_CLIENT_ID || '',
  googleClientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5173',
  nodeEnv: process.env.NODE_ENV || 'development',
  allowMockLogin: process.env.ALLOW_MOCK_LOGIN === 'true',
  googleProjectId: process.env.GOOGLE_PROJECT_ID || process.env.GCP_PROJECT_ID || '',
  googleRedirectUri: process.env.GOOGLE_REDIRECT_URI || 'https://api.leeyuheng.com/auth/google/callback',
};
