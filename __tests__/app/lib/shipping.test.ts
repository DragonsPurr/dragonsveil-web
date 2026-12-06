import {
  parseCountryList,
  productShippingRates,
  resolveShippingRates,
  shipToCountries,
  siteShippingRates,
} from '@/app/lib/shipping';

describe('parseCountryList / shipToCountries', () => {
  it('uppercases, de-duplicates and drops invalid codes', () => {
    expect(parseCountryList(' ca, US ,us, usa, , 1x')).toEqual(['CA', 'US']);
  });

  it('defaults to Canada', () => {
    expect(shipToCountries({})).toEqual(['CA']);
    expect(shipToCountries({ SHOP_SHIP_TO_COUNTRIES: ' , ' })).toEqual(['CA']);
    expect(shipToCountries({ SHOP_SHIP_TO_COUNTRIES: 'CA,US' })).toEqual(['CA', 'US']);
  });
});

describe('productShippingRates', () => {
  it('reads per-country keys and treats the old key as Canada', () => {
    expect(
      productShippingRates({ shipping_rates: 'shr_a,shr_b', shipping_rates_us: ' shr_us ', brand: 'x' })
    ).toEqual({ CA: ['shr_a', 'shr_b'], US: ['shr_us'] });
  });

  it('prefers shipping_rates_ca over the old key', () => {
    expect(productShippingRates({ shipping_rates: 'shr_old', shipping_rates_ca: 'shr_new' })).toEqual({
      CA: ['shr_new'],
    });
  });

  it('ignores empty values and other metadata', () => {
    expect(productShippingRates({ shipping_rates_us: ' , ', shipping_rates_usa: 'shr_x' })).toEqual({});
    expect(productShippingRates(undefined)).toEqual({});
  });
});

describe('siteShippingRates', () => {
  it('reads STRIPE_SHIPPING_RATES_<country>', () => {
    expect(siteShippingRates('US', { STRIPE_SHIPPING_RATES_US: 'shr_us1,shr_us2' })).toEqual(['shr_us1', 'shr_us2']);
  });

  it('falls back to STRIPE_DEFAULT_SHIPPING_RATES for Canada only', () => {
    const env = { STRIPE_DEFAULT_SHIPPING_RATES: 'shr_default' };
    expect(siteShippingRates('CA', env)).toEqual(['shr_default']);
    expect(siteShippingRates('US', env)).toEqual([]);
    expect(siteShippingRates('CA', { ...env, STRIPE_SHIPPING_RATES_CA: 'shr_ca' })).toEqual(['shr_ca']);
  });
});

describe('resolveShippingRates', () => {
  const env = { STRIPE_SHIPPING_RATES_CA: 'shr_ca', STRIPE_SHIPPING_RATES_US: 'shr_us' };
  const mask = { shippingRatesByCountry: {} };
  const canvas = { shippingRatesByCountry: { CA: ['shr_ca_large'], US: ['shr_us_large'] } };
  const canadaOnlyCanvas = { shippingRatesByCountry: { CA: ['shr_ca_large'] } };

  it('uses the site rates for the destination', () => {
    expect(resolveShippingRates('CA', [mask], env)).toEqual(['shr_ca']);
    expect(resolveShippingRates('US', [mask], env)).toEqual(['shr_us']);
  });

  it("uses the first cart item's own rates for that destination", () => {
    expect(resolveShippingRates('CA', [mask, canvas], env)).toEqual(['shr_ca_large']);
    expect(resolveShippingRates('US', [mask, canvas], env)).toEqual(['shr_us_large']);
  });

  it("falls back to the site rates when an item has no rates for that country", () => {
    expect(resolveShippingRates('US', [canadaOnlyCanvas], env)).toEqual(['shr_us']);
  });

  it('returns nothing for a country without rates, and caps the list at 5', () => {
    expect(resolveShippingRates('GB', [mask], env)).toEqual([]);
    expect(resolveShippingRates('CA', [mask], { STRIPE_SHIPPING_RATES_CA: 'a,b,c,d,e,f' })).toHaveLength(5);
  });
});
