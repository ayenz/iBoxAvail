import { ref, computed } from 'vue';
import { fetchStores, checkBranch } from '../api';

const directory = ref(null);
const loadingDirectory = ref(false);
const directoryError = ref(null);

/** The branch directory, loaded once and shared by the drawer and the branch picker. */
export function useDirectory() {
  async function load() {
    if (directory.value || loadingDirectory.value) return directory.value;
    loadingDirectory.value = true;
    directoryError.value = null;
    try {
      directory.value = await fetchStores();
    } catch (e) {
      directoryError.value = e.message;
    } finally {
      loadingDirectory.value = false;
    }
    return directory.value;
  }
  const stores = computed(() => directory.value?.stores ?? []);
  const cities = computed(() => directory.value?.cities ?? []);
  return { directory, stores, cities, load, loadingDirectory, directoryError };
}

// --------------------------------------------------------------- branch mode

const KEY = 'iboxavail:branch';
const branch = ref(readBranch());
const checking = ref(false);
const checkError = ref(null);
const checkedAt = ref(null);
const availability = ref(new Map()); // sku -> true | false | null (lookup failed)
const truncated = ref(0);

function readBranch() {
  try {
    const v = JSON.parse(localStorage.getItem(KEY));
    if (v && v.id) return v;
  } catch {}
  return null;
}

/** "Does branch X have these variants?" for every variant currently on screen. */
export function useBranch() {
  function setBranch(b) {
    branch.value = b;
    availability.value = new Map();
    checkedAt.value = null;
    checkError.value = null;
    truncated.value = 0;
    try {
      if (b) localStorage.setItem(KEY, JSON.stringify(b));
      else localStorage.removeItem(KEY);
    } catch {}
  }

  let pending = null;

  async function check(skus, { max = 120 } = {}) {
    if (!branch.value || !skus.length) return;
    // a check is already running: remember the newest request and run it after
    if (checking.value) {
      pending = skus;
      return;
    }
    const list = skus.slice(0, max);
    truncated.value = Math.max(0, skus.length - list.length);
    checking.value = true;
    checkError.value = null;
    // results from the previous set would be stale here, and stale dots read as answers
    availability.value = new Map();
    checkedAt.value = null;
    try {
      const res = await checkBranch({ storeId: branch.value.id, skus: list });
      availability.value = new Map(Object.entries(res.available));
      checkedAt.value = res.checkedAt;
      if (res.errors?.length) checkError.value = `${res.errors.length} variants could not be checked.`;
    } catch (e) {
      checkError.value = e.message;
    } finally {
      checking.value = false;
      const next = pending;
      pending = null;
      if (next) check(next, { max });
    }
  }

  const at = (sku) => availability.value.get(sku);
  const counts = computed(() => {
    let yes = 0;
    let no = 0;
    for (const v of availability.value.values()) v === true ? yes++ : v === false ? no++ : null;
    return { yes, no, total: availability.value.size };
  });

  return { branch, setBranch, check, checking, checkError, checkedAt, availability, at, counts, truncated };
}
