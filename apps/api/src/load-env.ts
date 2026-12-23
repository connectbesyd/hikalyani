import { existsSync } from 'node:fs';

// Local development reads apps/api/.env; real environments set variables directly.
if (existsSync('.env')) process.loadEnvFile('.env');
