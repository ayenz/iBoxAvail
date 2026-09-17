import { ref, onMounted, onUnmounted } from 'vue';
import { fetchSnapshot, fetchStatus, triggerRefresh, openStream } from '../api';

export function useSnapshot({ onNewSnapshot } = {}) {
  const snapshot = ref(null);
  const status = ref(null);
  const loading = ref(true);
  const error = ref(null);
  const refreshing = ref(false);
  const live = ref(false);
  const now = ref(Date.now());

  let closeStream, tick, poll;

  async function load() {
    try {
      const data = await fetchSnapshot();
      const prev = snapshot.value;
      snapshot.value = data;
      status.value = data.status;
      refreshing.value = Boolean(data.status?.refreshing);
      error.value = data.status?.lastError?.message ?? null;
      if (prev?.fetchedAt && data.fetchedAt !== prev.fetchedAt) onNewSnapshot?.(data, prev);
    } catch (e) {
      error.value = `Cannot reach the server: ${e.message}`;
    } finally {
      loading.value = false;
    }
  }

  async function refresh() {
    try {
      refreshing.value = true;
      await triggerRefresh();
    } catch (e) {
      refreshing.value = false;
      if (e.status === 429) {
        const s = Math.ceil((e.body?.retryAfterMs ?? 0) / 1000);
        return { ok: false, message: `Wait ${s}s before refreshing again.` };
      }
      if (e.status === 409) return { ok: false, message: 'A refresh is already running.' };
      return { ok: false, message: e.message };
    }
    return { ok: true };
  }

  onMounted(() => {
    load();
    closeStream = openStream({
      open: () => (live.value = true),
      error: () => (live.value = false),
      hello: (d) => {
        if (d) {
          status.value = { ...status.value, ...d };
          refreshing.value = Boolean(d.refreshing);
        }
      },
      'refresh:start': () => (refreshing.value = true),
      snapshot: () => {
        refreshing.value = false;
        load();
      },
      'refresh:error': (d) => {
        refreshing.value = false;
        error.value = d?.message ?? 'Refresh failed';
      },
    });
    tick = setInterval(() => (now.value = Date.now()), 10000);
    // fallback when SSE is down: poll status every 30 s
    poll = setInterval(async () => {
      if (live.value) return;
      try {
        const s = await fetchStatus();
        if (s.fetchedAt !== snapshot.value?.fetchedAt) load();
      } catch {}
    }, 30000);
  });

  onUnmounted(() => {
    closeStream?.();
    clearInterval(tick);
    clearInterval(poll);
  });

  return { snapshot, status, loading, error, refreshing, live, now, load, refresh };
}
