import axios from 'axios';
import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { config } from './config.js';
import { mapLimit, sleep } from './util.js';

const { shippingBase, storeCode, timeoutMs } = config.ibox;

const http = axios.create({
  baseURL: shippingBase,
  timeout: timeoutMs,
  headers: {
    Accept: 'application/json',
    'x-source': storeCode,
    Source: storeCode,
    'device-id': randomUUID(),
    Origin: config.ibox.siteBase,
    Referer: `${config.ibox.siteBase}/`,
    'User-Agent':
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0 Safari/537.36',
  },
});

async function get(url, { retries = 1 } = {}) {
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const { data: body } = await http.get(url);
      if (body && typeof body === 'object' && 'status' in body && body.status >= 400) {
        throw new Error(`iBox store API ${body.status}${body.error_message ? `: ${body.error_message}` : ''}`);
      }
      return body?.data ?? [];
    } catch (err) {
      lastErr = err;
      if (attempt === retries) break;
      await sleep(400 * 2 ** attempt);
    }
  }
  throw lastErr;
}

const toNum = (v) => (v == null || v === '' ? null : Number(v));

/** Both endpoints describe the same branch with different field names. */
const normalizeStore = (s) => ({
  id: s.stores_id ?? s.id,
  buCode: s.bu_code ?? s.bucode ?? null,
  name: (s.store_name ?? s.name ?? '').trim(),
  address: (s.store_address ?? '').trim(),
  city: (s.city_name ?? '').trim(),
  region: (s.region_name ?? '').trim(),
  lat: toNum(s.latitude),
  lng: toNum(s.longitude),
  phone: s.phone ?? null,
  postcode: s.postcode ?? null,
  distanceKm: toNum(s.distance),
  status: s.stock_status ?? null,
  openHours: s.operation_hour ?? null,
});

/** Branches near a point, nearest first. iBox caps this at 25. */
export async function listStoresNear(lat, lng, range = '') {
  const qs = new URLSearchParams({ lat, lng, store: storeCode === 'ibox' ? config.ibox.erpStoreCode : '', range });
  const data = await get(`/store/?${qs}`);
  return (Array.isArray(data) ? data : []).map(normalizeStore);
}

/**
 * Branches that currently have this SKU, nearest first. iBox only returns branches
 * WITH stock, capped at the 25 nearest, so an empty list means "nowhere near you".
 */
export async function storesWithSku(sku, lat, lng, { range = '', qty = 1 } = {}) {
  const qs = new URLSearchParams({
    lat,
    long: lng, // this endpoint spells it "long", the plain one spells it "lng"
    sku: Buffer.from(String(sku), 'utf8').toString('base64'), // iBox base64-encodes the SKU
    store: config.ibox.erpStoreCode,
    qty,
    range,
  });
  const data = await get(`/o2o/store?${qs}`);
  return (Array.isArray(data) ? data : []).map(normalizeStore);
}

// --------------------------------------------------------------- caches

class TtlCache {
  constructor(ttlMs, max = 500) {
    this.ttlMs = ttlMs;
    this.max = max;
    this.map = new Map();
  }
  get(key) {
    const hit = this.map.get(key);
    if (!hit) return null;
    if (Date.now() - hit.at > this.ttlMs) {
      this.map.delete(key);
      return null;
    }
    return hit;
  }
  set(key, value) {
    if (this.map.size >= this.max) this.map.delete(this.map.keys().next().value);
    this.map.set(key, { at: Date.now(), value });
    return value;
  }
}

const availability = new TtlCache(config.stores.availabilityTtlSeconds * 1000, 800);
const inFlight = new Map();

/** Cached + de-duplicated availability lookup. */
export async function availabilityFor(sku, lat, lng, range = '') {
  const key = `${sku}|${lat}|${lng}|${range}`;
  const hit = availability.get(key);
  if (hit) return { stores: hit.value, fetchedAt: new Date(hit.at).toISOString(), cached: true };
  if (inFlight.has(key)) return inFlight.get(key);
  const p = (async () => {
    try {
      const stores = await storesWithSku(sku, lat, lng, { range });
      availability.set(key, stores);
      return { stores, fetchedAt: new Date().toISOString(), cached: false };
    } finally {
      inFlight.delete(key);
    }
  })();
  inFlight.set(key, p);
  return p;
}

/**
 * National branch directory. iBox only ever returns the 25 nearest branches, so the list
 * is stitched together from one lookup per seed city and kept on disk for a day.
 */
export class StoreDirectory {
  constructor(dir) {
    this.file = path.join(dir, 'stores.json');
    this.data = null;
    this.building = null;
  }

  async load() {
    try {
      this.data = JSON.parse(await fs.readFile(this.file, 'utf8'));
    } catch {
      this.data = null;
    }
  }

  get stale() {
    if (!this.data?.fetchedAt) return true;
    return Date.now() - new Date(this.data.fetchedAt).getTime() > config.stores.directoryTtlHours * 3600 * 1000;
  }

  async get({ refresh = false } = {}) {
    if (!refresh && this.data && !this.stale) return this.data;
    if (this.building) return this.building;
    this.building = this.build().finally(() => (this.building = null));
    return this.building;
  }

  async build() {
    const seeds = config.stores.seedCities;
    const found = new Map();
    const warnings = [];
    const lists = await mapLimit(seeds, 4, async (c) => {
      try {
        return await listStoresNear(c.lat, c.lng);
      } catch (err) {
        warnings.push(`${c.name}: ${err.message}`);
        return [];
      }
    });
    for (const list of lists) {
      for (const s of list) {
        if (s.id == null) continue;
        const prev = found.get(s.id);
        // keep the entry from the closest seed city, it has the most sensible distance
        if (!prev || (s.distanceKm ?? 1e9) < (prev.distanceKm ?? 1e9)) found.set(s.id, s);
      }
    }
    const stores = [...found.values()]
      .map(({ distanceKm, status, ...s }) => s)
      .sort((a, b) => a.city.localeCompare(b.city) || a.name.localeCompare(b.name));
    this.data = { fetchedAt: new Date().toISOString(), stores, warnings };
    await fs.writeFile(this.file, JSON.stringify(this.data)).catch(() => {});
    return this.data;
  }
}
