<script setup>
import { computed } from 'vue';
import { timeAgo, rupiah } from '../utils/format';

const props = defineProps({ events: Array, now: Number, watchlist: Object, limit: { type: Number, default: 40 } });

const META = {
  restock: { label: 'Restocked', cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300' },
  soldout: { label: 'Sold out', cls: 'bg-rose-100 text-rose-800 dark:bg-rose-500/15 dark:text-rose-300' },
  up: { label: 'Increased', cls: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400' },
  down: { label: 'Decreased', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300' },
  price: { label: 'Price', cls: 'bg-sky-100 text-sky-800 dark:bg-sky-500/15 dark:text-sky-300' },
  new: { label: 'New', cls: 'bg-violet-100 text-violet-800 dark:bg-violet-500/15 dark:text-violet-300' },
  removed: { label: 'Removed', cls: 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400' },
};
const shown = computed(() => (props.events ?? []).slice(0, props.limit));
const detail = (e) => (e.type === 'price' ? `${rupiah(e.from)} → ${rupiah(e.to)}` : `${e.from ?? '–'} → ${e.to ?? '–'}`);
</script>

<template>
  <section class="card">
    <header class="flex items-center justify-between border-b border-zinc-100 px-4 py-3 dark:border-zinc-800">
      <h2 class="text-sm font-semibold">Recent changes</h2>
      <span class="text-xs text-zinc-400">{{ events?.length ?? 0 }} recorded</span>
    </header>
    <ul v-if="shown.length" class="max-h-[70vh] divide-y divide-zinc-100 overflow-y-auto dark:divide-zinc-800">
      <li v-for="e in shown" :key="e.id" class="flex items-start gap-3 px-4 py-2.5 text-sm">
        <span class="mt-0.5 shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-semibold" :class="META[e.type]?.cls">{{ META[e.type]?.label ?? e.type }}</span>
        <div class="min-w-0 flex-1">
          <a :href="e.url" target="_blank" rel="noopener" class="block truncate font-medium hover:underline" :title="`${e.model} · ${e.row} · ${e.color}`">
            <span v-if="watchlist?.has(e.sku)" class="text-amber-400">★ </span>{{ e.model }}
            <span class="text-zinc-500">{{ e.row }}</span>
            <span class="inline-flex items-center gap-1 text-zinc-500"><span class="swatch" :style="{ background: e.colorHex || '#ccc' }"></span>{{ e.color }}</span>
          </a>
          <p class="text-xs tabular-nums text-zinc-500">{{ detail(e) }} · {{ timeAgo(e.at, now) }}</p>
        </div>
      </li>
    </ul>
    <p v-else class="p-6 text-center text-sm text-zinc-500">No changes recorded yet. Stock movements will show up here after the next refresh.</p>
  </section>
</template>
