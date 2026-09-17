import { reactive } from 'vue';

const toasts = reactive([]);
let seq = 0;

export function useToasts() {
  function dismiss(id) {
    const i = toasts.findIndex((t) => t.id === id);
    if (i >= 0) toasts.splice(i, 1);
  }
  function push({ title, body = '', type = 'info', url = null, timeout = 6000 }) {
    const id = ++seq;
    toasts.push({ id, title, body, type, url });
    if (timeout) setTimeout(() => dismiss(id), timeout);
    return id;
  }
  return { toasts, push, dismiss };
}
