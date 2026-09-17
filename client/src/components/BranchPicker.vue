<script setup>
import { computed, ref, watch } from 'vue';
import { useDirectory } from '../composables/useStores';

const props = defineProps({ open: Boolean, selected: Object });
const emit = defineEmits(['select', 'close']);

const { stores, load, loadingDirectory, directoryError } = useDirectory();
const q = ref('');

watch(() => props.open, (v) => { if (v) load(); });

const groups = computed(() => {
  const term = q.value.trim().toLowerCase();
  const m = new Map();
  for (const s of stores.value) {
    if (term && !`${s.name} ${s.city} ${s.region} ${s.address}`.toLowerCase().includes(term)) continue;
    if (!m.has(s.city)) m.set(s.city, []);
    m.get(s.city).push(s);
  }
  return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]));
});
const total = computed(() => groups.value.reduce((n, g) => n + g[1].length, 0));
</script>

<template>
  <div v-if="open" class="fixed inset-0 z-50 flex items-start justify-center p-4 sm:p-10" role="dialog" aria-modal="true">
    <div class="absolute inset-0 bg-black/30 backdrop-blur-[1px]" @click="emit('close')"></div>
    <div class="card relative flex max-h-full w-full max-w-lg flex-col overflow-hidden shadow-2xl">
      <header class="flex items-center gap-3 border-b border-zinc-200 p-4 dark:border-zinc-800">
        <div class="min-w-0 flex-1">
          <h2 class="text-base font-semibold">Pick a branch</h2>
          <p class="text-xs text-zinc-500">Check which variants on screen that branch has in stock.</p>
        </div>
        <button class="btn px-2" @click="emit('close')" aria-label="Close">✕</button>
      </header>

      <div class="border-b border-zinc-200 p-3 dark:border-zinc-800">
        <input
          v-model="q"
          type="search"
          placeholder="Search branch, mall or city…"
          class="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm outline-none focus:border-zinc-400 dark:border-zinc-700 dark:bg-zinc-800"
        />
      </div>

      <div class="min-h-0 flex-1 overflow-y-auto p-3">
        <p v-if="loadingDirectory" class="p-6 text-center text-sm text-zinc-500">Loading branches…</p>
        <p v-else-if="directoryError" class="p-6 text-center text-sm text-rose-600">{{ directoryError }}</p>
        <p v-else-if="!total" class="p-6 text-center text-sm text-zinc-500">No branch matches “{{ q }}”.</p>
        <div v-for="[city, list] in groups" :key="city" class="mb-3">
          <p class="mb-1 px-1 text-[11px] font-semibold uppercase tracking-wide text-zinc-400">{{ city }}</p>
          <ul class="space-y-1">
            <li v-for="s in list" :key="s.id">
              <button
                class="w-full rounded-lg border p-2.5 text-left transition"
                :class="selected?.id === s.id ? 'border-zinc-900 bg-zinc-900 text-white dark:border-white dark:bg-white dark:text-zinc-900' : 'border-zinc-200 hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-800'"
                @click="emit('select', s)"
              >
                <p class="text-sm font-medium">{{ s.name }}</p>
                <p class="truncate text-xs" :class="selected?.id === s.id ? 'opacity-70' : 'text-zinc-500'">{{ s.address || s.region }}</p>
              </button>
            </li>
          </ul>
        </div>
      </div>

      <footer v-if="selected" class="flex items-center justify-between gap-2 border-t border-zinc-200 px-4 py-2.5 dark:border-zinc-800">
        <span class="truncate text-xs text-zinc-500">Selected: {{ selected.name }}</span>
        <button class="btn text-xs" @click="emit('select', null)">Clear</button>
      </footer>
    </div>
  </div>
</template>
