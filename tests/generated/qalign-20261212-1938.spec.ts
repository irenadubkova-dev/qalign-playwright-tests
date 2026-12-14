import { test, expect } from '@playwright/test';
import { LoginPage, InventoryPage, CartPage, CheckoutInfoPage, CheckoutOverviewPage, CheckoutCompletePage, parsePrice } from '../../pages';

const inventoryUrl = /\/inventory\.html$/;
const cartUrl = /\/cart\.html$/;
const checkoutInfoUrl = /\/checkout-step-one\.html$/;
const checkoutOverviewUrl = /\/checkout-step-two\.html$/;
const backpack = 'Sauce Labs Backpack';
const bikeLight = 'Sauce Labs Bike Light';
const productKeys = ['backpack', 'bikeLight', 'boltTShirt', 'fleeceJacket', 'onesie', 'redTShirt'] as const;

test.describe('PRD-01a', () => {
  for (const { code, user, title } of [
    { code: 'TC-001', user: 'standard_user', title: 'Logs in with valid credentials' },
    { code: 'TC-002', user: 'problem_user', title: 'Logs in with valid credentials as problem_user' },
  ]) {
    test(`${code} – ${title}`, async ({ page }) => {
      const login = new LoginPage(page);
      const inventory = new InventoryPage(page);
      await login.goto();
      await expect(login.username).toBeVisible();
      await expect(login.password).toBeVisible();
      await expect(login.loginButton).toBeVisible();
      await login.login(user);
      await expect(inventory.title).toHaveText('Products');
      await expect(login.error).toBeHidden();
    });
  }
});

test.describe('PRD-01b', () => {
  test('TC-003 – Opens the Products page after login', async ({ page }) => {
    const login = new LoginPage(page);
    await login.goto();
    await login.login('standard_user');
    await expect(page).toHaveURL(inventoryUrl);
    await expect(new InventoryPage(page).title).toHaveText('Products');
  });
});

test.describe('PRD-02', () => {
  test('TC-004 – Shows an error when the username is missing', async ({ page }) => {
    const login = new LoginPage(page);
    await login.goto();
    await expect(login.username).toHaveValue('');
    await login.password.fill('secret_sauce');
    await login.loginButton.click();
    await expect(login.loginButton).toBeVisible();
    await expect(login.error).toHaveText('Epic sadface: Username is required');
  });
});

test.describe('PRD-03', () => {
  test('TC-005 – Shows an error when the password is missing', async ({ page }) => {
    const login = new LoginPage(page);
    await login.goto();
    await expect(login.password).toHaveValue('');
    await login.username.fill('standard_user');
    await login.loginButton.click();
    await expect(login.loginButton).toBeVisible();
    await expect(login.error).toHaveText('Epic sadface: Password is required');
  });
});

test.describe('PRD-04', () => {
  test('TC-006 – Rejects invalid login credentials', async ({ page }) => {
    const login = new LoginPage(page);
    await login.goto();
    await login.login('standard_user', 'wrong_password');
    await expect(login.loginButton).toBeVisible();
    await expect(login.error).toHaveText('Epic sadface: Username and password do not match any user in this service');
  });
});

test.describe('PRD-05a', () => {
  test('TC-007 – Prevents a locked-out user from logging in', async ({ page }) => {
    const login = new LoginPage(page);
    await login.goto();
    await login.login('locked_out_user');
    await expect(login.error).toBeVisible();
    await expect(login.username).toBeVisible();
    await expect(login.password).toBeVisible();
    await expect(page).not.toHaveURL(inventoryUrl);
  });
});

test.describe('PRD-05b', () => {
  test('TC-008 – Shows the locked-out user message', async ({ page }) => {
    const login = new LoginPage(page);
    await login.goto();
    await login.login('locked_out_user');
    await expect(login.error).toHaveText('Epic sadface: Sorry, this user has been locked out.');
  });
});

