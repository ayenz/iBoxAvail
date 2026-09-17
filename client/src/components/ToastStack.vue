<script setup>
import { useToasts } from '../composables/useToasts';
const { toasts, dismiss } = useToasts();
const accent = { success: 'border-l-emerald-500', error: 'border-l-rose-500', info: 'border-l-sky-500', warn: 'border-l-amber-500' };
</script>

<template>
  <div class="pointer-events-none fixed bottom-4 right-4 z-50 flex w-[min(360px,calc(100vw-2rem))] flex-col gap-2">
    <TransitionGroup enter-active-class="transition duration-200" enter-from-class="translate-y-2 opacity-0" leave-active-class="transition duration-150" leave-to-class="opacity-0">
      <div
        v-for="t in toasts"
        :key="t.id"
        class="card pointer-events-auto flex items-start gap-3 border-l-4 p-3 text-sm shadow-lg"
        :class="accent[t.type] ?? accent.info"
      >
        <div class="min-w-0 flex-1">
          <p class="font-semibold">{{ t.title }}</p>
          <p v-if="t.body" class="text-zinc-600 dark:text-zinc-300">{{ t.body }}</p>
          <a v-if="t.url" :href="t.url" target="_blank" rel="noopener" class="mt-1 inline-block text-xs font-medium underline">Open on iBox</a>
        </div>
        <button class="text-zinc-400 hover:text-zinc-900 dark:hover:text-white" @click="dismiss(t.id)" aria-label="Dismiss">✕</button>
      </div>
    </TransitionGroup>
  </div>
</template>
