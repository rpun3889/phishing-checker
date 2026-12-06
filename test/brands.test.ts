import { describe, expect, it } from 'vitest';
import { brandInSubdomain, brandsMentioned, lookalikeOf } from '../src/brands.js';

describe('lookalikeOf', () => {
  it.each([
    ['paypa1.com', 'PayPal', 'homoglyph'],
    ['rnicrosoft.com', 'Microsoft', 'homoglyph'],
    ['paypal.top', 'PayPal', 'homoglyph'],
    ['linkedln.com', 'LinkedIn', 'typo'],
    ['secure-paypal-login.com', 'PayPal', 'brand-in-name'],
  ])('%s imitates %s', (domain, brand, kind) => {
    expect(lookalikeOf(domain)).toMatchObject({ brand: { name: brand }, kind });
  });

  it.each(['paypal.com', 'amazon.co.uk', 'github.io', 'example.com', 'northwind-energy.com', 'upstate-plumbing.com'])(
    '%s is left alone',
    (domain) => {
      expect(lookalikeOf(domain)).toBeUndefined();
    },
  );
});

describe('brandInSubdomain', () => {
  it('catches a full brand domain used as a subdomain', () => {
    expect(brandInSubdomain('paypal.com.account-verify.net')).toMatchObject({ brand: { name: 'PayPal' }, fullDomain: true });
  });

  it('ignores the brand on its own domains', () => {
    expect(brandInSubdomain('docs.google.com')).toBeUndefined();
    expect(brandInSubdomain('microsoft.sharepoint.com')).toBeUndefined();
  });
});

describe('brandsMentioned', () => {
  it('needs a service word before treating an everyday word as a brand', () => {
    expect(brandsMentioned('Chase Smith').map((b) => b.name)).toEqual([]);
    expect(brandsMentioned('Chase Security').map((b) => b.name)).toEqual(['Chase']);
    expect(brandsMentioned('an apple a day')).toEqual([]);
  });
});
