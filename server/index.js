import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { config } from './config.js';
import { SnapshotStore } from './store.js';
import { collectAll } from './collector.js';
import { StoreDirectory, availabilityFor } from './stores.js';
import { mapLimit } from './util.js';
import { authMiddleware } from './auth.js';

const app = express();
app.set('trust proxy', true);
app.use(express.json({ limit: '256kb' }));

// container healthcheck: no session needed, and it says nothing sensitive
app.get('/healthz', (req, res) =>
  res.json({ ok: true, variants: store.snapshot?.variants.length ?? 0, fetchedAt: store.snapshot?.fetchedAt ?? null }),
);

app.use(authMiddleware());
const store = new SnapshotStore(config.dataDir);
await store.load();
const directory = new StoreDirectory(config.dataDir);
await directory.load();

const state = {
  refreshing: false,
  lastError: null,
  lastAttemptAt: null,
  lastManualAt: 0,
  nextRefreshAt: null,
};
const sseClients = new Set();

function broadcast(event, data) {
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const res of sseClients) res.write(payload);
}

const statusObj = () => ({
  refreshing: state.refreshing,
  lastError: state.lastError,
  lastAttemptAt: state.lastAttemptAt,
  nextRefreshAt: state.nextRefreshAt,
  fetchedAt: store.snapshot?.fetchedAt ?? null,
  refreshMinutes: config.refreshMinutes,
  variantCount: store.snapshot?.variants.length ?? 0,
});

async function refresh(reason = 'scheduled') {
  if (state.refreshing) return false;
  state.refreshing = true;
  state.lastAttemptAt = new Date().toISOString();
  broadcast('refresh:start', { reason, at: state.lastAttemptAt });
  const t0 = Date.now();
  try {
    const result = await collectAll();
    const events = await store.commit(result);
    state.lastError = null;
    console.log(
      `[refresh:${reason}] ${result.variants.length} variants from ${result.products.length} products, ` +
        `${events.length} changes, ${Date.now() - t0} ms` +
        (result.warnings.length ? `, ${result.warnings.length} warnings` : ''),
    );
    for (const w of result.warnings) console.warn('  !', w);
    broadcast('snapshot', { ...statusObj(), newEvents: events.length });
  } catch (err) {
    state.lastError = { message: err.message, at: new Date().toISOString() };
    console.error(`[refresh:${reason}] failed:`, err.message);
    broadcast('refresh:error', state.lastError);
  } finally {
    state.refreshing = false;
  }
  return true;
}

// ---------- API ----------
app.get('/api/status', (req, res) => res.json(statusObj()));

app.get('/api/snapshot', (req, res) => {
  const snap = store.snapshot ?? { fetchedAt: null, categories: [], products: [], variants: [], warnings: [] };
  res.json({ ...snap, events: store.events.slice(0, 200), status: statusObj() });
});

app.post('/api/refresh', async (req, res) => {
  if (state.refreshing) return res.status(409).json({ ok: false, reason: 'refreshing' });
  const wait = config.minManualRefreshSeconds * 1000 - (Date.now() - state.lastManualAt);
  if (wait > 0) return res.status(429).json({ ok: false, reason: 'too_soon', retryAfterMs: wait });
  state.lastManualAt = Date.now();
  refresh('manual');
  res.status(202).json({ ok: true });
});

// ---------- Physical branches ----------
const num = (v) => (v === undefined || v === '' || Number.isNaN(Number(v)) ? null : Number(v));
const validSku = (v) => typeof v === 'string' && /^[A-Za-z0-9._-]{3,40}$/.test(v);

