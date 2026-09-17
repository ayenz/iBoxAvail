/**
 * Per-category parsing rules. Each profile turns a raw iBox variant into
 *   { model, rowParts, rowRank, color, facets, facetHex }
 * `rowParts` are the candidate pieces of the matrix row label; the collector keeps
 * only the ones that actually vary inside a model, so constant dimensions (a watch
 * that is always 49 mm, a Mac with a single core config) stay out of the label.
 * `facets` are the filterable dimensions shown in the UI, declared in `facets[]`.
 */

const ACCESSORY_RE = /accessor|aksesori|casing|\bcase\b|folio|cable|kabel|charger|adapter|keyboard|mouse|trackpad|others/i;

const num = (s, re) => {
  const m = re.exec(s || '');
  return m ? Number(m[1]) : null;
};

/** "256 GB" -> 256, "1 TB" -> 1024 */
export function toGb(label = '') {
  const m = /([\d.,]+)\s*(tb|gb)/i.exec(label);
  if (!m) return 0;
  const n = parseFloat(m[1].replace(',', '.'));
  return m[2].toLowerCase() === 'tb' ? n * 1024 : n;
}

export const findAttr = (variant, re) =>
  variant.attribute?.find((a) => re.test(a.attribute_label || '') || re.test(a.attribute_name || ''));

/** label text of an attribute ("Warna" -> "Deep Blue"); the raw value often holds a hex */
const attrText = (variant, re) => {
  const a = findAttr(variant, re);
  return a?.option_label || a?.value || '';
};
const attrHex = (variant, re) => {
  const v = findAttr(variant, re)?.value;
  return typeof v === 'string' && /^#[0-9a-f]{3,8}$/i.test(v.trim()) ? v.trim() : null;
};

/** "Apple M5 Pro Chip (CPU 18-Core, GPU 20-Core)" -> "M5 Pro"; "Apple A18 Pro Chip (...)" -> "A18 Pro" */
export const chipFamily = (chip = '') => {
  const m = /\b([MA]\d+)(?:\s+(Pro|Max|Ultra))?\b/i.exec(chip);
  return m ? [m[1].toUpperCase(), m[2]].filter(Boolean).join(' ') : null;
};
const chipCores = (chip = '') => ({ cpu: num(chip, /CPU\s*(\d+)/i), gpu: num(chip, /GPU\s*(\d+)/i) });

/** anything with "Cellular" sorts after the Wi-Fi / GPS only version */
const cellularRank = (s = '') => (/cellular/i.test(s) ? 1 : 0);

const part = (key, value) => ({ key, value });

// --------------------------------------------------------------------------- iPhone

const iphone = {
  rowLabel: 'Capacity',
  modelPrefix: 'iPhone',
  facets: [
    { key: 'capacity', label: 'Capacity' },
    { key: 'color', label: 'Color', swatch: true },
  ],
  productFilter: (p) => !ACCESSORY_RE.test(p.attribute_set_name || '') && !ACCESSORY_RE.test(p.name || ''),
  genOf: (name = '') => num(name, /iphone\s*(\d+)/i),
  /** order inside one series: Pro Max, Pro, Air, Plus, regular, e */
  modelRank(model = '') {
    const m = model.toLowerCase();
    if (m.includes('pro max')) return 0;
    if (m.includes('pro')) return 1;
    if (m.includes('air')) return 2;
    if (m.includes('plus')) return 3;
    if (/\d+e\b/.test(m)) return 5;
    return 4;
  },
  parse(v, product) {
    // options_label e.g. "iPhone 17 Pro Max,256 GB,Deep Blue" or (older models) "128 GB,White"
    const parts = String(v.options_label || '').split(',').map((x) => x.trim()).filter(Boolean);
    const capPart = parts.find((x) => /\d\s*(gb|tb)\b/i.test(x));
    const modelPart = parts.find((x) => /^iphone\b/i.test(x));
    const colorPart = parts.find((x) => x !== capPart && x !== modelPart);
    const model = attrText(v, /^model/i) || modelPart || product.name;
    const capacity = attrText(v, /kapasitas|capacity|storage/i) || capPart || '';
    const color = attrText(v, /warna|colou?r/i) || colorPart || '';
    return {
      model,
      rowParts: [part('capacity', capacity)],
      rowRank: toGb(capacity),
      color,
      facets: { capacity, color },
    };
  },
};

