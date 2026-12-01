import 'dotenv/config';
import { neon } from '@neondatabase/serverless';

const connectionString = process.env.DATABASE_URL;

export const databaseConfigured = Boolean(connectionString);
export const sql = connectionString ? neon(connectionString) : null;