test.describe('PRD-08a', () => {
  test('TC-009 – Offers Logout in the side menu and ends the session', async ({ page }) => {
    const login = new LoginPage(page);
    const inventory = new InventoryPage(page);
    await login.goto();
    await login.login('standard_user');
    await expect(page).toHaveURL(inventoryUrl);
    await inventory.openMenu();
    for (const [link, label] of [
      [inventory.allItemsLink, 'All Items'],
      [inventory.aboutLink, 'About'],
      [inventory.logoutLink, 'Logout'],
      [inventory.resetLink, 'Reset App State'],
    ] as const) {
      await expect(link).toBeVisible();
      await expect(link).toHaveText(label);
    }
    await inventory.logoutLink.click();
    await expect(login.loginButton).toBeVisible();
    await inventory.goto();
    await expect(inventory.title).toBeHidden();
    await expect(inventory.items).toHaveCount(0);
  });
});

test.describe('PRD-08b', () => {
  test('TC-010 – Returns to the login screen after Logout', async ({ page }) => {
    const login = new LoginPage(page);
    const inventory = new InventoryPage(page);
    await login.goto();
    await login.login('standard_user');
    await expect(page).toHaveURL(inventoryUrl);
    await inventory.openMenu();
    await inventory.logoutLink.click();
    await expect(login.username).toBeVisible();
    await expect(login.password).toBeVisible();
    await expect(login.loginButton).toBeVisible();
  });
});

test.describe('PRD-09a', () => {
  test('TC-011 – Displays exactly six products in the catalog', async ({ page }) => {
    const login = new LoginPage(page);
    const inventory = new InventoryPage(page);
    await login.goto();
    await login.login('standard_user');
    await inventory.goto();
    await expect(inventory.title).toHaveText('Products');
    await expect(inventory.items).toHaveCount(6);
    for (let index = 0; index < 6; index++) {
      await expect(inventory.items.nth(index)).toBeVisible();
    }
  });
});

test.describe('PRD-09b', () => {
  test('TC-012 – Matches product card details to the reference catalog', async ({ page }) => {
    test.fixme(true, 'Approved reference names, descriptions, and prices were not supplied.');
    const login = new LoginPage(page);
    const inventory = new InventoryPage(page);
    await login.goto();
    await login.login('standard_user');
    await inventory.goto();
    await expect(inventory.items).toHaveCount(6);
    await expect(inventory.itemImages).toHaveCount(6);
    for (let index = 0; index < 6; index++) {
      const image = inventory.itemImages.nth(index);
      await expect(image).toBeVisible();
      await expect.poll(() => image.evaluate((element) => {
        const img = element as HTMLImageElement;
        return img.complete && img.naturalWidth > 0;
      })).toBe(true);
    }
  });
});

test.describe('PRD-09c', () => {
  test('TC-013 – Enables Add to cart for every unselected product', async ({ page }) => {
    const login = new LoginPage(page);
    const inventory = new InventoryPage(page);
    await login.goto();
    await login.login('standard_user');
    await inventory.goto();
    await expect(inventory.cartBadge).toBeHidden();
    await expect(inventory.items).toHaveCount(6);
    for (const key of productKeys) {
      const button = inventory.addToCartButton(key);
      await expect(button).toBeVisible();
      await expect(button).toHaveText('Add to cart');
      await expect(button).toBeEnabled();
    }
  });
});

test.describe('PRD-10a', () => {
  test('TC-014 – Sorts products by name in both directions', async ({ page }) => {
    const login = new LoginPage(page);
    const inventory = new InventoryPage(page);
    await login.goto();
    await login.login('standard_user');
    await expect(inventory.itemNames).toHaveCount(6);
    const names = await inventory.getNames();
    const ascending = [...names].sort((a, b) => a.localeCompare(b));
    const descending = [...ascending].reverse();
    await inventory.sortBy('za');
    await expect.poll(() => inventory.getNames()).toEqual(descending);
    await inventory.sortBy('az');
    await expect.poll(() => inventory.getNames()).toEqual(ascending);
  });
});

