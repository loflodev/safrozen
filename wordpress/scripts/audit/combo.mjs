/*
 * Combos (safrozen-core/combos.php, CLAUDE.md §18) sell from their flavours' stock:
 *   1. the Trio's page opens with a balanced mix (3 of 3, ready)
 *   2. a composed mix (2 Lalo + 1 Chayotte) is one cart line "2 × Lalo, 1 × Chayotte" at the Trio's price
 *   3. the same mix again merges (quantity 2); another mix is its own line
 *   4. asking more of a flavour than it has (combos + single boxes) is refused, naming it
 *   5. a paid order lowers each flavour by mix × quantity and notes it; the Trio has no stock of its own
 *   6. cancelling gives the boxes back
 *
 *   npm run combo          (safrozen.local, WP-CLI through Local's MySQL socket)
 *
 * It reads stock with WP-CLI, places one order (Interac) and deletes it: the shop ends as it began.
 * Exits 1 on any failure.
 */
import { execSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { chromium } from 'playwright';
import { CHROME, H } from './pages.mjs';

const TRIO = '/produit/legim-express-trio-economique/';
const [LALO, AUB, CHA] = [23, 26, 29];
const MAC_CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const SITE = `${homedir()}/Local Sites/safrozen/app/public`;

// WP-CLI on Local (its MySQL listens on a socket): php code in, its output back.
const sock = execSync('ls -d ~/Library/Application\\ Support/Local/run/*/mysql/mysqld.sock | head -1', { shell: '/bin/zsh' }).toString().trim();
const wp = (php) =>
  execSync(`php -d memory_limit=1024M -d mysqli.default_socket="${sock}" "$(command -v wp)" eval-file -`, {
    cwd: SITE,
    input: `<?php ${php}`,
    shell: '/bin/zsh',
    stdio: ['pipe', 'pipe', 'ignore'],
  })
    .toString()
    .split('\n')
    .filter((l) => l && !l.startsWith('Deprecated'))
    .join('\n');
const stock = () => wp(`echo implode(',', array_map(fn($id) => wc_get_product($id)->get_stock_quantity(), [${LALO}, ${AUB}, ${CHA}]));`).split(',').map(Number);

const failures = [];
const ok = (name, pass, detail = '') => {
  console.log(`${pass ? '✓' : '✗'} ${name}${detail ? `: ${detail}` : ''}`);
  if (!pass) failures.push(name);
};

const browser = await chromium.launch({ executablePath: CHROME ?? (existsSync(MAC_CHROME) ? MAC_CHROME : undefined) });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, ignoreHTTPSErrors: true });
page.on('pageerror', (e) => failures.push(`page error: ${e.message}`));
await page.route('**/legim/v1/places/suggest**', (r) => r.fulfill({ json: [{ id: 'ChIJcomboTestPlace01', main: '4520, boulevard Saint-Laurent', secondary: 'Montréal, QC, Canada' }] }));
await page.route('**/legim/v1/places/details**', (r) => r.fulfill({ json: { address_1: '4520, boulevard Saint-Laurent', address_2: '', city: 'Montréal', state: 'QC', postcode: 'H2T1R2', country: 'CA', partial: false } }));
const $ = (s) => page.locator(s);
const row = (name) => $('.combo__row').filter({ hasText: name });
const picked = () => page.evaluate(() => [...document.querySelectorAll('.combo__row input')].map((i) => Number(i.value)));
const api = (path, body) => page.evaluate(async ([p, b]) => {
  // The theme prints its Store API nonce in #safrozen-config (footer.php), as cart.ts reads it.
  const nonce = JSON.parse(document.getElementById('safrozen-config')?.textContent || '{}').nonce;
  const res = await fetch(`/wp-json/wc/store/v1/${p}`, { method: b ? 'POST' : 'GET', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', ...(nonce ? { Nonce: nonce } : {}) }, body: b ? JSON.stringify(b) : undefined });
  return { status: res.status, json: await res.json() };
}, [path, body]);

const before = stock();
console.log(`stock before (Lalo, Aubergine, Chayotte): ${before.join(', ')}`);

/* 1. Balanced default. */
await page.goto(H + TRIO);
const start = await picked();
ok('1. Trio opens 1/1/1, ready', start.join() === '1,1,1' && (await $('form[data-combo]').getAttribute('data-combo-ready')) !== null, start.join('/'));

/* 2. Compose 2 Lalo + 1 Chayotte, add: one line with its mix at 20 $. */
await row('Aubergine').locator('[data-step="-1"]').click();
await row('Lalo').locator('[data-step="1"]').click();
await $('form[data-combo] [type="submit"]').click();
await page.waitForTimeout(1500);
let cart = (await api('cart')).json;
let trio = cart.items.filter((i) => i.name.includes('Trio'));
ok('2. one Trio line "2 × Lalo, 1 × Chayotte"', trio.length === 1 && trio[0].item_data?.[0]?.value === '2 × Lalo, 1 × Chayotte', trio.map((i) => i.item_data?.[0]?.value).join(' | '));

/* 3. Same mix merges; another mix is its own line. */
await page.goto(H + TRIO);
await row('Aubergine').locator('[data-step="-1"]').click();
await row('Lalo').locator('[data-step="1"]').click();
await $('form[data-combo] [type="submit"]').click();
await page.waitForTimeout(1500);
await page.goto(H + TRIO); // the default now leans away from Lalo (4 of 6 are in the cart)
await $('form[data-combo] [type="submit"]').click();
await page.waitForTimeout(1500);
cart = (await api('cart')).json;
trio = cart.items.filter((i) => i.name.includes('Trio'));
const merged = trio.find((i) => i.item_data?.[0]?.value === '2 × Lalo, 1 × Chayotte');
ok('3. same mix merged (×2), another mix is a new line', merged?.quantity === 2 && trio.length === 2, trio.map((i) => `${i.quantity}× ${i.item_data?.[0]?.value}`).join(' | '));

/* 4. Lalo left: stock − 4 (two Trios of 2) − what the second mix takes. Asking more, as all-Lalo Trios, is refused,
   naming Lalo. Through a combo, not single boxes: a showcase Lalo can't be bought alone at all, which would pass
   this check for the wrong reason. */
const laloLeft = before[0] - cart.items.reduce((n, i) => n + (i.item_data?.[0]?.value.match(/(\d+) × Lalo/)?.[1] ?? 0) * i.quantity, 0);
const trioId = cart.items.find((i) => i.name.includes('Trio')).id;
const tooMany = await api('cart/add-item', { id: trioId, quantity: Math.floor(laloLeft / 3) + 1, mix: { [LALO]: 3 } });
ok('4. too much Lalo is refused, naming it', tooMany.status >= 400 && /Lalo/.test(tooMany.json.message ?? ''), tooMany.json.message);

/* 5. Pay (Interac): each flavour goes down by its boxes; the Trio keeps no stock of its own. */
const want = [0, 0, 0];
for (const i of cart.items) {
  const text = i.item_data?.[0]?.value ?? '';
  ['Lalo', 'Aubergine', 'Chayotte'].forEach((f, k) => (want[k] += Number(text.match(new RegExp(`(\\d+) × ${f}`))?.[1] ?? 0) * i.quantity));
}
await page.goto(`${H}/commande/`);
await $('#billing_first_name').fill('Combo');
await $('#billing_last_name').fill('Test');
await $('#billing_last_name').press('Enter');
await $('#billing_email').fill('combo.test@exemple.com');
await $('#billing_phone').fill('514 555-0142');
await $('#billing_phone').press('Enter');
const q = $('[data-address="billing"] [role="combobox"]');
await q.fill('4520 boul');
await page.waitForSelector('[role="option"]');
await q.press('Enter');
await page.waitForSelector('[data-address="billing"] .recap-card:not([hidden])');
await page.locator('.segmented__option', { hasText: 'Oui' }).click();
await page.waitForTimeout(600);
await $('[data-next]').click();
await page.waitForTimeout(1200);
await $('[data-next]').click();
await page.waitForTimeout(1000);
const bacs = $('input[name="payment_method"][value="bacs"]');
if (await bacs.count()) await bacs.check({ force: true });
await page.waitForTimeout(500);
await $('#terms').check({ force: true });
await $('#place_order').click();
await page.waitForURL(/recue/, { timeout: 20000 });
const orderId = page.url().match(/recue\/(\d+)/)?.[1];
const after = stock();
ok('5. paid: each flavour down by its boxes', after.every((n, k) => n === before[k] - want[k]), `${before.join(',')} → ${after.join(',')} (−${want.join(',−')})`);
const note = wp(`foreach (wc_get_order_notes(['order_id' => ${orderId}]) as $n) { if (strpos($n->content, 'saveurs') !== false) echo $n->content, "\\n"; }`);
ok('5. the order notes the flavour stock', /Stock des saveurs/.test(note), note.split('\n')[0]);
ok('5. the Trio keeps no stock of its own', wp("echo wc_get_product(33)->get_manage_stock() ? 'yes' : 'no';") === 'no');

/* 6. Cancel: the boxes come back. Then the test order goes. */
wp(`wc_get_order(${orderId})->update_status('cancelled');`);
const restored = stock();
ok('6. cancelled: the boxes are back', restored.join() === before.join(), restored.join(','));
wp(`wc_get_order(${orderId})->delete(true);`);

await browser.close();
if (failures.length) {
  console.error(`\n${failures.length} failure(s): ${failures.join(', ')}`);
  process.exit(1);
}
console.log('\nCombos sell from their flavours, and give the boxes back.');
