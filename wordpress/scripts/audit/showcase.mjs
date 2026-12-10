/*
 * Showcase-only products (safrozen-core/showcase.php, CLAUDE.md §18): shown, not sold alone.
 * With "Vitrine seulement" on Lalo:
 *   1. its shop card has no price, no link to its page, and "Composer un trio" to the Trio
 *   2. its page has no price, no add form and no phone buy bar, but the combo panel; its JSON-LD has no offer
 *   3. the Store API refuses to add it, and ?add-to-cart= adds nothing
 *   4. a Lalo line already in the cart is dropped once the switch is on
 *   5. a Trio with 2 Lalo still adds, and an order of it lowers Lalo by 2 (cancel gives them back)
 *   6. with the switch off, the price, the quick add and the page form are back
 *
 *   npm run showcase          (safrozen.local, WP-CLI through Local's MySQL socket)
 *
 * It turns the switch off again, and its test order is cancelled and deleted: the shop ends as it began.
 * Exits 1 on any failure.
 */
import { execSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { chromium } from 'playwright';
import { CHROME, H } from './pages.mjs';

const LALO = 23;
const LALO_PAGE = '/produit/legim-au-lalo/';
const TRIO = 33;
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
const showcase = (on) => wp(on ? `update_post_meta(${LALO}, 'showcase_only', 1);` : `delete_post_meta(${LALO}, 'showcase_only');`);
const laloStock = () => Number(wp(`echo wc_get_product(${LALO})->get_stock_quantity();`));

const failures = [];
const ok = (name, pass, detail = '') => {
  console.log(`${pass ? '✓' : '✗'} ${name}${detail ? `: ${detail}` : ''}`);
  if (!pass) failures.push(name);
};

const browser = await chromium.launch({ executablePath: CHROME ?? (existsSync(MAC_CHROME) ? MAC_CHROME : undefined) });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, ignoreHTTPSErrors: true });
page.on('pageerror', (e) => failures.push(`page error: ${e.message}`));
const $ = (s) => page.locator(s);
const api = (path, body) =>
  page.evaluate(
    async ([p, b]) => {
      // The theme prints its Store API nonce in #safrozen-config (footer.php), as cart.ts reads it.
      const nonce = JSON.parse(document.getElementById('safrozen-config')?.textContent || '{}').nonce;
      const res = await fetch(`/wp-json/wc/store/v1/${p}`, { method: b ? 'POST' : 'GET', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', ...(nonce ? { Nonce: nonce } : {}) }, body: b ? JSON.stringify(b) : undefined });
      return { status: res.status, json: await res.json() };
    },
    [path, body],
  );
const laloInCart = async () => (await api('cart')).json.items.filter((i) => i.id === LALO).reduce((n, i) => n + i.quantity, 0);

try {
  // A Lalo in the cart before the switch (for 4).
  showcase(false);
  await page.goto(`${H}/boutique/`);
  await api('cart/add-item', { id: LALO, quantity: 1 });
  showcase(true);

  /* 1. Shop card. */
  await page.goto(`${H}/boutique/`);
  const card = $('.product-card').filter({ hasText: 'au Lalo' });
  const combo = card.locator('.product-card__combo');
  ok(
    '1. shop card: no price, no link to its page, "Composer un trio" to the Trio',
    (await card.locator('.price').count()) === 0 && (await card.locator(`a[href*="${LALO_PAGE}"]`).count()) === 0 && /trio/i.test(await combo.innerText()) && /trio-economique/.test((await combo.getAttribute('href')) ?? ''),
    (await combo.innerText()).trim(),
  );

  /* 2. Product page (desktop, then a phone for the buy bar) and its JSON-LD. */
  await page.goto(H + LALO_PAGE);
  const panel = $('.product__showcase');
  const offers = await page.evaluate(() =>
    [...document.querySelectorAll('script[type="application/ld+json"]')].some((s) => /"@type":\s*"Product"[\s\S]*"offers"/.test(s.textContent || '')),
  );
  ok(
    '2. page: no price, no add form, the combo panel to the Trio',
    (await $('.product__price').count()) === 0 && (await $('form[data-add-form]').count()) === 0 && (await panel.count()) === 1 && /trio-economique/.test((await panel.locator('a').getAttribute('href')) ?? ''),
    (await panel.innerText()).replace(/\s+/g, ' ').trim(),
  );
  ok('2. JSON-LD: the Product has no offer', !offers);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  ok('2. phone: no buy bar', (await $('[data-buy-bar]').count()) === 0);
  await page.setViewportSize({ width: 1280, height: 900 });

  /* 3. No way to add it. */
  const refused = await api('cart/add-item', { id: LALO, quantity: 1 });
  await page.goto(`${H}/boutique/?add-to-cart=${LALO}`);
  ok('3. Store API refuses it, ?add-to-cart= adds nothing', refused.status >= 400 && (await laloInCart()) === 0, `${refused.status} ${refused.json.message ?? ''}`);

  /* 4. The line added before the switch is gone (checked with 3's cart read: 0 Lalo). */
  ok('4. the Lalo already in the cart was dropped', (await laloInCart()) === 0);

  /* 5. Combos still use it. */
  const trio = await api('cart/add-item', { id: TRIO, quantity: 1, mix: { [LALO]: 2, 29: 1 } });
  const line = trio.json.items?.find((i) => i.id === TRIO);
  ok('5. a Trio with 2 Lalo still adds', trio.status < 400 && /2 × Lalo/.test(line?.item_data?.[0]?.value ?? ''), line?.item_data?.[0]?.value ?? trio.json.message);
  const before = laloStock();
  const orderId = wp(`
    $o = wc_create_order();
    $i = new WC_Order_Item_Product();
    $i->set_product( wc_get_product( ${TRIO} ) );
    $i->set_quantity( 1 );
    $i->set_subtotal( 20 ); $i->set_total( 20 );
    $i->add_meta_data( 'Composition', '2 × Lalo, 1 × Chayotte', true );
    $i->add_meta_data( '_safrozen_mix', array( ${LALO} => 2, 29 => 1 ), true );
    $o->add_item( $i ); $o->set_billing_email( 'showcase.test@exemple.com' ); $o->calculate_totals(); $o->save();
    // As a real order: the status change lowers the stock and sets Woo's "stock reduced" flag, which a cancel needs.
    $o->update_status( 'on-hold' );
    echo $o->get_id();`);
  const after = laloStock();
  wp(`$o = wc_get_order(${orderId}); $o->update_status('cancelled'); $o->delete(true);`);
  ok('5. an order of it lowers Lalo by 2, cancelling gives them back', after === before - 2 && laloStock() === before, `${before} → ${after} → ${laloStock()}`);

  /* 6. Switch off: back to normal. */
  showcase(false);
  await page.goto(`${H}/boutique/`);
  const back = $('.product-card').filter({ hasText: 'au Lalo' });
  ok('6. switch off: the card has its price and quick add again', (await back.locator('.price').count()) === 1 && (await back.locator('[data-add-to-cart]').count()) === 1);
  await page.goto(H + LALO_PAGE);
  ok('6. switch off: the page has its price and form again', (await $('form[data-add-form]').count()) === 1 && (await $('.product__price').count()) === 1);
} finally {
  showcase(false);
  await browser.close();
}

if (failures.length) {
  console.error(`\n${failures.length} failure(s): ${failures.join(', ')}`);
  process.exit(1);
}
console.log('\nShowcase products are shown, never sold alone, and still fill the combos.');
