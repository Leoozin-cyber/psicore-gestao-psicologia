import dotenv from 'dotenv';

dotenv.config();

export const env = {
  port: Number(process.env.PORT || 3000),
  nodeEnv: process.env.NODE_ENV || 'development',
  db: {
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'psicore_db',
  },
  jwtSecret: process.env.JWT_SECRET || 'psicore_dev_secret_change_in_env',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '8h',
};