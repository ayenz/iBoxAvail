<script setup>
import { computed } from 'vue';
import StockCell from './StockCell.vue';
import { rupiah } from '../utils/format';

const props = defineProps({
  model: Object,
  rowLabel: { type: String, default: 'Capacity' },
  watchlist: Object,
  now: Number,
  branchAt: { type: Function, default: null },
});
const emit = defineEmits(['toggle-watch', 'check-stores']);

const rows = computed(() => {
  const m = new Map();
  for (const v of props.model.filtered) if (!m.has(v.row)) m.set(v.row, v.rowRank);
  return [...m.entries()].sort((a, b) => a[1] - b[1]).map((e) => e[0]);
});
const cols = computed(() => {
  const m = new Map();
  for (const v of props.model.filtered)
    if (!m.has(v.color)) m.set(v.color, { name: v.color, hex: v.colorHex, hex2: v.colorHex2, rank: v.colorRank });
  return [...m.values()].sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name));
});
const cell = (row, color) => props.model.filtered.find((v) => v.row === row && v.color === color);
const readyCount = computed(() => props.model.variants.filter((v) => v.inStock).length);
const minPrice = computed(() => {
  const prices = props.model.variants.map((v) => v.specialPrice).filter(Boolean);
  return prices.length ? Math.min(...prices) : null;
});
</script>

<template>
  <article class="card overflow-hidden">
    <header class="flex items-center gap-3 border-b border-zinc-100 p-4 dark:border-zinc-800">
      <div class="flex size-14 shrink-0 items-center justify-center rounded-xl bg-zinc-50 dark:bg-zinc-800">
        <img v-if="model.image" :src="model.image" :alt="model.name" class="size-12 object-contain" loading="lazy" />
      </div>
      <div class="min-w-0 flex-1">
        <h2 class="truncate text-lg font-semibold">{{ model.name }}</h2>
        <p class="text-sm text-zinc-500">
          <span v-if="minPrice">From {{ rupiah(minPrice) }} · </span>
          <span :class="readyCount ? 'font-medium text-emerald-600 dark:text-emerald-400' : 'text-zinc-400'">
            {{ readyCount }}/{{ model.variants.length }} variants in stock
          </span>
        </p>
      </div>
      <a :href="model.url" target="_blank" rel="noopener" class="btn hidden text-xs sm:inline-flex">
        View on iBox
        <svg class="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4h6v6M20 4l-9 9M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5" /></svg>
      </a>
    </header>

    <div class="overflow-x-auto">
      <table class="w-full min-w-[420px] border-separate border-spacing-0 text-sm">
        <thead>
          <tr>
            <th class="sticky left-0 z-10 bg-white px-4 py-2 text-left text-xs font-medium text-zinc-500 dark:bg-zinc-900">{{ rowLabel }}</th>
            <th v-for="c in cols" :key="c.name" class="px-2 py-2 text-center text-xs font-medium text-zinc-600 dark:text-zinc-300">
              <span class="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span class="inline-flex -space-x-1">
                  <span class="swatch" :style="{ background: c.hex || '#ccc' }"></span>
                  <span v-if="c.hex2" class="swatch" :style="{ background: c.hex2 }"></span>
                </span>
                {{ c.name }}
              </span>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in rows" :key="row">
            <th class="sticky left-0 z-10 whitespace-nowrap border-t border-zinc-100 bg-white px-4 py-1 text-left text-[13px] font-medium dark:border-zinc-800 dark:bg-zinc-900">{{ row }}</th>
            <td v-for="c in cols" :key="c.name" class="border-t border-zinc-100 px-1 py-1 dark:border-zinc-800">
              <StockCell
                :variant="cell(row, c.name)"
                :watched="watchlist.has(cell(row, c.name)?.sku)"
                :now="now"
                :branch-state="branchAt ? branchAt(cell(row, c.name)?.sku) : undefined"
                @toggle-watch="emit('toggle-watch', $event)"
                @check-stores="emit('check-stores', $event)"
              />
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </article>
</template>
