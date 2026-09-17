import axios from 'axios';
import { randomUUID } from 'node:crypto';
import { config } from './config.js';
import { sleep, chunk } from './util.js';

const { apiBase, siteBase, storeCode, timeoutMs } = config.ibox;

const http = axios.create({
  baseURL: apiBase,
  timeout: timeoutMs,
  headers: {
    Accept: 'application/json',
    Source: storeCode,
    'device-id': randomUUID(),
    Origin: siteBase,
    Referer: `${siteBase}/`,
    'User-Agent':
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0 Safari/537.36',
  },
});

export class IboxApiError extends Error {
  constructor(message, extra = {}) {
    super(message);
    this.name = 'IboxApiError';
    Object.assign(this, extra);
  }
}

function qs(params) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (Array.isArray(v)) v.forEach((x) => p.append(k, x));
    else if (v != null) p.set(k, v);
  }
  return p.toString();
}

async function get(path, { retries = 2 } = {}) {
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const { data: body } = await http.get(path);
      if (body && typeof body === 'object' && 'status' in body && body.status !== 200) {
        throw new IboxApiError(
          `iBox API status ${body.status}${body.error_message ? `: ${body.error_message}` : ''}`,
          { apiStatus: body.status, retryable: body.status >= 500 },
        );
      }
      return body?.data ?? null;
    } catch (err) {
      lastErr = err;
      const httpStatus = err.response?.status;
      const retryable = err.retryable ?? (!httpStatus || httpStatus >= 500 || httpStatus === 429);
      if (!retryable || attempt === retries) break;
      await sleep(500 * 2 ** attempt);
    }
  }
  throw lastErr;
}

/** Pohon kategori lengkap (Mac, iPad, iPhone, ...). */
export const getCategories = () => get(`/categories?${qs({ store_code: storeCode })}`);

/** Semua produk dalam satu kategori (mengikuti pagination). */
export async function listCategoryProducts(categoryId, { limit = 50, maxPages = 20 } = {}) {
  const items = [];
  for (let page = 1; page <= maxPages; page++) {
    const data = await get(`/products/?${qs({ page, limit, category_id: categoryId, store_code: storeCode })}`);
    const batch = data?.items ?? [];
    items.push(...batch);
    const total = Number(data?.total_count ?? 0);
    if (batch.length < limit || items.length >= total) break;
  }
  return items;
}

/** Detail produk (harus pakai url_key, bukan id numerik) termasuk daftar varian + stok. */
export const getProduct = (urlKey) =>
  get(`/products/${encodeURIComponent(urlKey)}?${qs({ store_code: storeCode })}`);

/** Info per SKU (harga, harga promo, qty, category_group) secara batch. */
export async function getSkuInfo(skus, { batchSize = 25 } = {}) {
  const out = [];
  for (const part of chunk(skus, batchSize)) {
    const data = await get(`/products/classify-attributes?${qs({ store_code: storeCode, sku: part })}`);
    if (Array.isArray(data)) out.push(...data);
  }
  return out;
}

export const productUrl = (urlKey) => `${siteBase}/product/${urlKey}`;
