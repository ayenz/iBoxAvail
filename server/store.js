import fs from 'node:fs/promises';
import path from 'node:path';

const MAX_EVENTS = 500;
const SCHEMA_VERSION = 3;

/** Keeps the latest snapshot + stock change history in memory and on disk (JSON). */
export class SnapshotStore {
  constructor(dir) {
    this.dir = dir;
    this.snapshotFile = path.join(dir, 'snapshot.json');
    this.eventsFile = path.join(dir, 'events.json');
    this.snapshot = null;
    this.events = [];
  }

  async load() {
    await fs.mkdir(this.dir, { recursive: true });
    this.snapshot = await readJson(this.snapshotFile, null);
    this.events = await readJson(this.eventsFile, []);
    if (this.snapshot && this.snapshot.version !== SCHEMA_VERSION) {
      // data shape changed: start over rather than diff against incompatible data
      this.snapshot = null;
      this.events = [];
    }
  }

  /** Store the latest collect result, diff it against the previous one, record events. */
  async commit(result) {
    const now = new Date().toISOString();
    const hadPrevious = Boolean(this.snapshot);
    const prev = new Map((this.snapshot?.variants ?? []).map((v) => [v.sku, v]));
    const events = [];

    for (const v of result.variants) {
      const p = prev.get(v.sku);
      if (!p) {
        v.firstSeenAt = now;
        v.lastChangedAt = hadPrevious ? now : null;
        if (hadPrevious) events.push(makeEvent('new', v, null, v.qty, now));
        continue;
      }
      let type = null;
      if (p.qty === 0 && v.qty > 0) type = 'restock';
      else if (p.qty > 0 && v.qty === 0) type = 'soldout';
      else if (v.qty > p.qty) type = 'up';
      else if (v.qty < p.qty) type = 'down';
      if (type) events.push(makeEvent(type, v, p.qty, v.qty, now));
      if (p.specialPrice != null && v.specialPrice != null && p.specialPrice !== v.specialPrice) {
        events.push(makeEvent('price', v, p.specialPrice, v.specialPrice, now));
      }
      v.firstSeenAt = p.firstSeenAt ?? now;
      v.lastChangedAt = type ? now : (p.lastChangedAt ?? null);
    }

    const seen = new Set(result.variants.map((v) => v.sku));
    for (const [sku, p] of prev) if (!seen.has(sku)) events.push(makeEvent('removed', p, p.qty, null, now));

    this.events = [...events, ...this.events].slice(0, MAX_EVENTS);
    this.snapshot = {
      version: SCHEMA_VERSION,
      fetchedAt: now,
      durationMs: result.durationMs,
      warnings: result.warnings,
      categories: result.categories,
      products: result.products,
      variants: result.variants,
    };
    await Promise.all([writeJson(this.snapshotFile, this.snapshot), writeJson(this.eventsFile, this.events)]);
    return events;
  }
}

function makeEvent(type, v, from, to, at) {
  return {
    id: `${at}-${v.sku}-${type}`,
    at,
    type,
    sku: v.sku,
    category: v.category,
    model: v.model,
    row: v.row,
    color: v.color,
    colorHex: v.colorHex ?? null,
    url: v.url,
    from,
    to,
  };
}

async function readJson(file, fallback) {
  try {
    return JSON.parse(await fs.readFile(file, 'utf8'));
  } catch {
    return fallback;
  }
}

async function writeJson(file, data) {
  const tmp = `${file}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(data));
  await fs.rename(tmp, file);
}
