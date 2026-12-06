/**
 * Seeds Stripe TEST-mode fixtures for the shop. Never runs against live mode.
 *
 *   node --env-file=.env.local scripts/seed-test-shop.mts
 *
 * Safe to re-run: fixtures are found by metadata (`fixture=dv-shop-seed`) and updated in
 * place, and archived fixture products (e.g. a sold one-of-a-kind) are reactivated.
 * Only fixture objects are touched. Prints object IDs, never keys.
 *
 * This script is not imported by the app and is not part of the Next.js bundle.
 */
import { deflateSync } from 'node:zlib';
import Stripe from 'stripe';

const FIXTURE = 'dv-shop-seed';

type RateSpec = { key: string; name: string; amount: number; min: number; max: number };
type ProductSpec = {
  key: string;
  name: string;
  description: string;
  amount: number;
  brand: string;
  metadata: Record<string, string>;
  colours: Array<[number, number, number]>;
  /** Sizes sold as extra prices. `defaultSize` names the default price. */
  defaultSize?: string;
  sizes?: Array<{ key: string; nickname: string; amount: number }>;
};

const SMALL_RATES: RateSpec[] = [
  { key: 'small-standard', name: 'Standard parcel (test)', amount: 1500, min: 3, max: 8 },
  { key: 'small-express', name: 'Express parcel (test)', amount: 2500, min: 1, max: 3 },
];
const LARGE_RATES: RateSpec[] = [
  { key: 'large-standard', name: 'Large parcel, standard (test)', amount: 4500, min: 5, max: 10 },
  { key: 'large-express', name: 'Large parcel, express (test)', amount: 7500, min: 2, max: 4 },
];
const US_SMALL_RATES: RateSpec[] = [
  { key: 'us-small-standard', name: 'US parcel, standard (test)', amount: 3000, min: 5, max: 10 },
  { key: 'us-small-express', name: 'US parcel, express (test)', amount: 5500, min: 2, max: 4 },
];
const US_LARGE_RATES: RateSpec[] = [
  { key: 'us-large-standard', name: 'US large parcel, standard (test)', amount: 9000, min: 7, max: 14 },
];

function products(largeRateIds: string[], usLargeRateIds: string[]): ProductSpec[] {
  return [
    {
      key: 'mask',
      name: 'Test Masquerade Mask',
      description: 'Test fixture. Leather masquerade mask, hand-painted.',
      amount: 4500,
      brand: 'dragonsveil',
      metadata: { handle: 'test-masquerade-mask', category: 'masks' },
      colours: [[120, 10, 10], [60, 0, 0]],
    },
    {
      key: 'earrings',
      name: 'Test Dragon Scale Earrings',
      description: 'Test fixture. Dragon scale earrings.',
      amount: 2800,
      brand: 'dragonsveil',
      metadata: { handle: 'test-dragon-scale-earrings', category: 'jewellery' },
      colours: [[150, 20, 30]],
    },
    {
      key: 'one-of-a-kind',
      name: 'Test One-of-a-Kind Dragon Mask',
      description: 'Test fixture. A single handmade piece.',
      amount: 6500,
      brand: 'dragonsveil',
      metadata: { handle: 'test-one-of-a-kind-dragon-mask', category: 'masks', one_of_a_kind: 'true' },
      colours: [[90, 0, 20]],
    },
    {
      key: 'canvas',
      name: 'Test Canvas Commission',
      description: 'Test fixture. Oversized canvas in three sizes, with its own shipping rates.',
      amount: 13000,
      defaultSize: '18×24',
      sizes: [
        { key: 'canvas-12x16', nickname: '12×16', amount: 9000 },
        { key: 'canvas-24x36', nickname: '24×36', amount: 19000 },
      ],
      brand: 'dragonsveil',
      metadata: {
        handle: 'test-canvas-commission',
        category: 'commissions',
        shipping_rates: largeRateIds.join(','),
        shipping_rates_us: usLargeRateIds.join(','),
      },
      colours: [[40, 0, 0]],
    },
    {
      key: 'other-brand',
      name: 'Test Hipster Donut Tee',
      description: 'Test fixture for another brand. Must never appear in the Dragon’s Veil shop.',
      amount: 3000,
      brand: 'hipsterdonut',
      metadata: { handle: 'test-hipster-donut-tee', category: 'apparel' },
      colours: [[200, 120, 40]],
    },
  ];
}

