<script setup>
import { computed, ref } from 'vue';

const props = defineProps({ filters: Object, options: Object, watchedCount: Number, branch: Object });
const emit = defineEmits(['pick-branch']);

const open = ref(false);

function toggleIn(arr, v) {
  const i = arr.indexOf(v);
  i >= 0 ? arr.splice(i, 1) : arr.push(v);
}
function facetSel(key) {
  if (!props.filters.facets[key]) props.filters.facets[key] = [];
  return props.filters.facets[key];
}
const facetCount = computed(() => Object.values(props.filters.facets).reduce((n, a) => n + a.length, 0));
const panelActive = computed(() => props.filters.models.length + facetCount.value);
const anyActive = computed(
  () => props.filters.q || panelActive.value || props.filters.readyOnly || props.filters.watchedOnly || props.filters.branchOnly,
);

function reset() {
  Object.assign(props.filters, { q: '', models: [], facets: {}, readyOnly: false, watchedOnly: false, branchOnly: false });
}
</script>

<template>
  <div class="card p-3 sm:p-4">
    <div class="flex flex-wrap items-center gap-2">
      <label class="relative min-w-[200px] flex-1">
        <svg class="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
        <input
          id="search"
          v-model="filters.q"
          type="search"
          placeholder="Search model, color, storage, SKU…"
          class="w-full rounded-lg border border-zinc-200 bg-zinc-50 py-2 pl-9 pr-9 text-sm outline-none transition focus:border-zinc-400 focus:bg-white dark:border-zinc-700 dark:bg-zinc-800 dark:focus:border-zinc-500 dark:focus:bg-zinc-800"
        />
        <kbd class="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 rounded border border-zinc-300 px-1.5 text-[10px] text-zinc-400 sm:block dark:border-zinc-600">/</kbd>
      </label>

      <button class="chip" :class="{ 'chip-on': filters.readyOnly }" @click="filters.readyOnly = !filters.readyOnly">
        <span class="size-1.5 rounded-full" :class="filters.readyOnly ? 'bg-emerald-400' : 'bg-emerald-500'"></span>
        In stock only
      </button>
      <button class="chip" :class="{ 'chip-on': filters.watchedOnly }" @click="filters.watchedOnly = !filters.watchedOnly" :disabled="!watchedCount">
        ★ Watching <span v-if="watchedCount" class="opacity-70">({{ watchedCount }})</span>
      </button>
      <button class="chip" :class="{ 'chip-on': !!branch }" @click="emit('pick-branch')" title="Check stock at one physical branch">
        <svg class="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" /><circle cx="12" cy="10" r="3" /></svg>
        {{ branch ? branch.name : 'Branch' }}
      </button>
      <button v-if="branch" class="chip" :class="{ 'chip-on': filters.branchOnly }" @click="filters.branchOnly = !filters.branchOnly">
        At this branch
      </button>
      <button class="chip" :class="{ 'chip-on': open || panelActive }" @click="open = !open" :aria-expanded="open">
        <svg class="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 5h18M6 12h12M10 19h4" /></svg>
        Filters
        <span v-if="panelActive" class="opacity-70">({{ panelActive }})</span>
        <svg class="size-3 transition-transform" :class="{ 'rotate-180': open }" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6" /></svg>
      </button>

      <div class="ml-auto flex rounded-lg border border-zinc-200 p-0.5 text-xs font-medium dark:border-zinc-700">
        <button
          v-for="v in [['matrix', 'Grid'], ['list', 'List']]"
          :key="v[0]"
          class="rounded-md px-3 py-1 transition"
          :class="filters.view === v[0] ? 'bg-zinc-900 text-white dark:bg-white dark:text-zinc-900' : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100'"
          @click="filters.view = v[0]"
        >
          {{ v[1] }}
        </button>
      </div>
      <button v-if="anyActive" class="btn text-xs" @click="reset">Reset</button>
    </div>

    <Transition
      enter-active-class="transition duration-150 ease-out"
      enter-from-class="-translate-y-1 opacity-0"
      leave-active-class="transition duration-100 ease-in"
      leave-to-class="-translate-y-1 opacity-0"
    >
      <div v-show="open" class="mt-3 space-y-2.5 border-t border-zinc-100 pt-3 dark:border-zinc-800">
        <div class="flex flex-wrap items-start gap-x-2 gap-y-1.5">
          <span class="w-20 shrink-0 pt-1 text-xs font-medium text-zinc-500">Model</span>
          <button
            v-for="m in options.models"
            :key="m.name"
            class="chip"
            :class="{ 'chip-on': filters.models.includes(m.name) }"
            @click="toggleIn(filters.models, m.name)"
          >
            {{ m.label }}
            <span class="tabular-nums opacity-60">{{ m.ready }}</span>
          </button>
        </div>
        <div v-for="f in options.facets" :key="f.key" class="flex flex-wrap items-start gap-x-2 gap-y-1.5">
          <span class="w-20 shrink-0 pt-1 text-xs font-medium text-zinc-500">{{ f.label }}</span>
          <button
            v-for="val in f.values"
            :key="val.value"
            class="chip"
            :class="{ 'chip-on': facetSel(f.key).includes(val.value) }"
            @click="toggleIn(facetSel(f.key), val.value)"
          >
            <span v-if="f.swatch" class="swatch" :style="{ background: val.hex || '#ccc' }"></span>
            {{ val.value }}
          </button>
        </div>
      </div>
    </Transition>
  </div>
</template>