test.describe('PRD-10b', () => {
  test('TC-015 – Sorts prices numerically in both directions', async ({ page }) => {
    const login = new LoginPage(page);
    const inventory = new InventoryPage(page);
    await login.goto();
    await login.login('standard_user');
    await expect(inventory.itemPrices).toHaveCount(6);
    const prices = await inventory.getPrices();
    await inventory.sortBy('lohi');
    await expect.poll(() => inventory.getPrices()).toEqual([...prices].sort((a, b) => a - b));
    await inventory.sortBy('hilo');
    await expect.poll(() => inventory.getPrices()).toEqual([...prices].sort((a, b) => b - a));
  });
});

test.describe('PRD-12a', () => {
  for (const { code, user, title } of [
    { code: 'TC-016', user: 'standard_user', title: 'Replaces Add to cart with Remove after adding the backpack' },
    { code: 'TC-017', user: 'problem_user', title: 'Replaces Add to cart with Remove for problem_user' },
  ]) {
    test(`${code} – ${title}`, async ({ page }) => {
      const login = new LoginPage(page);
      const inventory = new InventoryPage(page);
      await login.goto();
      await login.login(user);
      await expect(inventory.cartBadge).toBeHidden();
      await inventory.addToCart('backpack');
      await expect(inventory.removeButton('backpack')).toBeVisible();
      await expect(inventory.removeButton('backpack')).toHaveText('Remove');
      await expect(inventory.addToCartButton('backpack')).toBeHidden();
    });
  }
});

test.describe('PRD-12b', () => {
  test('TC-018 – Increments the cart badge by one for each addition', async ({ page }) => {
    const login = new LoginPage(page);
    const inventory = new InventoryPage(page);
    await login.goto();
    await login.login('standard_user');
    await expect(inventory.cartBadge).toBeHidden();
    await inventory.addToCart('backpack');
    await expect(inventory.cartBadge).toHaveText('1');
    await inventory.addToCart('bikeLight');
    await expect(inventory.cartBadge).toHaveText('2');
  });
});

test.describe('PRD-13', () => {
  test('TC-019 – Updates the cart badge after a removal on Products', async ({ page }) => {
    const login = new LoginPage(page);
    const inventory = new InventoryPage(page);
    await login.goto();
    await login.login('standard_user');
    await inventory.addToCart('backpack');
    await inventory.addToCart('bikeLight');
    await expect(inventory.cartBadge).toHaveText('2');
    await inventory.removeFromCart('backpack');
    await expect(inventory.cartBadge).toHaveText('1');
  });

  test('TC-020 – Updates the cart badge and hides it after the last removal', async ({ page }) => {
    const login = new LoginPage(page);
    const inventory = new InventoryPage(page);
    const cart = new CartPage(page);
    await login.goto();
    await login.login('standard_user');
    await inventory.addToCart('backpack');
    await inventory.addToCart('bikeLight');
    await inventory.openCart();
    await expect(page).toHaveURL(cartUrl);
    await expect(inventory.cartBadge).toHaveText('2');
    await cart.remove('backpack');
    await expect(inventory.cartBadge).toHaveText('1');
    await cart.remove('bikeLight');
    await expect(inventory.cartBadge).toBeHidden();
  });
});

test.describe('PRD-14a', () => {
  test('TC-021 – Shows only the selected products with matching cart details', async ({ page }) => {
    const login = new LoginPage(page);
    const inventory = new InventoryPage(page);
    const cart = new CartPage(page);
    await login.goto();
    await login.login('standard_user');
    await expect(inventory.cartBadge).toBeHidden();
    await expect(inventory.itemNames).toHaveCount(6);
    const catalogNames = await inventory.getNames();
    const selected = [];
    for (const name of [backpack, bikeLight]) {
      const index = catalogNames.indexOf(name);
      expect(index, `${name} should be in the catalog`).toBeGreaterThanOrEqual(0);
      selected.push({
        name,
        description: (await inventory.itemDescriptions.nth(index).innerText()).trim(),
        price: parsePrice(await inventory.itemPrices.nth(index).innerText()),
      });
    }
    await inventory.addToCart('backpack');
    await inventory.addToCart('bikeLight');
    await inventory.openCart();
    await expect(page).toHaveURL(cartUrl);
    await expect(cart.title).toHaveText('Your Cart');
    await expect(cart.items).toHaveCount(2);
    await expect.poll(async () => (await cart.itemNames.allTextContents()).map((name) => name.trim()).sort()).toEqual([backpack, bikeLight].sort());
    await expect(cart.itemQuantities).toHaveText(['1', '1']);
    const cartNames = (await cart.itemNames.allTextContents()).map((name) => name.trim());
    for (const product of selected) {
      const index = cartNames.indexOf(product.name);
      expect(product.description).not.toBe('');
      await expect(cart.items.nth(index)).toContainText(product.description);
      await expect.poll(async () => parsePrice(await cart.itemPrices.nth(index).innerText())).toBeCloseTo(product.price, 2);
    }
  });
});