/** A solid-colour 600×600 PNG, so no image host or image library is needed. */
function solidPng([r, g, b]: [number, number, number], size = 600): Buffer {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (buf: Buffer) => {
    let c = 0xffffffff;
    for (const byte of buf) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const sum = Buffer.alloc(4);
    sum.writeUInt32BE(crc(body));
    return Buffer.concat([len, body, sum]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8; // bit depth
  header[9] = 2; // truecolour RGB
  const row = Buffer.alloc(1 + size * 3);
  for (let x = 0; x < size; x++) row.set([r, g, b], 1 + x * 3);
  const raw = Buffer.concat(Array.from({ length: size }, () => row));
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

async function imageUrl(stripe: Stripe, colour: [number, number, number], name: string): Promise<string> {
  const file = await stripe.files.create({
    purpose: 'business_logo',
    file: { data: solidPng(colour), name: `${name}.png`, type: 'image/png' },
  });
  const link = await stripe.fileLinks.create({ file: file.id });
  if (!link.url) throw new Error(`No public URL for file ${file.id}`);
  return link.url;
}

async function upsertShippingRate(stripe: Stripe, spec: RateSpec): Promise<string> {
  for await (const rate of stripe.shippingRates.list({ limit: 100 })) {
    if (rate.metadata?.fixture === FIXTURE && rate.metadata?.fixture_key === spec.key) {
      if (!rate.active) await stripe.shippingRates.update(rate.id, { active: true });
      return rate.id;
    }
  }
  const rate = await stripe.shippingRates.create({
    display_name: spec.name,
    type: 'fixed_amount',
    fixed_amount: { amount: spec.amount, currency: 'cad' },
    tax_behavior: 'exclusive',
    tax_code: 'txcd_92010001', // shipping
    delivery_estimate: {
      minimum: { unit: 'business_day', value: spec.min },
      maximum: { unit: 'business_day', value: spec.max },
    },
    metadata: { fixture: FIXTURE, fixture_key: spec.key },
  });
  return rate.id;
}

async function upsertProduct(stripe: Stripe, spec: ProductSpec): Promise<Stripe.Product> {
  let existing: Stripe.Product | undefined;
  for await (const p of stripe.products.list({ limit: 100, expand: ['data.default_price'] })) {
    if (p.metadata?.fixture === FIXTURE && p.metadata?.fixture_key === spec.key) {
      existing = p;
      break;
    }
  }
  const metadata = { ...spec.metadata, brand: spec.brand, fixture: FIXTURE, fixture_key: spec.key };

  if (existing) {
    const price = existing.default_price;
    const priceOk =
      price && typeof price !== 'string' && price.active && price.unit_amount === spec.amount;
    let defaultPrice = priceOk ? price.id : undefined;
    if (!defaultPrice) {
      const created = await stripe.prices.create({
        product: existing.id,
        currency: 'cad',
        unit_amount: spec.amount,
        tax_behavior: 'exclusive',
      });
      defaultPrice = created.id;
    }
    return stripe.products.update(existing.id, {
      active: true,
      name: spec.name,
      description: spec.description,
      metadata,
      default_price: defaultPrice,
    });
  }

  const images: string[] = [];
  for (const [i, colour] of spec.colours.entries()) {
    images.push(await imageUrl(stripe, colour, `${spec.key}-${i + 1}`));
  }
  return stripe.products.create({
    name: spec.name,
    description: spec.description,
    images,
    tax_code: 'txcd_99999999', // general tangible goods
    metadata,
    default_price_data: { currency: 'cad', unit_amount: spec.amount, tax_behavior: 'exclusive' },
  });
}

/** Makes the product's extra size prices exist (found by metadata) and names the default price. */
async function upsertSizes(stripe: Stripe, product: Stripe.Product, spec: ProductSpec) {
  if (!spec.sizes?.length) return;
  const defaultId = typeof product.default_price === 'string' ? product.default_price : product.default_price?.id;
  if (defaultId && spec.defaultSize) await stripe.prices.update(defaultId, { nickname: spec.defaultSize });

  const existing = new Map<string, Stripe.Price>();
  for await (const price of stripe.prices.list({ product: product.id, limit: 100 })) {
    if (price.metadata?.fixture === FIXTURE && price.metadata.fixture_key) existing.set(price.metadata.fixture_key, price);
  }
  for (const size of spec.sizes) {
    const found = existing.get(size.key);
    if (found && found.unit_amount === size.amount) {
      await stripe.prices.update(found.id, { active: true, nickname: size.nickname });
      continue;
    }
    if (found) await stripe.prices.update(found.id, { active: false });
    await stripe.prices.create({
      product: product.id,
      currency: 'cad',
      unit_amount: size.amount,
      tax_behavior: 'exclusive',
      nickname: size.nickname,
      metadata: { fixture: FIXTURE, fixture_key: size.key },
    });
  }
}

async function reportTax(stripe: Stripe) {
  try {
    const settings = await stripe.tax.settings.retrieve();
    const registrations = await stripe.tax.registrations.list({ status: 'active', limit: 100 });
    const canadian = registrations.data.filter((r) => r.country === 'CA');
    console.log(`\nStripe Tax status: ${settings.status}`);
    console.log(`Origin address: ${settings.head_office?.address?.country ?? 'not set'}`);
    console.log(
      canadian.length > 0
        ? `Canadian registrations: ${canadian.map((r) => r.country_options?.ca?.type ?? 'unknown').join(', ')}`
        : 'Canadian registrations: none (checkout will not charge GST/HST)'
    );
    if (settings.status !== 'active') {
      console.log('Stripe Tax is not active in this account. Set it up in the Dashboard; this script does not change tax settings.');
    }
  } catch (err) {
    console.log(`\nCould not read Stripe Tax settings: ${(err as Error).message}`);
  }
}

async function main() {
  const key = process.env.STRIPE_SECRET_KEY?.trim() ?? '';
  if (!/^(sk|rk)_test_/.test(key)) {
    console.error('Refusing to run: STRIPE_SECRET_KEY must be a test-mode key (sk_test_ or rk_test_).');
    process.exit(1);
  }
  const stripe = new Stripe(key, { appInfo: { name: 'dragonsveil-web seed-test-shop' } });

  const balance = await stripe.balance.retrieve();
  if (balance.livemode) {
    console.error('Refusing to run: the key reports livemode=true.');
    process.exit(1);
  }

  const smallRateIds: string[] = [];
  for (const spec of SMALL_RATES) smallRateIds.push(await upsertShippingRate(stripe, spec));
  const largeRateIds: string[] = [];
  for (const spec of LARGE_RATES) largeRateIds.push(await upsertShippingRate(stripe, spec));
  const usSmallRateIds: string[] = [];
  for (const spec of US_SMALL_RATES) usSmallRateIds.push(await upsertShippingRate(stripe, spec));
  const usLargeRateIds: string[] = [];
  for (const spec of US_LARGE_RATES) usLargeRateIds.push(await upsertShippingRate(stripe, spec));

  console.log('Products:');
  for (const spec of products(largeRateIds, usLargeRateIds)) {
    const product = await upsertProduct(stripe, spec);
    await upsertSizes(stripe, product, spec);
    console.log(`  ${product.id}  ${spec.brand.padEnd(12)} ${spec.name}`);
  }

  console.log('\nAdd to .env.local:');
  console.log(`SHOP_SHIP_TO_COUNTRIES=CA,US`);
  console.log(`STRIPE_SHIPPING_RATES_CA=${smallRateIds.join(',')}`);
  console.log(`STRIPE_SHIPPING_RATES_US=${usSmallRateIds.join(',')}`);
  console.log(`(canvas rates: Canada ${largeRateIds.join(',')}; US ${usLargeRateIds.join(',')})`);

  await reportTax(stripe);
}

main().catch((err) => {
  console.error((err as Error).message);
  process.exit(1);
});
