<script setup>
import { computed } from 'vue';
import { rupiah, timeAgo, variantLabel } from '../utils/format';

const props = defineProps({ variant: Object, watched: Boolean, now: Number, branchState: { default: undefined } });
const emit = defineEmits(['toggle-watch', 'check-stores']);

const level = computed(() => {
  if (!props.variant) return 'none';
  if (!props.variant.inStock) return 'empty';
  return props.variant.qty <= 3 ? 'low' : 'ok';
});
const pill = {
  ok: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300',
  low: 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300',
  empty: 'bg-zinc-100 text-zinc-400 dark:bg-zinc-800 dark:text-zinc-500',
};
const tooltip = computed(() => {
  const v = props.variant;
  if (!v) return '';
  const lines = [variantLabel(v), `SKU ${v.sku}`, v.inStock ? `${v.qty} in stock` : 'Out of stock'];
  if (v.price && v.specialPrice && v.price > v.specialPrice) lines.push(`Regular price ${rupiah(v.price)}`);
  if (v.lastChangedAt) lines.push(`Changed ${timeAgo(v.lastChangedAt, props.now)}`);
  if (props.branchState === true) lines.push('In stock at the selected branch');
  if (props.branchState === false) lines.push('Not at the selected branch');
  return lines.join('\n');
});
</script>

<template>
  <div v-if="!variant" class="flex min-h-14 items-center justify-center text-zinc-300 dark:text-zinc-700">—</div>
  <div
    v-else
    class="group relative flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-1.5 transition"
    :class="variant.inStock ? 'hover:bg-emerald-50 dark:hover:bg-emerald-500/10' : 'hover:bg-zinc-50 dark:hover:bg-zinc-800/60'"
    :title="tooltip"
  >
    <a :href="variant.url" target="_blank" rel="noopener" class="absolute inset-0 rounded-lg" :aria-label="`Open ${variantLabel(variant)} on iBox`"></a>
    <span class="inline-flex items-center gap-1">
      <span
        v-if="branchState !== undefined"
        class="size-1.5 shrink-0 rounded-full"
        :class="branchState === true ? 'bg-sky-500' : branchState === false ? 'bg-zinc-300 dark:bg-zinc-700' : 'bg-amber-400'"
        :title="branchState === true ? 'In stock at the selected branch' : branchState === false ? 'Not at the selected branch' : 'Branch lookup failed'"
      ></span>
      <span class="rounded-md px-2 py-0.5 text-sm font-semibold tabular-nums" :class="pill[level]">
        {{ variant.inStock ? variant.qty : 'Sold out' }}
      </span>
    </span>
    <span class="text-[11px] tabular-nums" :class="variant.inStock ? 'text-zinc-500' : 'text-zinc-400 dark:text-zinc-600'">
      {{ rupiah(variant.specialPrice) }}
    </span>
    <button
      class="absolute right-0.5 top-0.5 z-10 rounded p-0.5 text-sm leading-none transition"
      :class="watched ? 'text-amber-400' : 'text-zinc-300 opacity-0 hover:text-amber-400 group-hover:opacity-100 pointer-coarse:opacity-70 dark:text-zinc-600'"
      :title="watched ? 'Stop watching' : 'Watch this variant (get notified on restock)'"
      @click.stop.prevent="emit('toggle-watch', variant.sku)"
    >
      {{ watched ? '★' : '☆' }}
    </button>
    <button
      class="absolute bottom-0.5 right-0.5 z-10 rounded p-0.5 leading-none text-zinc-300 opacity-0 transition hover:text-zinc-900 group-hover:opacity-100 pointer-coarse:opacity-70 dark:text-zinc-600 dark:hover:text-white"
      title="Which branches have this?"
      @click.stop.prevent="emit('check-stores', variant)"
    >
      <svg class="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" /><circle cx="12" cy="10" r="3" />
      </svg>
    </button>

  </div>
</template>