test.describe('PRD-14b', () => {
  test('TC-022 – Returns to Products using Continue Shopping', async ({ page }) => {
    const login = new LoginPage(page);
    const inventory = new InventoryPage(page);
    const cart = new CartPage(page);
    await login.goto();
    await login.login('standard_user');
    await inventory.openCart();
    await expect(page).toHaveURL(cartUrl);
    await cart.continueShopping();
    await expect(page).toHaveURL(inventoryUrl);
    await expect(inventory.title).toHaveText('Products');
  });
});

test.describe('PRD-15', () => {
  for (const { code, user, title } of [
    { code: 'TC-023', user: 'standard_user', title: 'Opens the checkout form from a cart with a product' },
    { code: 'TC-024', user: 'error_user', title: 'Opens the checkout form from a cart with a product as error_user' },
  ]) {
    test(`${code} – ${title}`, async ({ page }) => {
      const login = new LoginPage(page);
      const inventory = new InventoryPage(page);
      const cart = new CartPage(page);
      const info = new CheckoutInfoPage(page);
      await login.goto();
      await login.login(user);
      await inventory.addToCart('backpack');
      await inventory.openCart();
      await expect(cart.itemNames).toHaveText([backpack]);
      await expect(cart.checkoutButton).toBeVisible();
      await expect(cart.checkoutButton).toBeEnabled();
      await cart.checkout();
      await expect(info.title).toHaveText('Checkout: Your Information');
    });
  }
});

test.describe('PRD-16a', () => {
  test('TC-025 – Edits the first name without changing the last name', async ({ page }) => {
    const login = new LoginPage(page);
    const inventory = new InventoryPage(page);
    const cart = new CartPage(page);
    const info = new CheckoutInfoPage(page);
    await login.goto();
    await login.login('standard_user');
    await inventory.addToCart('backpack');
    await inventory.openCart();
    await cart.checkout();
    await expect(info.title).toHaveText('Checkout: Your Information');
    await expect(info.firstName).toHaveValue('');
    await expect(info.lastName).toHaveValue('');
    await info.fill('Dana', 'Cohen', '');
    await info.firstName.fill('Noa');
    await expect(info.firstName).toBeVisible();
    await expect(info.lastName).toBeVisible();
    await expect(info.firstName).toHaveValue('Noa');
    await expect(info.lastName).toHaveValue('Cohen');
  });
});

test.describe('PRD-16b', () => {
  test('TC-026 – Shows an error when the first name is missing', async ({ page }) => {
    const login = new LoginPage(page);
    const inventory = new InventoryPage(page);
    const cart = new CartPage(page);
    const info = new CheckoutInfoPage(page);
    await login.goto();
    await login.login('standard_user');
    await inventory.addToCart('backpack');
    await inventory.openCart();
    await cart.checkout();
    await info.fill('', 'Cohen', '12345');
    await info.continue();
    await expect(page).toHaveURL(checkoutInfoUrl);
    await expect(info.title).toHaveText('Checkout: Your Information');
    await expect(info.error).toHaveText('Error: First Name is required');
  });
});

