import { config } from './config.js';
import { getCategories, listCategoryProducts, getProduct, getSkuInfo, productUrl } from './ibox.js';
import { mapLimit, truthy } from './util.js';
import { profiles, ACCESSORY_RE, chipFamily } from './profiles.js';

const HEX_RE = /^#[0-9a-f]{3,8}$/i;
/** a colour for the swatch: a hex, or a gradient when iBox gives a two-tone pair (AirPods Max) */
const normalizeHex = (v) => {
  if (typeof v !== 'string') return null;
  const parts = v.split(',').map((x) => x.trim()).filter(Boolean);
  if (!parts.length || !parts.every((x) => HEX_RE.test(x))) return null;
  return parts.length === 1 ? parts[0] : `linear-gradient(135deg, ${parts[0]} 0%, ${parts[parts.length - 1]} 100%)`;
};
const escapeRe = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function findNode(nodes, id) {
  for (const n of nodes ?? []) {
    if (n.id === id) return n;
    const found = findNode(n.children_data, id);
    if (found) return found;
  }
  return null;
}

/** Direct sub-categories (e.g. "iPhone 17 Pro", "MacBook Air") in iBox's own display order. */
function seriesIndex(tree, rootId, profile) {
  const root = findNode(tree, rootId);
  let lastGen = null;
  return (root?.children_data ?? [])
    .filter((c) => !/family_stripe/i.test(c.category_slug || '') && !ACCESSORY_RE.test(c.category_name || ''))
    .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
    .map((c, i) => {
      // a series without a number (iPhone Air) counts as the same generation as the previous one
      lastGen = profile.genOf(c.category_name) ?? lastGen;
      return { id: c.id, name: c.category_name, rank: i, gen: lastGen };
    });
}

/**
 * Series for a product: direct category match, then series name contained in the product
 * name, then (older models without their own sub-category) the last series of the same
 * generation, or just before the next older generation.
 */
function seriesForProduct(series, product, profile) {
  const direct = series.find((s) => (product.category_id ?? []).includes(s.id));
  if (direct) return direct;
  const byName = [...series]
    .sort((a, b) => b.name.length - a.name.length)
    .find((s) => new RegExp(`\\b${escapeRe(s.name)}\\b`, 'i').test(product.name));
  if (byName) return byName;
  const gen = profile.genOf(product.name);
  if (gen == null) return null;
  const same = [...series].reverse().find((s) => s.gen === gen);
  if (same) return { ...same, name: product.name, inferred: true };
  const older = series.find((s) => s.gen != null && s.gen < gen);
  if (older) return { name: product.name, rank: older.rank - 0.5, gen, inferred: true };
  return { name: product.name, rank: 500 - gen, gen, inferred: true };
}

const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();

/**
 * Variants to walk for a product. A `simple` product (most AirPods) has none: the product
 * itself is the only SKU, so it is reshaped into a single variant with the colour it
 * advertises in its attributes.
 */
function rawVariants(detail, profile) {
  if (detail.variants?.length) return detail.variants;
  if (!profile.allowSimple || !detail.sku) return [];
  const color =
    (detail.filterable_attributes ?? []).find((a) => /warna|colou?r/i.test(a.label || ''))?.value ||
    (detail.all_attributes ?? []).find((a) => /filter_color/i.test(a.name || ''))?.value ||
    '';
  return [
    {
      sku: detail.sku,
      options_label: color,
      attribute: color ? [{ attribute_label: 'Warna', attribute_name: 'Warna', option_label: color, value: color }] : [],
      qty: detail.qty,
      stock_status: detail.stock_status,
      store_stock_status: detail.store_stock_status,
      is_promo: false,
    },
  ];
}

function buildVariant(raw, product, detail, series, colorMap, cat, profile, ctx) {
  const parsed = profile.parse(raw, product, ctx, series);
  parsed.model = clean(parsed.model) || product.name;
  parsed.color = clean(parsed.color);
  parsed.rowParts = (parsed.rowParts ?? []).map((p) => ({ key: p.key, value: clean(p.value) })).filter((p) => p.value);
  for (const k of Object.keys(parsed.facets)) parsed.facets[k] = clean(parsed.facets[k]);
  const colorAttrHex = normalizeHex(raw.attribute?.find((a) => /warna|colou?r/i.test(a.attribute_label || ''))?.value);
  const cm = colorMap.get(parsed.color);
  const qty = Number(raw.qty) || 0;
  return {
    sku: String(raw.sku),
    category: cat.key,
    series: series?.name ?? product.name,
    seriesRank: series?.rank ?? 999,
    model: parsed.model,
    modelRank: profile.modelRank(parsed.model),
    row: '', // filled in once we know which parts vary inside the model
    rowParts: parsed.rowParts,
    rowRank: parsed.rowRank,
    color: parsed.color,
    colorHex: parsed.colorHex ?? colorAttrHex ?? cm?.hex ?? null,
    colorHex2: parsed.colorHex2 ?? null, // second swatch (Apple Watch: case finish + band)
    colorRank: cm?.rank ?? 99,
    facets: parsed.facets,
    facetHex: { color: colorAttrHex ?? cm?.hex ?? null, ...(parsed.facetHex ?? {}) },
    image: cm?.thumb ?? product.thumbnail ?? null,
    qty,
    stockFlag: truthy(raw.stock_status),
    inStock: qty > 0 && truthy(raw.stock_status),
    storeStock: truthy(raw.store_stock_status),
    isPromo: Boolean(raw.is_promo),
    price: null,
    specialPrice: null,
    productId: product.id,
    productName: product.name,
    urlKey: product.url_key,
    url: productUrl(product.url_key),
  };
}