// ----------------------------------------------------------------------------- iPad

const ipad = {
  rowLabel: 'Configuration',
  modelPrefix: null,
  facets: [
    { key: 'connectivity', label: 'Connectivity' },
    { key: 'capacity', label: 'Capacity' },
    { key: 'glass', label: 'Glass' },
    { key: 'color', label: 'Color', swatch: true },
  ],
  productFilter: (p) =>
    /ipad/i.test(p.name || '') && !ACCESSORY_RE.test(p.attribute_set_name || '') && !ACCESSORY_RE.test(p.name || ''),
  genOf: (name = '') => num(name, /\bM(\d+)\b/i),
  /** newest chip first, then newest year, then bigger screen first */
  modelRank(model = '') {
    const chip = num(model, /\bM(\d+)\b/i) ?? (/\bA\d+\b/.test(model) ? 4 : 0);
    const year = num(model, /\b(20\d\d)\b/) ?? 2100;
    const size = num(model, /([\d.]+)[- ]inch/i) ?? 0;
    return (100 - chip) * 10000 + (2100 - year) * 100 + (20 - size);
  },
  parse(v) {
    const capacity = attrText(v, /kapasitas|capacity|storage/i);
    const connectivity = attrText(v, /konektivitas|connectivity/i);
    const glass = attrText(v, /kaca layar|glass/i);
    const color = attrText(v, /warna|colou?r/i);
    return {
      // iBox sells each iPad screen size as its own product, so the product name is the model
      rowParts: [part('connectivity', connectivity), part('capacity', capacity), part('glass', glass)],
      rowRank: cellularRank(connectivity) * 1e7 + toGb(capacity) * 10 + (/nano/i.test(glass) ? 1 : 0),
      color,
      facets: { capacity, connectivity, glass, color },
    };
  },
};

// ------------------------------------------------------------------------------ Mac

const MAC_ACCESSORY_RE = /keyboard|mouse|trackpad|cable|kabel|adapter|charger|pencil|\bcase\b/i;

const mac = {
  rowLabel: 'Configuration',
  modelPrefix: null,
  facets: [
    { key: 'chip', label: 'Chip' },
    { key: 'memory', label: 'Memory' },
    { key: 'storage', label: 'Storage' },
    { key: 'glass', label: 'Glass' },
    { key: 'color', label: 'Color', swatch: true },
  ],
  // every Mac (MacBook, iMac, Mac mini, Mac Studio); skip keyboards, mice, cables, ...
  productFilter: (p) => !MAC_ACCESSORY_RE.test(p.name || '') && !/^all product\/others/i.test(p.attribute_set_name || ''),
  genOf: (name = '') => num(name, /\bM(\d+)\b/i),
  /** newest chip first, then Ultra > Max > Pro > base, then bigger screen first */
  modelRank(model = '') {
    const gen = num(model, /\bM(\d+)\b/i) ?? 0;
    const base = model.replace(/macbook pro/i, '');
    const tier = /\bultra\b/i.test(base) ? 0 : /\bmax\b/i.test(base) ? 1 : /\bpro\b/i.test(base) ? 2 : 3;
    const size = num(model, /(\d+)-inch/i) ?? 0;
    return (100 - gen) * 100 + tier * 10 + (20 - size);
  },
  /** ctx.chips = set of chip families across the product's variants */
  parse(v, product, ctx) {
    const chip = attrText(v, /prosesor|processor|chip/i);
    const family = chipFamily(chip) || '';
    const memory = attrText(v, /memori|memory|ram/i);
    const storage = attrText(v, /penyimpanan|kapasitas|storage|ssd/i);
    const glass = attrText(v, /kaca layar|glass/i); // iMac only
    const color = attrText(v, /warna|colou?r/i);
    const cores = chipCores(chip);
    // "13-inch MacBook Air" sells M2..M5 under one product: split them into separate models
    const needsFamily = ctx.chips.size > 1 && family && !new RegExp(`\\b${family}\\b`, 'i').test(product.name);
    const coreLabel = cores.cpu || cores.gpu ? `${cores.cpu ?? '?'}C CPU / ${cores.gpu ?? '?'}C GPU` : '';
    return {
      model: needsFamily ? `${product.name} ${family}` : product.name,
      rowParts: [part('cores', coreLabel), part('memory', memory), part('storage', storage), part('glass', glass)],
      rowRank:
        ((cores.cpu || 0) * 100 + (cores.gpu || 0)) * 1e8 +
        toGb(memory) * 1e5 +
        toGb(storage) * 10 +
        (/nano/i.test(glass) ? 1 : 0),
      color,
      facets: { chip: family, memory, storage, glass, color },
    };
  },
};