test.describe('PRD-16c', () => {
  test('TC-027 – Shows an error when the last name is missing', async ({ page }) => {
    const login = new LoginPage(page);
    const inventory = new InventoryPage(page);
    const cart = new CartPage(page);
    const info = new CheckoutInfoPage(page);
    await login.goto();
    await login.login('standard_user');
    await inventory.addToCart('backpack');
    await inventory.openCart();
    await cart.checkout();
    await info.fill('Dana', '', '12345');
    await info.continue();
    await expect(page).toHaveURL(checkoutInfoUrl);
    await expect(info.title).toHaveText('Checkout: Your Information');
    await expect(info.error).toHaveText('Error: Last Name is required');
  });
});

test.describe('PRD-17', () => {
  test('TC-028 – Retains the ZIP or postal code after focus moves away', async ({ page }) => {
    const login = new LoginPage(page);
    const inventory = new InventoryPage(page);
    const cart = new CartPage(page);
    const info = new CheckoutInfoPage(page);
    await login.goto();
    await login.login('standard_user');
    await inventory.addToCart('backpack');
    await inventory.openCart();
    await cart.checkout();
    await expect(info.title).toHaveText('Checkout: Your Information');
    await expect(info.postalCode).toBeVisible();
    await info.postalCode.fill('12345');
    await info.firstName.focus();
    await expect(info.firstName).toBeFocused();
    await expect(info.postalCode).toHaveValue('12345');
  });
});

test.describe('PRD-18a', () => {
  test('TC-029 – Matches the order overview items and quantities to the cart', async ({ page }) => {
    const login = new LoginPage(page);
    const inventory = new InventoryPage(page);
    const cart = new CartPage(page);
    const info = new CheckoutInfoPage(page);
    const overview = new CheckoutOverviewPage(page);
    await login.goto();
    await login.login('standard_user');
    await inventory.addToCart('backpack');
    await inventory.addToCart('bikeLight');
    await inventory.openCart();
    await expect(page).toHaveURL(cartUrl);
    await expect(cart.items).toHaveCount(2);
    await expect(cart.itemNames).toHaveCount(2);
    await expect(cart.itemQuantities).toHaveText(['1', '1']);
    const cartNames = (await cart.itemNames.allTextContents()).map((name) => name.trim());
    expect([...cartNames].sort()).toEqual([backpack, bikeLight].sort());
    const cartQuantities = (await cart.itemQuantities.allTextContents()).map((quantity) => quantity.trim());
    await cart.checkout();
    await info.fill('Dana', 'Cohen', '12345');
    await info.continue();
    await expect(page).toHaveURL(checkoutOverviewUrl);
    await expect(overview.title).toHaveText('Checkout: Overview');
    await expect(overview.items).toHaveCount(2);
    await expect.poll(async () => (await overview.itemNames.allTextContents()).map((name) => name.trim()).sort()).toEqual([...cartNames].sort());
    const overviewNames = (await overview.itemNames.allTextContents()).map((name) => name.trim());
    for (const [index, name] of overviewNames.entries()) {
      const quantity = cartQuantities[cartNames.indexOf(name)];
      // Each overview row starts with its quantity followed by its product name.
      await expect(overview.items.nth(index)).toHaveText(new RegExp(`^\\s*${quantity}\\s*${name}`));
    }
  });
});

