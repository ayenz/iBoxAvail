// when the app is served under a sub-path, every call has to carry it too
const BASE = import.meta.env.BASE_URL || '/';
const url_ = (p) => `${BASE}${p.replace(/^\//, '')}`;

async function json(url, opts) {
  const res = await fetch(url, opts);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(body.reason || body.error || `HTTP ${res.status}`);
    err.status = res.status;
    err.body = body;
    throw err;
  }
  return body;
}

export const fetchSnapshot = () => json(url_('/api/snapshot'));
export const fetchStores = () => json(url_('/api/stores'));
export const fetchAvailability = ({ sku, lat, lng, range = '' }) =>
  json(url_(`/api/stores/availability?${new URLSearchParams({ sku, lat, lng, range })}`));
export const checkBranch = ({ storeId, skus }) =>
  json(url_('/api/stores/branch-check'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ storeId, skus }),
  });
export const fetchStatus = () => json(url_('/api/status'));
export const triggerRefresh = () => json(url_('/api/refresh'), { method: 'POST' });

/** Buka koneksi SSE ke server. handlers: { open, error, hello, 'refresh:start', snapshot, 'refresh:error' } */
export function openStream(handlers) {
  const es = new EventSource(url_('/api/stream'));
  for (const [name, fn] of Object.entries(handlers)) {
    if (name === 'open') es.onopen = () => fn();
    else if (name === 'error') es.onerror = (e) => fn(e);
    else
      es.addEventListener(name, (e) => {
        let data = null;
        try {
          data = JSON.parse(e.data);
        } catch {}
        fn(data);
      });
  }
  return () => es.close();
}