async function collectCategory(cat, tree, warnings) {
  const profile = profiles[cat.profile];
  const series = seriesIndex(tree, cat.id, profile);

  const listing = await listCategoryProducts(cat.id);
  for (const p of listing) p.name = String(p.name || '').replace(/\s+/g, ' ').trim();
  const products = listing.filter(
    (p) =>
      (p.type_id === 'configurable' || (profile.allowSimple && p.type_id === 'simple')) && profile.productFilter(p),
  );

  const details = await mapLimit(products, config.ibox.concurrency, async (p) => {
    try {
      return await getProduct(p.url_key);
    } catch (err) {
      warnings.push(`detail ${p.url_key}: ${err.message}`);
      return null;
    }
  });

  const variants = new Map();
  const productOut = [];
  // a variant "owned" by the product wins over the same SKU listed under a sibling product
  const ownScore = (v) => (v.model === v.productName ? 1 : 0);

  products.forEach((p, i) => {
    const d = details[i];
    if (!d) return;
    const s = seriesForProduct(series, p, profile);
    const colorMap = new Map(
      (d.variant_colors ?? []).map((c, idx) => [
        c.color_name,
        { hex: normalizeHex(c.color_value) ?? normalizeHex(c.color_hex), thumb: c.thumbnails?.[0] ?? null, rank: idx },
      ]),
    );
    const ctx = {
      chips: new Set(
        (d.variants ?? []).map((v) => chipFamily(v.attribute?.find((a) => /prosesor|processor|chip/i.test(a.attribute_label || ''))?.option_label)).filter(Boolean),
      ),
    };
    productOut.push({
      id: p.id,
      name: p.name,
      urlKey: p.url_key,
      url: productUrl(p.url_key),
      thumbnail: p.thumbnail ?? null,
      series: s?.name ?? p.name,
      seriesRank: s?.rank ?? 999,
      category: cat.key,
      price: p.price ?? null,
      specialPrice: p.special_price || p.price || null,
    });
    for (const raw of rawVariants(d, profile)) {
      if (!raw?.sku) continue;
      const v = buildVariant(raw, p, d, s, colorMap, cat, profile, ctx);
      const existing = variants.get(v.sku);
      if (!existing || ownScore(v) > ownScore(existing)) variants.set(v.sku, v);
    }
  });

  return { products: productOut, variants: [...variants.values()], profile };
}

/** Fetch every configured category and merge into one result. */
export async function collectAll() {
  const t0 = Date.now();
  const warnings = [];
  const tree = await getCategories();

  const products = [];
  let variants = [];
  const categories = [];
  for (const cat of config.categories) {
    const profile = profiles[cat.profile];
    categories.push({ key: cat.key, name: cat.name, facets: profile.facets, rowLabel: profile.rowLabel, modelPrefix: profile.modelPrefix ?? null });
    try {
      const r = await collectCategory(cat, tree, warnings);
      products.push(...r.products);
      variants.push(...r.variants);
    } catch (err) {
      warnings.push(`category ${cat.key}: ${err.message}`);
    }
  }

  let info = [];
  try {
    info = await getSkuInfo(variants.map((v) => v.sku));
  } catch (err) {
    warnings.push(`price lookup: ${err.message}`);
  }
  const infoBySku = new Map(info.map((i) => [String(i.sku), i]));

  variants = variants.filter((v) => {
    const i = infoBySku.get(v.sku);
    // unknown to the pricing service and no stock = discontinued, hide it
    if (!i) return !(info.length && v.qty === 0);
    if (i.category_group && /accessor/i.test(i.category_group)) return false;
    v.price = i.price ?? null;
    v.specialPrice = i.special_price || i.price || null;
    v.skuName = i.product_name ?? null;
    if (typeof i.qty === 'number') v.qty = i.qty;
    v.inStock = v.qty > 0 && v.stockFlag;
    return true;
  });

  // Row label per model: drop the dimensions that are the same for every variant of that
  // model, so a watch that only comes in 49 mm does not repeat "49 mm" on every row.
  const byModel = new Map();
  for (const v of variants) {
    const k = `${v.category}|${v.model}`;
    if (!byModel.has(k)) byModel.set(k, []);
    byModel.get(k).push(v);
  }
  for (const list of byModel.values()) {
    const keys = [...new Set(list.flatMap((v) => v.rowParts.map((p) => p.key)))];
    const varying = keys.filter((k) => new Set(list.map((v) => v.rowParts.find((p) => p.key === k)?.value ?? '')).size > 1);
    const keep = varying.length ? new Set(varying) : null; // nothing varies: show every part
    for (const v of list) {
      v.row = v.rowParts
        .filter((p) => !keep || keep.has(p.key))
        .map((p) => p.value)
        .join(' · ');
      delete v.rowParts;
    }
  }

  const catOrder = new Map(config.categories.map((c, i) => [c.key, i]));
  variants.sort(
    (a, b) =>
      (catOrder.get(a.category) ?? 99) - (catOrder.get(b.category) ?? 99) ||
      a.seriesRank - b.seriesRank ||
      a.modelRank - b.modelRank ||
      a.model.localeCompare(b.model) ||
      a.rowRank - b.rowRank ||
      a.row.localeCompare(b.row) ||
      a.colorRank - b.colorRank ||
      a.color.localeCompare(b.color),
  );

  return { durationMs: Date.now() - t0, warnings, categories, products, variants };
}
