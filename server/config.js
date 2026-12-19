import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const config = {
  root,
  port: Number(process.env.PORT) || 3000,
  host: process.env.HOST || '0.0.0.0',
  refreshMinutes: Number(process.env.REFRESH_MINUTES) || 5,
  // minimum gap between manual refreshes (seconds) so we don't hammer the iBox API
  minManualRefreshSeconds: 20,
  dataDir: path.join(root, 'data'),
  distDir: path.join(root, 'dist'),
  ibox: {
    apiBase: 'https://jeanne.eraspace.com/products/api/v4.1',
    shippingBase: 'https://jeanne.eraspace.com/shippings/v2',
    siteBase: 'https://ibox.co.id',
    storeCode: 'ibox',
    // iBox's own id inside the Eraspace system, used by the store endpoints
    erpStoreCode: '1170',
    concurrency: 4,
    timeoutMs: 15000,
  },
  // Session gate. Set AUTH_CHECK_URL to put the app behind the dashboard's PIN
  // (see server/auth.js); leave it unset for local development.
  auth: {
    checkUrl: process.env.AUTH_CHECK_URL || '',
    checkHost: process.env.AUTH_CHECK_HOST || '',
    loginUrl: process.env.LOGIN_URL || '/',
    cacheSeconds: Number(process.env.AUTH_CACHE_SECONDS) || 60,
    // lets another app call /api/ with "Authorization: Bearer <token>"; unset = off
    apiToken: process.env.API_TOKEN || '',
  },

  // Physical branch lookups (see server/stores.js).
  stores: {
    availabilityTtlSeconds: 120,
    directoryTtlHours: 24,
    lookupConcurrency: 5,
    // how many variants one branch check may look up in a single request
    maxBranchCheckSkus: 120,
    // iBox only returns the 25 nearest branches, so the directory is stitched together
    // from one lookup per city
    seedCities: [
      { name: 'Jakarta', lat: -6.2088, lng: 106.8456 },
      { name: 'Bandung', lat: -6.9175, lng: 107.6191 },
      { name: 'Surabaya', lat: -7.2575, lng: 112.7521 },
      { name: 'Medan', lat: 3.5952, lng: 98.6722 },
      { name: 'Makassar', lat: -5.1477, lng: 119.4327 },
      { name: 'Denpasar', lat: -8.6705, lng: 115.2126 },
      { name: 'Semarang', lat: -6.9932, lng: 110.4203 },
      { name: 'Palembang', lat: -2.9761, lng: 104.7754 },
      { name: 'Balikpapan', lat: -1.2379, lng: 116.8529 },
      { name: 'Manado', lat: 1.4748, lng: 124.8421 },
      { name: 'Pekanbaru', lat: 0.5071, lng: 101.4478 },
      { name: 'Yogyakarta', lat: -7.7956, lng: 110.3695 },
      { name: 'Batam', lat: 1.0456, lng: 104.0305 },
      { name: 'Malang', lat: -7.9666, lng: 112.6326 },
    ],
  },

  // Tracked categories. id = category id in the iBox API (see /categories),
  // profile = parsing rules in server/profiles.js.
  categories: [
    { key: 'iphone', name: 'iPhone', id: 810, profile: 'iphone' },
    { key: 'ipad', name: 'iPad', id: 770, profile: 'ipad' },
    { key: 'mac', name: 'Mac', id: 757, profile: 'mac' },
    { key: 'watch', name: 'Watch', id: 844, profile: 'watch' },
    { key: 'music', name: 'Music', id: 780, profile: 'music' },
  ],
};