test.describe('PRD-18b', () => {
  test('TC-030 – Displays order totals in order and calculates them from the items', async ({ page }) => {
    const login = new LoginPage(page);
    const inventory = new InventoryPage(page);
    const cart = new CartPage(page);
    const info = new CheckoutInfoPage(page);
    const overview = new CheckoutOverviewPage(page);
    await login.goto();
    await login.login('standard_user');
    await inventory.addToCart('backpack');
    await inventory.addToCart('bikeLight');
    await inventory.openCart();
    await cart.checkout();
    await info.fill('Dana', 'Cohen', '12345');
    await info.continue();
    await expect(overview.title).toHaveText('Checkout: Overview');
    await expect(overview.items).toHaveCount(2);
    await expect(overview.itemPrices).toHaveCount(2);
    const prices = (await overview.itemPrices.allTextContents()).map(parsePrice);
    await expect(overview.subtotalLabel).toHaveText(/^Item total: \$\d+\.\d{2}$/);
    await expect(overview.taxLabel).toHaveText(/^Tax: \$\d+\.\d{2}$/);
    await expect(overview.totalLabel).toHaveText(/^Total: \$\d+\.\d{2}$/);
    await expect.poll(async () => {
      const [firstItem, lastItem, subtotal, tax, total] = await Promise.all([
        overview.items.first().boundingBox(),
        overview.items.last().boundingBox(),
        overview.subtotalLabel.boundingBox(),
        overview.taxLabel.boundingBox(),
        overview.totalLabel.boundingBox(),
      ]);
      return !!(firstItem && lastItem && subtotal && tax && total &&
        Math.max(firstItem.y + firstItem.height, lastItem.y + lastItem.height) <= subtotal.y &&
        subtotal.y < tax.y && tax.y < total.y);
    }).toBe(true);
    await expect.poll(() => overview.subtotal()).toBeCloseTo(prices.reduce((sum, price) => sum + price, 0), 2);
    const expectedTotal = (await overview.subtotal()) + (await overview.tax());
    await expect.poll(() => overview.total()).toBeCloseTo(expectedTotal, 2);
  });
});

test.describe('PRD-20a', () => {
  for (const { code, user, title } of [
    { code: 'TC-031', user: 'standard_user', title: 'Shows a thank-you message after Finish' },
    { code: 'TC-032', user: 'error_user', title: 'Shows a thank-you message after Finish as error_user' },
  ]) {
    test(`${code} – ${title}`, async ({ page }) => {
      test.fail(user === 'error_user', 'Known bug: error_user cannot complete the order after Finish');
      const login = new LoginPage(page);
      const inventory = new InventoryPage(page);
      const cart = new CartPage(page);
      const info = new CheckoutInfoPage(page);
      const overview = new CheckoutOverviewPage(page);
      const complete = new CheckoutCompletePage(page);
      await login.goto();
      await login.login(user);
      await inventory.addToCart('backpack');
      await inventory.openCart();
      await cart.checkout();
      await info.fill('Dana', 'Cohen', '12345');
      await info.continue();
      await expect(overview.title).toHaveText('Checkout: Overview');
      await expect(overview.items).toHaveCount(1);
      await overview.finish();
      await expect(complete.header).toHaveText('Thank you for your order!');
    });
  }
});

test.describe('PRD-20b', () => {
  test('TC-033 – Empties the cart after the order is completed', async ({ page }) => {
    const login = new LoginPage(page);
    const inventory = new InventoryPage(page);
    const cart = new CartPage(page);
    const info = new CheckoutInfoPage(page);
    const overview = new CheckoutOverviewPage(page);
    await login.goto();
    await login.login('standard_user');
    await inventory.addToCart('backpack');
    await inventory.addToCart('bikeLight');
    await inventory.openCart();
    await cart.checkout();
    await info.fill('Dana', 'Cohen', '12345');
    await info.continue();
    await expect(overview.title).toHaveText('Checkout: Overview');
    await expect(overview.items).toHaveCount(2);
    await overview.finish();
    await expect(page).toHaveURL(/\/checkout-complete\.html$/);
    await expect(inventory.cartBadge).toBeHidden();
    await inventory.openCart();
    await expect(page).toHaveURL(cartUrl);
    await expect(cart.title).toHaveText('Your Cart');
    await expect(cart.items).toHaveCount(0);
  });
});

test.describe('PRD-21', () => {
  test('TC-034 – Returns to the cart when checkout information is canceled', async ({ page }) => {
    const login = new LoginPage(page);
    const inventory = new InventoryPage(page);
    const cart = new CartPage(page);
    const info = new CheckoutInfoPage(page);
    await login.goto();
    await login.login('standard_user');
    await inventory.addToCart('backpack');
    await inventory.openCart();
    await cart.checkout();
    await expect(info.title).toHaveText('Checkout: Your Information');
    await info.cancel();
    await expect(page).toHaveURL(cartUrl);
    await expect(cart.title).toHaveText('Your Cart');
  });
});