/** The branch directory, stitched together from one lookup per seed city. */
app.get('/api/stores', async (req, res) => {
  try {
    const data = await directory.get({ refresh: req.query.refresh === '1' });
    res.json({ ...data, cities: config.stores.seedCities });
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

/** Which branches currently have one SKU (nearest first, iBox caps it at 25). */
app.get('/api/stores/availability', async (req, res) => {
  const { sku } = req.query;
  const lat = num(req.query.lat);
  const lng = num(req.query.lng);
  const range = req.query.range ? String(req.query.range) : '';
  if (!validSku(sku)) return res.status(400).json({ error: 'invalid sku' });
  if (lat == null || lng == null) return res.status(400).json({ error: 'lat and lng are required' });
  try {
    const { stores, fetchedAt, cached } = await availabilityFor(sku, lat, lng, range);
    res.json({ sku, lat, lng, range, fetchedAt, cached, stores, capped: stores.length >= 25 });
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

/** Which of the given SKUs one specific branch has in stock. */
app.post('/api/stores/branch-check', async (req, res) => {
  const storeId = num(req.body?.storeId);
  const skus = [...new Set((Array.isArray(req.body?.skus) ? req.body.skus : []).filter(validSku))];
  if (storeId == null) return res.status(400).json({ error: 'storeId is required' });
  if (!skus.length) return res.status(400).json({ error: 'skus is required' });
  if (skus.length > config.stores.maxBranchCheckSkus) {
    return res.status(413).json({ error: `at most ${config.stores.maxBranchCheckSkus} skus per request` });
  }
  try {
    const { stores } = await directory.get();
    const branch = stores.find((s) => s.id === storeId);
    if (!branch) return res.status(404).json({ error: 'unknown branch' });
    if (branch.lat == null || branch.lng == null) return res.status(422).json({ error: 'branch has no coordinates' });
    const errors = [];
    // asking from the branch's own doorstep puts it first in the nearest-25, so if it
    // stocks the SKU it is always in the answer
    const results = await mapLimit(skus, config.stores.lookupConcurrency, async (sku) => {
      try {
        const { stores: near } = await availabilityFor(sku, branch.lat, branch.lng);
        return [sku, near.some((s) => s.id === branch.id)];
      } catch (err) {
        errors.push(`${sku}: ${err.message}`);
        return [sku, null];
      }
    });
    res.json({
      branch,
      checkedAt: new Date().toISOString(),
      available: Object.fromEntries(results),
      errors,
    });
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

app.get('/api/stream', (req, res) => {
  res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
  res.flushHeaders();
  res.write(`event: hello\ndata: ${JSON.stringify(statusObj())}\n\n`);
  sseClients.add(res);
  const ping = setInterval(() => res.write(': ping\n\n'), 25000);
  req.on('close', () => {
    clearInterval(ping);
    sseClients.delete(res);
  });
});

// ---------- Frontend (output of `vite build`) ----------
if (fs.existsSync(config.distDir)) {
  app.use(
    express.static(config.distDir, {
      maxAge: '1h',
      index: 'index.html',
      // asset names are content-hashed, but index.html must never be cached or a rebuild
      // leaves browsers asking for files that no longer exist
      setHeaders: (res, path) => {
        if (path.endsWith('.html')) res.setHeader('Cache-Control', 'no-cache');
      },
    }),
  );
  app.use((req, res, next) => {
    if (req.method !== 'GET' || req.path.startsWith('/api/')) return next();
    res.sendFile(path.join(config.distDir, 'index.html'));
  });
}

app.use((req, res) => res.status(404).json({ error: 'not found' }));

app.listen(config.port, config.host, () => {
  console.log(`iBoxAvail server: http://${config.host}:${config.port}  (refresh every ${config.refreshMinutes} min)`);
});

// ---------- Scheduler ----------
function schedule() {
  const ms = config.refreshMinutes * 60 * 1000;
  state.nextRefreshAt = new Date(Date.now() + ms).toISOString();
  setTimeout(async () => {
    await refresh('scheduled');
    schedule();
  }, ms);
}

const stale = !store.snapshot || Date.now() - new Date(store.snapshot.fetchedAt).getTime() > config.refreshMinutes * 60 * 1000;
if (stale) refresh('startup');
schedule();
