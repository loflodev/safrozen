/*
 * Share images for the products (Open Graph / Twitter): 1200×630 JPEGs in public/images/og-<id>.jpg, one per product,
 * in the layout of og-default.jpg (the wordmark and the name left, the product right) on that product's own hero field
 * and vegetable texture (CLAUDE.md §6). JPEG, since LinkedIn and some message apps don't preview WebP.
 * import-seo.php sets each one as its product's share image.
 *
 *   node wordpress/scripts/og-images.mjs      (uses the audit scripts' Playwright and the system Chrome)
 *
 * Re-run after a new product photo or a name change, then re-run import-seo.php under a new file name
 * (lx_image() finds attachments by file name, so a re-exported image under the same name isn't picked up).
 */
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from './audit/node_modules/playwright/index.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const url = (p) => pathToFileURL(resolve(ROOT, p)).href;
// The texture as a data URI: a CSS mask from a file:// URL is refused (masks need a same-origin image).
const PATTERN = `data:image/svg+xml;base64,${readFileSync(resolve(ROOT, 'public/images/veg-pattern.svg')).toString('base64')}`;
const MAC_CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

// Fields and line tints from src/components/products.ts (the hero's PRODUCTS).
const FIELDS = {
  lalo: { field: ['#f4f9e9', '#e8f2d1', '#dcebba'], line: '#c9dca2' },
  eggplant: { field: ['#f4eef7', '#e9e2ef', '#ddd3e9'], line: '#d6cbe4' },
  chayotte: { field: ['#fff9e7', '#faeecb', '#f6e3b2'], line: '#e9d08e' },
};

// kind 'box': the 2:1 canvas whose middle half is the box; 'photo': a transparent pack cut-out.
const PRODUCTS = [
  { id: 'lalo', name: 'au Lalo', line: 'Légumes mijotés à l’haïtienne', image: 'lalo-box-2048.webp', kind: 'box', look: 'lalo' },
  { id: 'aubergine', name: 'à l’Aubergine', line: 'Légumes mijotés à l’haïtienne', image: 'eggplant-box-2048.webp', kind: 'box', look: 'eggplant' },
  { id: 'chayotte', name: 'à la Chayotte', line: 'Légumes mijotés à l’haïtienne', image: 'chayotte-box-2048.webp', kind: 'box', look: 'chayotte' },
  { id: 'trio', name: 'Trio Économique', line: '3 boîtes au choix', image: 'trio-eco-1280.webp', kind: 'photo', look: 'chayotte' },
  { id: 'boite-essentielle', name: 'La Boîte Essentielle', line: '6 boîtes au choix', image: '6pack-g-1280.webp', kind: 'photo', look: 'lalo' },
];

const page = (p) => {
  const { field, line } = FIELDS[p.look];
  // A box: the canvas 1110px wide, so the box (24.7–75.2% of it) is ~560px, centred at x 840.
  const art =
    p.kind === 'box'
      ? `<img class="box" src="${url(`public/images/${p.image}`)}" alt="">`
      : `<img class="photo" src="${url(`public/images/${p.image}`)}" alt="">`;
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><style>
    @font-face { font-family: Aclonica; src: url(${url('node_modules/@fontsource/aclonica/files/aclonica-latin-400-normal.woff2')}); }
    @font-face { font-family: Manrope; src: url(${url('node_modules/@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2')}); font-weight: 200 800; }
    html, body { margin: 0; }
    .og { position: relative; width: 1200px; height: 630px; overflow: hidden;
      background: linear-gradient(to bottom, ${field[0]}, ${field[1]} 50%, ${field[2]}); font-family: Manrope; color: #201e1e; }
    .texture { position: absolute; inset: 0; background: ${line}; opacity: 0.6;
      mask: url(${PATTERN}) 0 0 / 520px 520px; }
    .copy { position: absolute; left: 72px; top: 0; bottom: 0; width: 460px; display: flex; flex-direction: column; justify-content: center; }
    .brand { margin: 0; font-family: Aclonica; font-size: 72px; line-height: 1.05; color: #c64914; }
    .name { margin: 18px 0 0; font-size: 50px; font-weight: 800; line-height: 1.05; letter-spacing: -0.03em; text-wrap: balance; }
    .line { margin: 20px 0 0; font-size: 26px; font-weight: 600; color: #4a4545; }
    .meta { margin: 10px 0 0; font-size: 22px; font-weight: 600; color: #4a4545; }
    .box { position: absolute; left: 285px; top: 40px; width: 1110px; height: 555px; object-fit: contain;
      filter: drop-shadow(0 18px 22px rgb(32 30 30 / 0.18)); }
    .photo { position: absolute; left: 600px; top: 60px; width: 540px; height: 510px; object-fit: contain;
      filter: drop-shadow(0 18px 22px rgb(32 30 30 / 0.18)); }
  </style></head><body><div class="og">
    <div class="texture"></div>${art}
    <div class="copy"><p class="brand">Legim Express</p><p class="name">${p.name}</p>
    <p class="line">${p.line}</p><p class="meta">Prêts en 20 minutes · safrozen.com</p></div>
  </div></body></html>`;
};

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || (existsSync(MAC_CHROME) ? MAC_CHROME : undefined) });
const tab = await browser.newPage({ viewport: { width: 1200, height: 630 } });
// Loaded from a file (not setContent's about:blank), so the page may read the repo's fonts and images.
const dir = mkdtempSync(join(tmpdir(), 'og-'));
for (const p of PRODUCTS) {
  const html = join(dir, `${p.id}.html`);
  writeFileSync(html, page(p));
  await tab.goto(pathToFileURL(html).href, { waitUntil: 'load' });
  await tab.evaluate(() => document.fonts.ready);
  const out = resolve(ROOT, `public/images/og-${p.id}.jpg`);
  await tab.locator('.og').screenshot({ path: out, type: 'jpeg', quality: 85 });
  console.log(out);
}
await browser.close();
rmSync(dir, { recursive: true });
