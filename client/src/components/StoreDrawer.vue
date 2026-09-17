<script setup>
import { ref, watch, computed } from 'vue';
import { fetchAvailability } from '../api';
import { useLocation } from '../composables/useLocation';
import { useDirectory } from '../composables/useStores';
import { rupiah, variantLabel, timeAgo } from '../utils/format';

const props = defineProps({ variant: Object, now: Number });
const emit = defineEmits(['close']);

const { location, locating, locationError, setCity, useDeviceLocation } = useLocation();
const { cities, load: loadDirectory } = useDirectory();

const stores = ref([]);
const loading = ref(false);
const error = ref(null);
const fetchedAt = ref(null);
const capped = ref(false);

async function run() {
  if (!props.variant) return;
  loading.value = true;
  error.value = null;
  try {
    const res = await fetchAvailability({
      sku: props.variant.sku,
      lat: location.value.lat,
      lng: location.value.lng,
    });
    stores.value = res.stores;
    fetchedAt.value = res.fetchedAt;
    capped.value = res.capped;
  } catch (e) {
    error.value = e.message;
    stores.value = [];
  } finally {
    loading.value = false;
  }
}

watch(() => props.variant?.sku, (sku) => { if (sku) { loadDirectory(); run(); } }, { immediate: true });
watch(() => [location.value.lat, location.value.lng].join(), () => { if (props.variant) run(); });

const mapsUrl = (s) => `https://www.google.com/maps/search/?api=1&query=${s.lat},${s.lng}`;
const km = (d) => (d == null ? '' : d < 1 ? `${Math.round(d * 1000)} m` : `${d.toFixed(1)} km`);
const byCity = computed(() => {
  const m = new Map();
  for (const s of stores.value) {
    if (!m.has(s.city)) m.set(s.city, []);
    m.get(s.city).push(s);
  }
  return [...m.entries()];
});
</script>

<template>
  <div v-if="variant" class="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true">
    <div class="absolute inset-0 bg-black/30 backdrop-blur-[1px]" @click="emit('close')"></div>

    <aside class="relative flex h-full w-full max-w-[420px] flex-col bg-white shadow-2xl dark:bg-zinc-900">
      <header class="flex items-start gap-3 border-b border-zinc-200 p-4 dark:border-zinc-800">
        <div class="min-w-0 flex-1">
          <p class="text-xs font-medium uppercase tracking-wide text-zinc-500">In store</p>
          <h2 class="truncate text-base font-semibold">{{ variantLabel(variant) }}</h2>
          <p class="mt-0.5 text-xs text-zinc-500">
            SKU {{ variant.sku }} · {{ rupiah(variant.specialPrice) }} ·
            <span :class="variant.inStock ? 'text-emerald-600 dark:text-emerald-400' : ''">
              {{ variant.inStock ? `${variant.qty} online` : 'sold out online' }}
            </span>
          </p>
        </div>
        <button class="btn px-2" @click="emit('close')" aria-label="Close">✕</button>
      </header>

      <div class="border-b border-zinc-200 p-4 dark:border-zinc-800">
        <label class="mb-1.5 block text-xs font-medium text-zinc-500">Branches near</label>
        <div class="flex flex-wrap items-center gap-2">
          <select
            class="min-w-0 flex-1 rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-1.5 text-sm dark:border-zinc-700 dark:bg-zinc-800"
            :value="location.source === 'city' ? location.label : ''"
            @change="setCity(cities.find((c) => c.name === $event.target.value))"
          >
            <option v-if="location.source !== 'city'" value="">My location</option>
            <option v-for="c in cities" :key="c.name" :value="c.name">{{ c.name }}</option>
          </select>
          <button class="btn text-xs" :disabled="locating" @click="useDeviceLocation">
            {{ locating ? 'Locating…' : 'Use my location' }}
          </button>
        </div>
        <p v-if="locationError" class="mt-1.5 text-xs text-amber-600 dark:text-amber-400">{{ locationError }}</p>
      </div>

      <div class="min-h-0 flex-1 overflow-y-auto">
        <div v-if="loading" class="flex flex-col items-center gap-2 p-10 text-center text-sm text-zinc-500">
          <svg class="size-6 animate-spin text-zinc-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M21 12a9 9 0 1 1-2.64-6.36" /></svg>
          Asking iBox which branches have it…
        </div>

        <div v-else-if="error" class="m-4 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-200">
          <p class="font-medium">Could not check branches</p>
          <p class="text-xs opacity-80">{{ error }}</p>
          <button class="btn mt-2 text-xs" @click="run">Try again</button>
        </div>

        <div v-else-if="!stores.length" class="p-8 text-center text-sm text-zinc-500">
          <p class="font-medium text-zinc-700 dark:text-zinc-200">No branch near {{ location.label }} has this one.</p>
          <p class="mt-1 text-xs">iBox lists only branches that currently hold the item. Try another city.</p>
        </div>

        <template v-else>
          <p class="px-4 pt-3 text-xs text-zinc-500">
            {{ stores.length }} {{ stores.length === 1 ? 'branch has' : 'branches have' }} it, nearest first.
            <span v-if="capped">iBox stops at the 25 closest.</span>
          </p>
          <div v-for="[city, list] in byCity" :key="city" class="px-4 pb-1 pt-3">
            <p class="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-zinc-400">{{ city }}</p>
            <ul class="space-y-1.5">
              <li v-for="s in list" :key="s.id" class="rounded-xl border border-zinc-200 p-3 dark:border-zinc-800">
                <div class="flex items-start justify-between gap-2">
                  <p class="text-sm font-medium">{{ s.name }}</p>
                  <span class="shrink-0 rounded-md bg-emerald-100 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300">
                    {{ s.status || 'In stock' }}
                  </span>
                </div>
                <p v-if="s.address" class="mt-0.5 text-xs text-zinc-500">{{ s.address }}</p>
                <div class="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-500">
                  <span v-if="s.distanceKm != null" class="tabular-nums">{{ km(s.distanceKm) }} away</span>
                  <a v-if="s.lat && s.lng" :href="mapsUrl(s)" target="_blank" rel="noopener" class="font-medium underline">Map</a>
                  <a v-if="s.phone" :href="`tel:${s.phone}`" class="font-medium underline">{{ s.phone }}</a>
                </div>
              </li>
            </ul>
          </div>
        </template>
      </div>

      <footer class="flex items-center justify-between gap-2 border-t border-zinc-200 px-4 py-2.5 text-xs text-zinc-500 dark:border-zinc-800">
        <span>{{ fetchedAt ? `Checked ${timeAgo(fetchedAt, now)}` : 'Live from iBox' }}</span>
        <div class="flex items-center gap-2">
          <button class="btn text-xs" :disabled="loading" @click="run">Refresh</button>
          <a :href="variant.url" target="_blank" rel="noopener" class="btn text-xs">Open on iBox</a>
        </div>
      </footer>
    </aside>
  </div>
</template>
