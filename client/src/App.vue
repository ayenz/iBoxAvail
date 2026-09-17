<script setup>
import { computed, onMounted, onUnmounted, reactive, ref, watch } from 'vue';
import { useSnapshot } from './composables/useSnapshot';
import { useWatchlist } from './composables/useWatchlist';
import { useToasts } from './composables/useToasts';
import { useBranch } from './composables/useStores';
import { timeAgo, compareValues, variantLabel } from './utils/format';
import AppHeader from './components/AppHeader.vue';
import CategoryTabs from './components/CategoryTabs.vue';
import StatTiles from './components/StatTiles.vue';
import FilterBar from './components/FilterBar.vue';
import ModelMatrix from './components/ModelMatrix.vue';
import VariantTable from './components/VariantTable.vue';
import ChangesPanel from './components/ChangesPanel.vue';
import ToastStack from './components/ToastStack.vue';
import StoreDrawer from './components/StoreDrawer.vue';
import BranchPicker from './components/BranchPicker.vue';

const watchlist = useWatchlist();
const toasts = useToasts();
const {
  branch,
  setBranch,
  check: runBranchCheck,
  checking: branchChecking,
  checkError: branchError,
  checkedAt: branchCheckedAt,
  at: branchAt,
  counts: branchCounts,
  truncated: branchTruncated,
} = useBranch();

// which variant the "branches that have this" drawer is showing
const storeVariant = ref(null);
const branchPickerOpen = ref(false);
const { snapshot, status, loading, error, refreshing, live, now, refresh } = useSnapshot({ onNewSnapshot });

// ---------- restock notifications for watched variants ----------
function onNewSnapshot(next, prev) {
  const before = new Map(prev.variants.map((v) => [v.sku, v.qty]));
  const restocked = next.variants.filter((v) => watchlist.has(v.sku) && v.qty > 0 && (before.get(v.sku) ?? 0) === 0);
  for (const v of restocked) {
    const title = `Restocked: ${variantLabel(v)}`;
    toasts.push({ type: 'success', title, body: `${v.qty} in stock now at iBox`, url: v.url, timeout: 20000 });
    if ('Notification' in window && Notification.permission === 'granted') {
      const n = new Notification(title, { body: `${v.qty} in stock · click to open iBox` });
      n.onclick = () => window.open(v.url, '_blank');
    }
  }
}

function toggleWatch(sku) {
  const added = watchlist.toggle(sku);
  if (added && 'Notification' in window && Notification.permission === 'default') Notification.requestPermission();
}

async function doRefresh() {
  const r = await refresh();
  if (r && !r.ok) toasts.push({ type: 'warn', title: 'Refresh postponed', body: r.message });
}

// ---------- categories ----------
const allVariants = computed(() => snapshot.value?.variants ?? []);
const allEvents = computed(() => snapshot.value?.events ?? []);
const categories = computed(() =>
  (snapshot.value?.categories ?? []).map((c) => {
    const vs = allVariants.value.filter((v) => v.category === c.key);
    return { ...c, total: vs.length, ready: vs.filter((v) => v.inStock).length };
  }),
);
const categoryKey = ref(localStorage.getItem('iboxavail:category') || '');
const category = computed(() => categories.value.find((c) => c.key === categoryKey.value) ?? categories.value[0] ?? null);
watch(category, (c) => {
  if (c && c.key !== categoryKey.value) categoryKey.value = c.key;
});
watch(categoryKey, (k, old) => {
  localStorage.setItem('iboxavail:category', k);
  if (old) Object.assign(filters, { q: '', models: [], facets: {} });
});

const variants = computed(() => allVariants.value.filter((v) => v.category === category.value?.key));
const events = computed(() => allEvents.value.filter((e) => e.category === category.value?.key));
const facetDefs = computed(() => category.value?.facets ?? []);
const productByName = computed(() => new Map((snapshot.value?.products ?? []).map((p) => [p.name, p])));

// ---------- filters ----------
const filters = reactive({
  q: '',
  models: [],
  facets: {},
  readyOnly: false,
  watchedOnly: false,
  branchOnly: false,
  view: localStorage.getItem('iboxavail:view') || 'matrix',
});
watch(
  () => filters.view,
  (v) => localStorage.setItem('iboxavail:view', v),
);
const facetSel = (key) => filters.facets[key] ?? [];

const modelList = computed(() => {
  const map = new Map();
  for (const v of variants.value) {
    let m = map.get(v.model);
    if (!m) {
      const p = productByName.value.get(v.productName);
      m = { name: v.model, series: v.series, seriesRank: v.seriesRank, modelRank: v.modelRank, url: p?.url ?? v.url, image: v.image ?? p?.thumbnail ?? null, variants: [] };
      map.set(v.model, m);
    }
    m.variants.push(v);
  }
  return [...map.values()].sort((a, b) => a.seriesRank - b.seriesRank || a.modelRank - b.modelRank || a.name.localeCompare(b.name));
});

