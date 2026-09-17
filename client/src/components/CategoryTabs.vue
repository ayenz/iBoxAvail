<script setup>
defineProps({ categories: Array });
const model = defineModel({ type: String });
</script>

<template>
  <nav class="flex gap-1 overflow-x-auto rounded-xl border border-zinc-200 bg-white p-1 dark:border-zinc-800 dark:bg-zinc-900" aria-label="Category">
    <button
      v-for="c in categories"
      :key="c.key"
      class="flex shrink-0 items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition"
      :class="model === c.key ? 'bg-zinc-900 text-white shadow-sm dark:bg-white dark:text-zinc-900' : 'text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800'"
      @click="model = c.key"
    >
      {{ c.name }}
      <span class="rounded-full px-1.5 py-0.5 text-[11px] tabular-nums" :class="model === c.key ? 'bg-white/20 dark:bg-zinc-900/10' : 'bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400'">
        {{ c.ready }}/{{ c.total }}
      </span>
    </button>
  </nav>
</template>
