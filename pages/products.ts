/** Product keys used by the page objects, mapped to the slug Sauce Demo uses in data-test ids. */
export const PRODUCTS = {
  backpack: 'sauce-labs-backpack',
  bikeLight: 'sauce-labs-bike-light',
  boltTShirt: 'sauce-labs-bolt-t-shirt',
  fleeceJacket: 'sauce-labs-fleece-jacket',
  onesie: 'sauce-labs-onesie',
  redTShirt: 'test.allthethings()-t-shirt-(red)',
} as const;

export type ProductKey = keyof typeof PRODUCTS;

export const PASSWORD = 'secret_sauce';

/** Turns a price label such as "$29.99" or "Item total: $29.99" into a number. */
export function parsePrice(text: string | null): number {
  const match = (text ?? '').match(/(\d+(?:\.\d+)?)/);
  if (!match) throw new Error(`No price found in "${text}"`);
  return Number(match[1]);
}
