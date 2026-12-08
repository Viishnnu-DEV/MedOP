import './config';
import { PrismaClient } from '@prisma/client';
export const db = new PrismaClient({
  datasourceUrl: process.env.APP_DATABASE_URL || process.env.DATABASE_URL,
});
