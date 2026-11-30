import { neon } from '@neondatabase/serverless';
import { drizzle, type NeonHttpDatabase } from 'drizzle-orm/neon-http';
import * as schema from './schema';

let cachedDb: NeonHttpDatabase<typeof schema> | null = null;
let cachedUrl: string | null = null;

export function hasDatabase(): boolean {
  return Boolean(process.env.DATABASE_URL?.trim());
}

export function getDb(): NeonHttpDatabase<typeof schema> {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) {
    throw new Error('DATABASE_URL is not configured');
  }
  if (!cachedDb || cachedUrl !== url) {
    const client = neon(url);
    cachedDb = drizzle(client, { schema });
    cachedUrl = url;
  }
  return cachedDb;
}

export { schema };