function matchesFacets(v, except = null) {
  for (const f of facetDefs.value) {
    if (f.key === except) continue;
    const sel = facetSel(f.key);
    if (sel.length && !sel.includes(v.facets?.[f.key])) return false;
  }
  return true;
}
/** every filter except the branch one, so the branch check itself never feeds back into it */
function matchesBase(v) {
  const q = filters.q.trim().toLowerCase();
  return (
    (!filters.models.length || filters.models.includes(v.model)) &&
    matchesFacets(v) &&
    (!filters.readyOnly || v.inStock) &&
    (!filters.watchedOnly || watchlist.has(v.sku)) &&
    (!q || `${v.model} ${v.row} ${Object.values(v.facets ?? {}).join(' ')} ${v.sku}`.toLowerCase().includes(q))
  );
}
function matches(v) {
  return matchesBase(v) && (!filters.branchOnly || branchAt(v.sku) === true);
}
const baseVariants = computed(() => variants.value.filter(matchesBase));
const filteredVariants = computed(() => variants.value.filter(matches));

// ---------- branch availability ----------
let branchTimer;
watch(
  [branch, baseVariants],
  () => {
    clearTimeout(branchTimer);
    if (!branch.value) return;
    const skus = baseVariants.value.map((v) => v.sku);
    if (!skus.length) return;
    branchTimer = setTimeout(() => runBranchCheck(skus), 500);
  },
  { immediate: true },
);
function chooseBranch(b) {
  setBranch(b);
  branchPickerOpen.value = false;
  if (!b) filters.branchOnly = false;
}
const filteredModels = computed(() =>
  modelList.value.map((m) => ({ ...m, filtered: m.variants.filter(matches) })).filter((m) => m.filtered.length),
);

// chip options: each facet only lists values still reachable with the other selections
const options = computed(() => {
  const prefix = category.value?.modelPrefix;
  const models = modelList.value.map((m) => {
    const short = prefix && m.name.startsWith(`${prefix} `) ? m.name.slice(prefix.length + 1) : m.name;
    return { name: m.name, label: short || m.name, ready: m.variants.filter((v) => v.inStock).length };
  });
  const inModels = (v) => !filters.models.length || filters.models.includes(v.model);
  const facets = facetDefs.value
    .map((f) => {
      const seen = new Map();
      for (const v of variants.value) {
        if (!inModels(v) || !matchesFacets(v, f.key)) continue;
        const val = v.facets?.[f.key];
        if (val && !seen.has(val)) seen.set(val, { value: val, hex: f.swatch ? (v.facetHex?.[f.key] ?? null) : null });
      }
      return { ...f, values: [...seen.values()].sort((a, b) => compareValues(a.value, b.value)) };
    })
    // a dimension that does not apply here (iPad glass outside the Pro line) gets no row
    .filter((f) => f.values.length);
  return { models, facets };
});

const stats = computed(() => {
  const dayAgo = now.value - 24 * 3600 * 1000;
  const watched = variants.value.filter((v) => watchlist.has(v.sku));
  return {
    ready: variants.value.filter((v) => v.inStock).length,
    total: variants.value.length,
    modelsReady: modelList.value.filter((m) => m.variants.some((v) => v.inStock)).length,
    modelsTotal: modelList.value.length,
    changes24h: events.value.filter((e) => new Date(e.at).getTime() > dayAgo).length,
    watched: watched.length,
    watchedReady: watched.filter((v) => v.inStock).length,
  };
});

const firstLoad = computed(() => loading.value || (!snapshot.value?.fetchedAt && refreshing.value));
const noData = computed(() => !loading.value && !snapshot.value?.fetchedAt && !refreshing.value);

