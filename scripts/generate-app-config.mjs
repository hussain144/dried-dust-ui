import { existsSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const configuredUrl = process.env.API_BASE_URL?.trim();
if (!configuredUrl) {
  throw new Error('Set API_BASE_URL to the deployed API base URL ending in /api.');
}

let apiUrl;
try {
  apiUrl = new URL(configuredUrl);
} catch {
  throw new Error('API_BASE_URL must be a valid HTTPS URL ending in /api.');
}

const apiPath = apiUrl.pathname.replace(/\/+$/, '');
if (apiUrl.protocol !== 'https:' || !apiPath.endsWith('/api') || apiUrl.search || apiUrl.hash) {
  throw new Error('API_BASE_URL must be an HTTPS URL ending in /api, without query or fragment.');
}

apiUrl.pathname = apiPath;
const outputDirectory = resolve('dist/client/browser');
if (!existsSync(resolve(outputDirectory, 'index.html'))) {
  throw new Error('Angular output was not found at dist/client/browser.');
}

writeFileSync(
  resolve(outputDirectory, 'app-config.js'),
  `window.__DRIED_DUST_CONFIG__ = ${JSON.stringify({ apiBaseUrl: apiUrl.toString().replace(/\/+$/, '') })};\n`,
  'utf8',
);
