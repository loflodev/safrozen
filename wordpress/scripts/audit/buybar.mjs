/*
 * The phones' buy bar must always say the same amount as the cart (CLAUDE.md §16):
 * the product page's price × quantity, the cart's "Total estimé" and the
 * checkout's total, through adds, quantity changes, Back and a promo code.
 *
 *   npm run buybar                                    (safrozen.local)
 *   AUDIT_URL=https://site.safrozen.com npm run buybar  (staging)
 *
 * Each run starts with an empty cart (a fresh browser) and places no order. Exits 1 on any mismatch.
 *
 * It needs a flavour sold alone (a quantity field). It takes the first shop card with a quick add; when every flavour
 * is "Vitrine seulement" it turns Aubergine's switch off for the run on Local (WP-CLI) and puts it back after. Elsewhere
 * it stops and says so.
 */
import { existsSync } from 'node:fs';
import { chromium } from 'playwright';
import { CHROME, H } from './pages.mjs';
import { showcase } from './wp.mjs';

// The packs are combos, with a flavour picker instead of a quantity (combo.mjs): the test needs a single flavour.
const AUBERGINE = 26;
const LOCAL = H.includes('safrozen.local');
const COUPON = 'BIENVENUE10';
const MAC_CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

// "72,00 $" → 72
const amount = (text) => Number(String(text).replace(/[^\d,.-]/g, '').replace(',', '.'));
const failures = [];
function check(name, actual, expected) {
  const ok = Math.abs(actual - expected) < 0.005;
  console.log(`${ok ? '✓' : '✗'} ${name}: ${actual}${ok ? '' : ` (expected ${expected})`}`);
  if (!ok) failures.push(name);
}

const browser = await chromium.launch({ executablePath: CHROME ?? (existsSync(MAC_CHROME) ? MAC_CHROME : undefined) });
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, ignoreHTTPSErrors: true });
page.on('pageerror', (e) => failures.push(`page error: ${e.message}`));
const $ = (s) => page.locator(s);
const bar = (which) => $(`[data-buy-bar="${which}"] .buy-bar__price`).innerText().then(amount);
const qty = () => $('#qty').inputValue().then(Number);

// A flavour sold alone: a shop card with a quick add (not "Composer", not a showcase card).
const soldAlone = async () => {
  await page.goto(`${H}/boutique/`);
  return page.locator('.product-card:has([data-add-to-cart]) a.product-card__link, .product-card:has([data-add-to-cart]) h2 a, .product-card:has([data-add-to-cart]) h3 a').first().getAttribute('href').catch(() => null);
};
let PRODUCT = await soldAlone();
let restore = null;
if (!PRODUCT && LOCAL && showcase(AUBERGINE)) {
  showcase(AUBERGINE, false);
  restore = () => showcase(AUBERGINE, true);
  PRODUCT = await soldAlone();
}
if (!PRODUCT) {
  console.error('No flavour is sold alone (every one is "Vitrine seulement"): nothing to test on a product page.');
  await browser.close();
  process.exit(1);
}
process.on('exit', () => restore?.());
console.log(`product: ${PRODUCT}`);

/* 1. Product page: price × quantity. */
await page.goto(PRODUCT.startsWith('http') ? PRODUCT : H + PRODUCT);
const unit = await bar('product');
check('product, quantity 1', unit, unit);
await $('form[data-add-form] [data-step="1"]').click();
await $('form[data-add-form] [data-step="1"]').click();
check('product, + + (quantity 3)', await bar('product'), unit * (await qty()));
await $('form[data-add-form] [data-step="-1"]').click();
check('product, − (quantity 2)', await bar('product'), unit * (await qty()));
await $('#qty').fill('4');
await $('#qty').dispatchEvent('input');
await $('#qty').blur();
check('product, typed quantity 4', await bar('product'), unit * (await qty()));
await $('form[data-add-form] [data-step="-1"]').click();
await $('form[data-add-form] [data-step="-1"]').click();
const added = await qty();
check(`product, quantity ${added} before adding`, await bar('product'), unit * added);

/* 2. Add → cart: the cart bar is the summary's estimate, and the line has the quantity added. */
await $('[data-buy-bar="product"] .buy-bar__action').click();
await page.waitForURL(/panier/, { timeout: 15000 });
const summaryTotal = () => $('.cart__aside .summary__total .price, .summary__total .price').first().innerText().then(amount);
check('cart bar = summary total', await bar('cart'), await summaryTotal());
check(`cart line quantity = ${added}`, Number(await $('.cart .stepper__input, input[name^="cart"][name$="[qty]"]').first().inputValue()), added);

/* 3. Back to the product page: the field and the bar agree (they parted ways after an add once). */
await page.goBack();
await page.waitForTimeout(600);
check('product after Back: bar = price × field', await bar('product'), unit * (await qty()));
await page.goForward();
await page.waitForURL(/panier/);

/* 4a. Cart: a quantity change posts the cart; the bar follows the new total. */
await $('.cart [data-step="1"]').first().click();
await page.waitForLoadState('load');
await page.waitForTimeout(1500); // the stepper posts once it rests, then the page reloads
check('cart after + : bar = summary total', await bar('cart'), await summaryTotal());

/* 4b. Checkout: the bar is the summary's total at load and after each refresh. */
await page.goto(`${H}/commande/`);
await page.waitForTimeout(800);
const checkoutTotal = () => $('#order_review .summary__total .price').innerText().then(amount);
check('checkout load: bar = total', await bar('checkout'), await checkoutTotal());
const coupon = $('form[data-coupon-form] #coupon_code');
if (await coupon.isVisible().catch(() => false)) {
  const before = await checkoutTotal();
  await coupon.fill(COUPON);
  await $('form[data-coupon-form] [type="submit"]').click();
  await page.waitForFunction((t) => {
    const el = document.querySelector('#order_review .summary__total .price');
    return el && el.textContent && !el.textContent.includes(String(t).replace('.', ','));
  }, before.toFixed(2), { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(800);
  const after = await checkoutTotal();
  // A code that didn't apply would leave both equal and prove nothing: the total must have dropped.
  // (On phones it once didn't: the bar slid back under the finger and swallowed "Appliquer".)
  const dropped = after < before;
  console.log(`${dropped ? '✓' : '✗'} checkout: ${COUPON} applied (${before} → ${after})`);
  if (!dropped) failures.push(`${COUPON} not applied`);
  check(`checkout after ${COUPON}: bar = total`, await bar('checkout'), after);
} else {
  console.log(`- checkout coupon: no coupon field, skipped`);
}

await browser.close();
if (failures.length) {
  console.error(`\n${failures.length} mismatch(es): ${failures.join(', ')}`);
  process.exit(1);
}
console.log('\nThe buy bar matches the cart everywhere.');
