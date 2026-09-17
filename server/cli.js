// Fetch once and print a summary to the terminal: `npm run fetch`
import { collectAll } from './collector.js';

const r = await collectAll();
console.log(`${r.variants.length} variants, ${r.products.length} products, ${r.durationMs} ms`);
for (const w of r.warnings) console.warn('!', w);
let model = '';
for (const v of r.variants) {
  if (v.model !== model) {
    model = v.model;
    console.log(`\n${model}`);
  }
  const price = v.specialPrice ? `Rp ${v.specialPrice.toLocaleString('id-ID')}` : '-';
  console.log(`  ${v.inStock ? '✓' : '·'} ${String(v.qty).padStart(3)}  ${v.row.padEnd(34)} ${v.color.padEnd(16)} ${price}  ${v.sku}`);
}
