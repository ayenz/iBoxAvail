<script setup>
defineProps({ stats: Object });
</script>

<template>
  <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
    <div class="card p-4">
      <p class="text-xs font-medium uppercase tracking-wide text-zinc-500">In stock</p>
      <p class="mt-1 text-2xl font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
        {{ stats.ready }}<span class="text-base font-normal text-zinc-400"> / {{ stats.total }} variants</span>
      </p>
    </div>
    <div class="card p-4">
      <p class="text-xs font-medium uppercase tracking-wide text-zinc-500">Models with stock</p>
      <p class="mt-1 text-2xl font-semibold tabular-nums">
        {{ stats.modelsReady }}<span class="text-base font-normal text-zinc-400"> / {{ stats.modelsTotal }}</span>
      </p>
    </div>
    <div class="card p-4">
      <p class="text-xs font-medium uppercase tracking-wide text-zinc-500">Changes (24h)</p>
      <p class="mt-1 text-2xl font-semibold tabular-nums">{{ stats.changes24h }}</p>
    </div>
    <div class="card p-4">
      <p class="text-xs font-medium uppercase tracking-wide text-zinc-500">Watching</p>
      <p class="mt-1 text-2xl font-semibold tabular-nums">
        {{ stats.watched }}
        <span v-if="stats.watchedReady" class="text-base font-normal text-emerald-600 dark:text-emerald-400">· {{ stats.watchedReady }} in stock</span>
      </p>
    </div>
  </div>
</template>
