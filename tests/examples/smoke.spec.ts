import { test, expect } from '@playwright/test';
import { LoginPage, InventoryPage, CartPage, CheckoutInfoPage, CheckoutOverviewPage, CheckoutCompletePage } from '../../pages';

// A hand-written check that the page objects match the site. Generated tests live in tests/generated.
test('SMOKE – standard_user buys one product end to end', async ({ page }) => {
  const login = new LoginPage(page);
  const inventory = new InventoryPage(page);
  const cart = new CartPage(page);
  const info = new CheckoutInfoPage(page);
  const overview = new CheckoutOverviewPage(page);
  const complete = new CheckoutCompletePage(page);

  await login.goto();
  await login.login('standard_user');
  await expect(page).toHaveURL(/inventory\.html/);
  await expect(inventory.title).toHaveText('Products');
  await expect(inventory.items).toHaveCount(6);

  await inventory.addToCart('backpack');
  await expect(inventory.cartBadge).toHaveText('1');
  await inventory.openCart();
  await expect(cart.items).toHaveCount(1);

  await cart.checkout();
  await info.fill('Irena', 'Tester', '12345');
  await info.continue();
  const subtotal = await overview.subtotal();
  expect(await overview.tax()).toBeCloseTo(subtotal * 0.08, 2);
  await overview.finish();
  await expect(complete.header).toHaveText('Thank you for your order!');
});