// "/" focuses the search box
function onKey(e) {
  if (e.key === '/' && !['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) {
    e.preventDefault();
    document.getElementById('search')?.focus();
  }
}
onMounted(() => window.addEventListener('keydown', onKey));
onUnmounted(() => window.removeEventListener('keydown', onKey));
</script>

<template>
  <div class="flex min-h-screen flex-col">
    <AppHeader :fetched-at="snapshot?.fetchedAt" :status="status" :refreshing="refreshing" :live="live" :error="error" :now="now" @refresh="doRefresh" />

    <main class="mx-auto w-full max-w-7xl flex-1 space-y-4 px-4 py-5 sm:px-6">
      <div v-if="error && snapshot?.fetchedAt" class="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-200">
        <span class="mt-0.5">⚠️</span>
        <div>
          <p class="font-medium">Last refresh failed: {{ error }}</p>
          <p class="text-xs opacity-80">Showing data from {{ timeAgo(snapshot.fetchedAt, now) }}. Will retry automatically.</p>
        </div>
      </div>

      <template v-if="firstLoad">
        <div class="card flex flex-col items-center gap-3 p-12 text-center">
          <svg class="size-8 animate-spin text-zinc-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M21 12a9 9 0 1 1-2.64-6.36" /></svg>
          <p class="font-medium">Fetching data from iBox for the first time…</p>
          <p class="text-sm text-zinc-500">This usually takes 5–15 seconds.</p>
        </div>
      </template>

      <template v-else-if="noData">
        <div class="card flex flex-col items-center gap-3 p-12 text-center">
          <p class="font-medium">No data yet.</p>
          <p class="max-w-md text-sm text-zinc-500">{{ error || 'The server has not fetched anything from iBox yet.' }}</p>
          <button class="btn btn-primary" @click="doRefresh">Fetch now</button>
        </div>
      </template>

      <template v-else>
        <CategoryTabs v-model="categoryKey" :categories="categories" />
        <StatTiles :stats="stats" />
        <FilterBar
          :filters="filters"
          :options="options"
          :watched-count="watchlist.count.value"
          :branch="branch"
          @pick-branch="branchPickerOpen = true"
        />

        <section
          v-if="branch"
          class="card flex flex-wrap items-center gap-x-4 gap-y-2 border-l-4 border-l-sky-500 p-4"
        >
          <div class="min-w-0 flex-1">
            <p class="text-sm font-semibold">{{ branch.name }}</p>
            <p class="truncate text-xs text-zinc-500">{{ branch.address || branch.region }} · {{ branch.city }}</p>
          </div>
          <p v-if="branchChecking" class="text-sm text-zinc-500">Checking {{ baseVariants.length }} variants at this branch…</p>
          <p v-else-if="branchCounts.total" class="text-sm">
            <span class="font-semibold text-sky-600 dark:text-sky-400">{{ branchCounts.yes }}</span>
            of {{ branchCounts.total }} checked variants in stock here
            <span class="text-zinc-500">· {{ timeAgo(branchCheckedAt, now) }}</span>
          </p>
          <p v-else class="text-sm text-zinc-500">No variants checked yet.</p>
          <div class="flex items-center gap-2">
            <button class="btn text-xs" @click="branchPickerOpen = true">Change</button>
            <button class="btn text-xs" @click="chooseBranch(null)">Clear</button>
          </div>
          <p v-if="branchTruncated" class="w-full text-xs text-amber-600 dark:text-amber-400">
            Only the first {{ branchCounts.total }} variants were checked, {{ branchTruncated }} more were skipped. Narrow the filters to cover them.
          </p>
          <p v-if="branchError" class="w-full text-xs text-rose-600 dark:text-rose-400">{{ branchError }}</p>
        </section>

        <div class="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
          <!-- min-w-0: let the wide tables scroll inside their own card instead of the whole page -->
          <section class="min-w-0 space-y-4">
            <template v-if="filters.view === 'matrix'">
              <ModelMatrix
                v-for="m in filteredModels"
                :key="m.name"
                :model="m"
                :row-label="category?.rowLabel"
                :watchlist="watchlist"
                :now="now"
                :branch-at="branch ? branchAt : null"
                @toggle-watch="toggleWatch"
                @check-stores="storeVariant = $event"
              />
              <div v-if="!filteredModels.length" class="card p-10 text-center text-sm text-zinc-500">No variants match your filters.</div>
            </template>
            <VariantTable
              v-else
              :variants="filteredVariants"
              :facets="facetDefs"
              :watchlist="watchlist"
              :now="now"
              :branch-at="branch ? branchAt : null"
              @toggle-watch="toggleWatch"
              @check-stores="storeVariant = $event"
            />
          </section>
          <aside class="min-w-0 lg:sticky lg:top-20">
            <ChangesPanel :events="events" :now="now" :watchlist="watchlist" />
          </aside>
        </div>
      </template>
    </main>

    <footer class="mx-auto w-full max-w-7xl px-4 py-6 text-xs text-zinc-400 sm:px-6">
      Data comes from the ibox.co.id catalog API. The numbers are online (warehouse) stock; branch availability is looked up live from
      iBox's own store endpoint and only says whether a branch holds the item, not how many. Not affiliated with iBox / Erajaya.
    </footer>

    <StoreDrawer :variant="storeVariant" :now="now" @close="storeVariant = null" />
    <BranchPicker :open="branchPickerOpen" :selected="branch" @select="chooseBranch" @close="branchPickerOpen = false" />
    <ToastStack />
  </div>
</template>
