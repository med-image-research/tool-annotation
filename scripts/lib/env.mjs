import fs from 'node:fs/promises';
import path from 'node:path';

export async function loadEnvVar(name) {
  if (process.env[name]?.trim()) return process.env[name].trim();
  for (const envFile of ['.env.local', '.env']) {
    try {
      const raw = await fs.readFile(path.join(process.cwd(), envFile), 'utf-8');
      const re = new RegExp(`^\\s*${name}\\s*=\\s*(.+)\\s*$`);
      for (const line of raw.split(/\r?\n/)) {
        const match = line.match(re);
        if (match) return match[1].trim().replace(/^["']|["']$/g, '');
      }
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }
  return '';
}

