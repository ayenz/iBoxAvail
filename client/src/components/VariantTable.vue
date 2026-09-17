<script setup>
import { computed, reactive } from 'vue';
import { rupiah, timeAgo, compareValues } from '../utils/format';

const props = defineProps({
  variants: Array,
  facets: { type: Array, default: () => [] },
  watchlist: Object,
  now: Number,
  branchAt: { type: Function, default: null },
});
const emit = defineEmits(['toggle-watch', 'check-stores']);

const cols = computed(() => [
  { key: 'model', label: 'Model' },
  ...props.facets.map((f) => ({ key: `facet:${f.key}`, label: f.label, facet: f.key })),
  { key: 'qty', label: 'Stock', right: true },
  { key: 'specialPrice', label: 'Price', right: true },
  { key: 'lastChangedAt', label: 'Changed' },
  { key: 'sku', label: 'SKU' },
]);
const sort = reactive({ key: null, dir: 1 });
function setSort(k) {
  if (sort.key === k) sort.dir = -sort.dir;
  else {
    sort.key = k;
    sort.dir = k === 'qty' || k === 'lastChangedAt' ? -1 : 1;
  }
}
const get = (v, key) => (key.startsWith('facet:') ? v.facets?.[key.slice(6)] : v[key]);
const cmp = (a, b) => (a == null) - (b == null) || (typeof a === 'number' ? a - b : compareValues(a, b));
const sorted = computed(() => {
  if (!sort.key) return props.variants;
  const k = sort.key;
  return [...props.variants].sort((a, b) => cmp(get(a, k), get(b, k)) * sort.dir);
});
const pill = (v) =>
  !v.inStock
    ? 'bg-zinc-100 text-zinc-400 dark:bg-zinc-800 dark:text-zinc-500'
    : v.qty <= 3
      ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300'
      : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300';
</script>

<template>
  <div class="card overflow-x-auto">
    <table class="w-full min-w-[720px] text-sm">
      <thead class="bg-zinc-50 text-xs text-zinc-500 dark:bg-zinc-800/60">
        <tr>
          <th class="w-8 px-3 py-2"></th>
          <th
            v-for="c in cols"
            :key="c.key"
            class="cursor-pointer select-none whitespace-nowrap px-3 py-2 font-medium hover:text-zinc-900 dark:hover:text-zinc-100"
            :class="c.right ? 'text-right' : 'text-left'"
            @click="setSort(c.key)"
          >
            {{ c.label }}
            <span v-if="sort.key === c.key" class="text-zinc-400">{{ sort.dir > 0 ? '↑' : '↓' }}</span>
          </th>
          <th class="w-8"></th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="v in sorted"
          :key="v.sku"
          class="border-t border-zinc-100 transition hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-800/40"
          :class="{ 'opacity-60': !v.inStock }"
        >
          <td class="px-3 py-1.5 text-center">
            <button
              class="text-base leading-none"
              :class="watchlist.has(v.sku) ? 'text-amber-400' : 'text-zinc-300 hover:text-amber-400 dark:text-zinc-600'"
              @click="emit('toggle-watch', v.sku)"
              :title="watchlist.has(v.sku) ? 'Stop watching' : 'Watch this variant'"
            >
              {{ watchlist.has(v.sku) ? '★' : '☆' }}
            </button>
          </td>
          <td class="whitespace-nowrap px-3 py-1.5 font-medium">{{ v.model }}</td>
          <td v-for="f in facets" :key="f.key" class="whitespace-nowrap px-3 py-1.5">
            <span v-if="f.swatch" class="inline-flex items-center gap-1.5"
              ><span class="swatch" :style="{ background: v.facetHex?.[f.key] || '#ccc' }"></span>{{ v.facets?.[f.key] }}</span
            >
            <template v-else>{{ v.facets?.[f.key] }}</template>
          </td>
          <td class="whitespace-nowrap px-3 py-1.5 text-right">
            <span
              v-if="branchAt && branchAt(v.sku) !== undefined"
              class="mr-1.5 inline-block size-1.5 rounded-full align-middle"
              :class="branchAt(v.sku) === true ? 'bg-sky-500' : branchAt(v.sku) === false ? 'bg-zinc-300 dark:bg-zinc-700' : 'bg-amber-400'"
              :title="branchAt(v.sku) === true ? 'In stock at the selected branch' : 'Not at the selected branch'"
            ></span>
            <span class="rounded-md px-2 py-0.5 text-xs font-semibold tabular-nums" :class="pill(v)">{{ v.inStock ? v.qty : 'Sold out' }}</span>
          </td>
          <td class="whitespace-nowrap px-3 py-1.5 text-right tabular-nums">
            {{ rupiah(v.specialPrice) }}
            <span v-if="v.price && v.specialPrice && v.price > v.specialPrice" class="ml-1 text-xs text-zinc-400 line-through">{{ rupiah(v.price) }}</span>
          </td>
          <td class="whitespace-nowrap px-3 py-1.5 text-xs text-zinc-500">{{ v.lastChangedAt ? timeAgo(v.lastChangedAt, now) : '—' }}</td>
          <td class="whitespace-nowrap px-3 py-1.5 font-mono text-xs text-zinc-500">{{ v.sku }}</td>
          <td class="whitespace-nowrap px-3 py-1.5">
            <button class="mr-2 align-middle text-zinc-400 hover:text-zinc-900 dark:hover:text-white" title="Which branches have this?" @click="emit('check-stores', v)">
              <svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" /><circle cx="12" cy="10" r="3" /></svg>
            </button>
            <a :href="v.url" target="_blank" rel="noopener" class="align-middle text-zinc-400 hover:text-zinc-900 dark:hover:text-white" title="Open on iBox">
              <svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4h6v6M20 4l-9 9M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5" /></svg>
            </a>
          </td>
        </tr>
      </tbody>
    </table>
    <p v-if="!variants.length" class="p-8 text-center text-sm text-zinc-500">No variants match your filters.</p>
  </div>
</template>