// ---------------------------------------------------------------------------- Watch

const BAND_SIZE_RANK = { small: 1, 's/m': 1, medium: 2, 'm/l': 2, large: 3 };

const watch = {
  rowLabel: 'Configuration',
  modelPrefix: 'Apple Watch',
  facets: [
    { key: 'caseSize', label: 'Case size' },
    { key: 'connectivity', label: 'Connectivity' },
    { key: 'material', label: 'Material' },
    { key: 'finish', label: 'Finish', swatch: true },
    { key: 'bandSize', label: 'Band size' },
    { key: 'color', label: 'Band color', swatch: true },
  ],
  // real watches only: the category also lists loose bands ("Apple 46mm Sport Band",
  // "Apple Watch Sport Loop"), which never name a Series / Ultra / SE line
  productFilter: (p) => /^(\d{4}\s+)?apple watch\s+(series|ultra|se)\b/i.test(p.name || ''),
  genOf: (name = '') => num(name, /series\s*(\d+)/i) ?? num(name, /ultra\s*(\d+)/i),
  /** newest generation first, then by name so band variants stay grouped */
  modelRank(model = '') {
    const gen = num(model, /series\s*(\d+)/i) ?? num(model, /ultra\s*(\d+)/i) ?? 0;
    return 100 - gen;
  },
  parse(v, product) {
    const caseSize = attrText(v, /ukuran casing|case size/i);
    const connectivity = attrText(v, /konektivitas|connectivity/i);
    const material = attrText(v, /material/i);
    const finish = attrText(v, /finishing|finish/i); // case colour
    const bandSize = attrText(v, /ukuran tali|ukuran band|band size/i);
    const bandColor = attrText(v, /warna tali|warna|colou?r/i);
    const finishHex = attrHex(v, /finishing|finish/i);
    const bandHex = attrHex(v, /warna tali|warna|colou?r/i);
    // case finish and band colour are sold as one colourway, so they share a column;
    // splitting them would leave the grid a half-empty diagonal
    const colorway = !finish || !bandColor || finish === bandColor ? finish || bandColor : `${finish} · ${bandColor}`;
    return {
      model: product.name,
      rowParts: [
        part('caseSize', caseSize),
        part('connectivity', connectivity),
        part('material', material),
        part('bandSize', bandSize),
      ],
      rowRank:
        (num(caseSize, /(\d+)/) ?? 0) * 1e6 +
        cellularRank(connectivity) * 1e5 +
        (BAND_SIZE_RANK[bandSize.trim().toLowerCase()] ?? 9) * 1e3,
      color: colorway,
      colorHex: finishHex ?? bandHex,
      colorHex2: finishHex && bandHex && finishHex !== bandHex ? bandHex : null,
      facets: { caseSize, connectivity, material, finish, bandSize, color: bandColor },
      facetHex: { finish: finishHex, color: bandHex },
    };
  },
};

// ---------------------------------------------------------------------------- Music

const music = {
  rowLabel: 'Model',
  modelPrefix: null,
  facets: [{ key: 'color', label: 'Color', swatch: true }],
  // AirPods are mostly sold as single products with no variants at all
  allowSimple: true,
  productFilter: (p) => !ACCESSORY_RE.test(p.attribute_set_name || '') && !ACCESSORY_RE.test(p.name || ''),
  genOf: (name = '') => num(name, /\b(\d+)\b/),
  modelRank: () => 0, // one card per line (AirPods 4, AirPods Max, ...), ordered by the iBox menu
  parse(v, product, ctx, series) {
    const color = attrText(v, /warna|colou?r/i);
    return {
      // a line such as "AirPods Max" covers several products, so the products become the rows
      // (iBox spells its own category "Airpods Max", so fix the brand casing)
      model: (series?.name || product.name).replace(/\bAirpods\b/g, 'AirPods'),
      rowParts: [part('product', product.name)],
      rowRank: product.price ?? 0,
      color,
      facets: { color },
    };
  },
};

export const profiles = { iphone, ipad, mac, watch, music };
export { ACCESSORY_RE };
