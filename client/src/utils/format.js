const idr = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 });
const dt = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Jakarta' });

export const rupiah = (n) => (n == null || Number.isNaN(n) ? '—' : idr.format(n).replace(/ /g, ' '));

export function timeAgo(iso, now = Date.now()) {
  if (!iso) return '—';
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 45) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return `${d} d ago`;
}

export function countdown(iso, now = Date.now()) {
  if (!iso) return null;
  const s = Math.max(0, Math.round((new Date(iso).getTime() - now) / 1000));
  if (s < 60) return `${s}s`;
  return `${Math.ceil(s / 60)} min`;
}

export const fmtDateTime = (iso) => (iso ? `${dt.format(new Date(iso))} WIB` : '—');

/** "256 GB" -> 256, "1 TB" -> 1024, anything else -> null */
export function sizeGb(label = '') {
  const m = /([\d.,]+)\s*(tb|gb)/i.exec(label);
  if (!m) return null;
  const n = parseFloat(m[1].replace(',', '.'));
  return m[2].toLowerCase() === 'tb' ? n * 1024 : n;
}

/** sort helper: numeric for sizes, alphabetical otherwise */
export function compareValues(a, b) {
  const ga = sizeGb(a);
  const gb = sizeGb(b);
  if (ga != null && gb != null) return ga - gb;
  return String(a).localeCompare(String(b), undefined, { numeric: true });
}

export const variantLabel = (v) => [v.model, v.row, v.color].filter(Boolean).join(' · ');
