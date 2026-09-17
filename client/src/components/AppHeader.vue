<script setup>
import { computed } from 'vue';
import { timeAgo, fmtDateTime, countdown } from '../utils/format';
import { useTheme } from '../composables/useTheme';

const props = defineProps({
  fetchedAt: String,
  status: Object,
  refreshing: Boolean,
  live: Boolean,
  error: String,
  now: Number,
});
const emit = defineEmits(['refresh']);
const { dark, toggle } = useTheme();

const dotClass = computed(() =>
  props.error
    ? 'bg-rose-500'
    : props.refreshing
      ? 'bg-amber-400 animate-pulse'
      : props.live
        ? 'bg-emerald-500'
        : 'bg-zinc-400',
);
const statusText = computed(() => {
  if (props.refreshing) return 'Fetching from iBox…';
  if (!props.fetchedAt) return 'No data yet';
  return `Updated ${timeAgo(props.fetchedAt, props.now)}`;
});
const nextIn = computed(() => (props.refreshing ? null : countdown(props.status?.nextRefreshAt, props.now)));
</script>

<template>
  <header class="sticky top-0 z-30 border-b border-zinc-200/80 bg-white/85 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/85">
    <div class="mx-auto flex max-w-7xl items-center gap-3 px-4 py-3 sm:px-6">
      <div class="flex size-9 shrink-0 items-center justify-center rounded-xl bg-zinc-900 text-lg font-bold text-white dark:bg-white dark:text-zinc-900">i</div>
      <div class="min-w-0">
        <h1 class="text-base font-semibold leading-tight">iBox Stock Watch</h1>
        <p class="truncate text-xs text-zinc-500">Live stock from ibox.co.id, every variant on one screen</p>
      </div>

      <div class="ml-auto flex items-center gap-2">
        <div class="hidden items-center gap-2 text-xs text-zinc-500 sm:flex" :title="fetchedAt ? `Fetched ${fmtDateTime(fetchedAt)}` : ''">
          <span class="size-2 rounded-full" :class="dotClass"></span>
          <span>{{ statusText }}</span>
          <span v-if="nextIn" class="text-zinc-400">· next in {{ nextIn }}</span>
        </div>
        <button class="btn" :disabled="refreshing" @click="emit('refresh')" title="Fetch the latest data now">
          <svg class="size-4" :class="{ 'animate-spin': refreshing }" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M21 12a9 9 0 1 1-2.64-6.36" />
            <path d="M21 3v6h-6" />
          </svg>
          <span class="hidden sm:inline">Refresh</span>
        </button>
        <button class="btn px-2" @click="toggle" :title="dark ? 'Switch to light mode' : 'Switch to dark mode'">
          <svg v-if="dark" class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4m11.4-11.4 1.4-1.4" /></svg>
          <svg v-else class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" /></svg>
        </button>
      </div>
    </div>
    <div v-if="fetchedAt || refreshing" class="flex items-center gap-2 px-4 pb-2 text-xs text-zinc-500 sm:hidden">
      <span class="size-2 rounded-full" :class="dotClass"></span>
      <span>{{ statusText }}</span>
    </div>
  </header>
</template>
