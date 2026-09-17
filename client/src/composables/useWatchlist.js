import { ref, computed } from 'vue';

const KEY = 'iboxavail:watchlist';

function read() {
  try {
    const v = JSON.parse(localStorage.getItem(KEY));
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

const skus = ref(new Set(read()));

export function useWatchlist() {
  const has = (sku) => skus.value.has(sku);
  function toggle(sku) {
    const next = new Set(skus.value);
    next.has(sku) ? next.delete(sku) : next.add(sku);
    skus.value = next;
    try {
      localStorage.setItem(KEY, JSON.stringify([...next]));
    } catch {}
    return next.has(sku);
  }
  const count = computed(() => skus.value.size);
  return { skus, has, toggle, count };
}
