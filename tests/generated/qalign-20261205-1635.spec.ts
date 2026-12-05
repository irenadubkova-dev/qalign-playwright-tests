import { test, expect } from '@playwright/test';
import {
  LoginPage,
  InventoryPage,
  CartPage,
  CheckoutInfoPage,
  CheckoutOverviewPage,
  CheckoutCompletePage,
  parsePrice,
} from '../../pages';
import type { Page } from '@playwright/test';

const homeUrl = 'https://www.saucedemo.com/';
const backpack = 'Sauce Labs Backpack';
const bikeLight = 'Sauce Labs Bike Light';
const productKeys = ['backpack', 'bikeLight', 'boltTShirt', 'fleeceJacket', 'onesie', 'redTShirt'] as const;
type ProductKey = (typeof productKeys)[number];

const shopScreens = ['Products', 'Your Cart', 'Checkout: Your Information', 'Checkout: Overview'] as const;
type ShopScreen = (typeof shopScreens)[number];

async function expectLoginControls(login: LoginPage) {
  await expect(login.username).toBeVisible();
  await expect(login.username).toBeEditable();
  await expect(login.password).toBeVisible();
  await expect(login.password).toBeEditable();
  await expect(login.loginButton).toBeVisible();
  await expect(login.loginButton).toBeEnabled();
}

async function signIn(page: Page, username: string) {
  const login = new LoginPage(page);
  await login.goto();
  await login.login(username);
  await expect(page).toHaveURL(/\/inventory\.html$/);
  return new InventoryPage(page);
}

async function openCartWith(page: Page, username: string, ...keys: ProductKey[]) {
  const inventory = await signIn(page, username);
  for (const key of keys) {
    await inventory.addToCart(key);
  }
  await inventory.openCart();
  await expect(page).toHaveURL(/\/cart\.html$/);
  return new CartPage(page);
}

async function openCheckoutInfo(page: Page, cart: CartPage) {
  await cart.checkout();
  await expect(page).toHaveURL(/\/checkout-step-one\.html$/);
  return new CheckoutInfoPage(page);
}

async function submitValidCheckoutInfo(page: Page, info: CheckoutInfoPage) {
  await info.fill('Dana', 'Cohen', '12345');
  await info.continue();
  await expect(page).toHaveURL(/\/checkout-step-two\.html$/);
  return new CheckoutOverviewPage(page);
}

async function openOverviewWithBackpack(page: Page, username: string) {
  const cart = await openCartWith(page, username, 'backpack');
  const info = await openCheckoutInfo(page, cart);
  return submitValidCheckoutInfo(page, info);
}

async function openShopScreen(page: Page, screen: ShopScreen) {
  if (screen === 'Products') {
    const inventory = await signIn(page, 'standard_user');
    await expect(inventory.title).toHaveText(screen);
    return inventory;
  }

  const cart = await openCartWith(page, 'standard_user', 'backpack');
  if (screen === 'Your Cart') {
    await expect(cart.title).toHaveText(screen);
  } else {
    const info = await openCheckoutInfo(page, cart);
    if (screen === 'Checkout: Your Information') {
      await expect(info.title).toHaveText(screen);
    } else {
      const overview = await submitValidCheckoutInfo(page, info);
      await expect(overview.title).toHaveText(screen);
    }
  }
  return new InventoryPage(page);
}

test.describe('PRD-01a', () => {
  test('TC-001 – Signs in with a valid username and password', async ({ page }) => {
    const login = new LoginPage(page);
    await login.goto();
    await expectLoginControls(login);
    await login.login('standard_user');
    await expect(page).toHaveURL(/\/inventory\.html$/);
  });

  test('TC-002 – Signs in with valid problem_user credentials', async ({ page }) => {
    const login = new LoginPage(page);
    await login.goto();
    await expectLoginControls(login);
    await login.login('problem_user');
    await expect(page).toHaveURL(/\/inventory\.html$/);
  });
});

test.describe('PRD-01b', () => {
  test('TC-003 – Shows the product catalog after successful login', async ({ page }) => {
    const inventory = await signIn(page, 'standard_user');
    await expect(inventory.title).toHaveText('Products');
  });
});

test.describe('PRD-02', () => {
  test('TC-004 – Shows an error when the username is missing', async ({ page }) => {
    const login = new LoginPage(page);
    await login.goto();
    await login.login('');
    await expect(page).toHaveURL(homeUrl);
    await expect(login.error).toBeVisible();
    await expect(login.error).toHaveText('Epic sadface: Username is required');
  });
});

test.describe('PRD-03', () => {
  test('TC-005 – Shows an error when the password is missing', async ({ page }) => {
    const login = new LoginPage(page);
    await login.goto();
    await login.login('standard_user', '');
    await expect(page).toHaveURL(homeUrl);
    await expect(login.error).toBeVisible();
    await expect(login.error).toHaveText('Epic sadface: Password is required');
  });
});

test.describe('PRD-04', () => {
  test('TC-006 – Rejects an incorrect password', async ({ page }) => {
    const login = new LoginPage(page);
    await login.goto();
    await login.login('standard_user', 'wrong_password');
    await expect(page).not.toHaveURL(/\/inventory\.html$/);
    await expect(login.error).toBeVisible();
    await expect(login.error).toHaveText('Epic sadface: Username and password do not match any user in this service');
  });
});

test.describe('PRD-05a', () => {
  test('TC-007 – Denies login to a locked-out user with the correct password', async ({ page }) => {
    const login = new LoginPage(page);
    await login.goto();
    await login.login('locked_out_user');
    await expect(page).toHaveURL(homeUrl);
    await expect(login.loginButton).toBeVisible();
    await expect(new InventoryPage(page).title.filter({ hasText: 'Products' })).toBeHidden();
  });
});

test.describe('PRD-05b', () => {
  test('TC-008 – Shows the dedicated locked-out user error', async ({ page }) => {
    const login = new LoginPage(page);
    await login.goto();
    await login.login('locked_out_user');
    await expect(login.error).toBeVisible();
    await expect(login.error).toHaveText('Epic sadface: Sorry, this user has been locked out.');
  });
});

test.describe('PRD-08a', () => {
  test('TC-009 – Opens the side menu and shows Logout on every shop screen', async ({ browser }) => {
    for (const screen of shopScreens) {
      await test.step(`Check the side menu on ${screen}`, async () => {
        const page = await browser.newPage();
        try {
          const shop = await openShopScreen(page, screen);
          await expect(shop.logoutLink).toBeHidden();
          await shop.openMenu();
          for (const [link, text] of [
            [shop.allItemsLink, 'All Items'],
            [shop.aboutLink, 'About'],
            [shop.logoutLink, 'Logout'],
            [shop.resetLink, 'Reset App State'],
          ] as const) {
            await expect(link).toBeVisible();
            await expect(link).toHaveText(text);
          }
        } finally {
          await page.close();
        }
      });
    }
  });

  test('TC-010 – Logs out through the side menu on every shop screen', async ({ browser }) => {
    for (const screen of shopScreens) {
      await test.step(`Log out from ${screen}`, async () => {
        const page = await browser.newPage();
        try {
          const shop = await openShopScreen(page, screen);
          await expect(shop.logoutLink).toBeHidden();
          await shop.openMenu();
          await shop.logoutLink.click();
          await expect(page).toHaveURL(homeUrl);
          await expectLoginControls(new LoginPage(page));
        } finally {
          await page.close();
        }
      });
    }
  });
});

test.describe('PRD-08b', () => {
  test('TC-011 – Returns to the login screen after logout', async ({ page }) => {
    const inventory = await signIn(page, 'standard_user');
    await inventory.openMenu();
    await inventory.logoutLink.click();
    await expect(page).toHaveURL(homeUrl);
    await expectLoginControls(new LoginPage(page));
  });
});

test.describe('PRD-09a', () => {
  test('TC-012 – Displays exactly six products in the catalog', async ({ page }) => {
    const inventory = await signIn(page, 'standard_user');
    await inventory.goto();
    await expect(inventory.title).toHaveText('Products');
    await expect(inventory.items).toHaveCount(6);
  });
});

test.describe('PRD-09b', () => {
  test('TC-013 – Displays the details and loaded image for every product', async ({ page }) => {
    const inventory = await signIn(page, 'standard_user');
    await inventory.goto();
    for (const locator of [inventory.items, inventory.itemNames, inventory.itemDescriptions, inventory.itemPrices, inventory.itemImages]) {
      await expect(locator).toHaveCount(6);
    }
    for (let index = 0; index < 6; index++) {
      await expect(inventory.itemNames.nth(index)).toBeVisible();
      await expect(inventory.itemNames.nth(index)).toHaveText(/\S/);
      await expect(inventory.itemDescriptions.nth(index)).toBeVisible();
      await expect(inventory.itemDescriptions.nth(index)).toHaveText(/\S/);
      await expect(inventory.itemPrices.nth(index)).toBeVisible();
      await expect(inventory.itemPrices.nth(index)).toHaveText(/^\$\d+(?:\.\d+)?$/);
      const image = inventory.itemImages.nth(index);
      await expect(image).toBeVisible();
      await expect.poll(() => image.evaluate(element => {
        const img = element as HTMLImageElement;
        return img.complete && img.naturalWidth > 0;
      })).toBe(true);
    }
  });
});

test.describe('PRD-09c', () => {
  test('TC-014 – Shows an enabled Add to cart button for every unselected product', async ({ page }) => {
    const inventory = await signIn(page, 'standard_user');
    await inventory.goto();
    await expect(inventory.cartBadge).toHaveCount(0);
    await expect(inventory.items).toHaveCount(6);
    for (const key of productKeys) {
      const button = inventory.addToCartButton(key);
      await expect(button).toBeVisible();
      await expect(button).toBeEnabled();
      await expect(button).toHaveText('Add to cart');
    }
  });
});

test.describe('PRD-10a', () => {
  test('TC-015 – Sorts products by name in both directions', async ({ page }) => {
    const inventory = await signIn(page, 'standard_user');
    await expect(inventory.itemNames).toHaveCount(6);
    const original = await inventory.getNames();
    const ascending = [...original].sort((a, b) => a.localeCompare(b));
    const descending = [...original].sort((a, b) => b.localeCompare(a));

    await inventory.sortBy('za');
    await expect.poll(() => inventory.getNames()).toEqual(descending);
    await inventory.sortBy('az');
    await expect.poll(() => inventory.getNames()).toEqual(ascending);
  });
});

test.describe('PRD-10b', () => {
  test('TC-016 – Sorts products numerically by price in both directions', async ({ page }) => {
    const inventory = await signIn(page, 'standard_user');
    await expect(inventory.itemNames).toHaveCount(6);
    await expect(inventory.itemPrices).toHaveCount(6);
    const originalNames = (await inventory.getNames()).sort();
    const originalPrices = await inventory.getPrices();
    const ascending = [...originalPrices].sort((a, b) => a - b);
    const descending = [...originalPrices].sort((a, b) => b - a);

    await inventory.sortBy('lohi');
    await expect.poll(() => inventory.getPrices()).toEqual(ascending);
    await expect.poll(async () => (await inventory.getNames()).sort()).toEqual(originalNames);
    await inventory.sortBy('hilo');
    await expect.poll(() => inventory.getPrices()).toEqual(descending);
    await expect.poll(async () => (await inventory.getNames()).sort()).toEqual(originalNames);
  });
});

test.describe('PRD-12a', () => {
  const cases = [
    ['TC-017 – Replaces Add to cart with Remove after adding a product', 'standard_user'],
    ['TC-018 – Replaces Add to cart with Remove for error_user', 'error_user'],
  ] as const;
  for (const [title, username] of cases) {
    test(title, async ({ page }) => {
      const inventory = await signIn(page, username);
      await inventory.addToCart('backpack');
      await expect(inventory.addToCartButton('backpack')).toBeHidden();
      const remove = inventory.removeButton('backpack');
      await expect(remove).toBeVisible();
      await expect(remove).toHaveText('Remove');
    });
  }
});

test.describe('PRD-12b', () => {
  const cases = [
    ['TC-019 – Increments the cart badge by one for each added product', 'standard_user'],
    ['TC-020 – Increments the cart badge by one for each added product for error_user', 'error_user'],
  ] as const;
  for (const [title, username] of cases) {
    test(title, async ({ page }) => {
      const inventory = await signIn(page, username);
      await expect(inventory.cartBadge).toHaveCount(0);
      await inventory.addToCart('backpack');
      await expect(inventory.cartBadge).toBeVisible();
      await expect(inventory.cartBadge).toHaveText('1');
      await inventory.addToCart('bikeLight');
      await expect(inventory.cartBadge).toHaveText('2');
    });
  }
});

test.describe('PRD-13', () => {
  test('TC-021 – Decrements the cart badge after removal from the catalog', async ({ page }) => {
    const inventory = await signIn(page, 'standard_user');
    await inventory.addToCart('backpack');
    await inventory.addToCart('bikeLight');
    await expect(inventory.cartBadge).toHaveText('2');
    await inventory.removeFromCart('backpack');
    await expect(inventory.cartBadge).toHaveText('1');
  });

  test('TC-022 – Decrements the cart badge after removal from the cart', async ({ page }) => {
    const cart = await openCartWith(page, 'standard_user', 'backpack', 'bikeLight');
    const inventory = new InventoryPage(page);
    await expect(inventory.cartBadge).toHaveText('2');
    await cart.remove('bikeLight');
    await expect(inventory.cartBadge).toHaveText('1');
    await expect(cart.title).toHaveText('Your Cart');
    await expect(cart.itemNames).toHaveText([backpack]);
  });

  test('TC-023 – Hides the cart badge after the last product is removed', async ({ page }) => {
    const cart = await openCartWith(page, 'standard_user', 'backpack');
    const inventory = new InventoryPage(page);
    await expect(inventory.cartBadge).toHaveText('1');
    await cart.remove('backpack');
    await expect(inventory.cartLink).toBeVisible();
    await expect(inventory.cartBadge).toBeHidden();
  });
});

test.describe('PRD-14a', () => {
  test('TC-024 – Displays the selected products and their details in the cart', async ({ page }) => {
    test.fixme(true, 'CartPage does not expose the QTY column header.');
    const inventory = await signIn(page, 'standard_user');
    await expect(inventory.cartBadge).toHaveCount(0);
    const names = await inventory.getNames();
    const expected = [];
    for (const name of [backpack, bikeLight]) {
      const index = names.indexOf(name);
      expect(index).toBeGreaterThanOrEqual(0);
      expected.push({
        name,
        description: await inventory.itemDescriptions.nth(index).innerText(),
        price: await inventory.itemPrices.nth(index).innerText(),
      });
    }
    await inventory.addToCart('backpack');
    await inventory.addToCart('bikeLight');
    await inventory.openCart();

    const cart = new CartPage(page);
    await expect(page).toHaveURL(/\/cart\.html$/);
    await expect(cart.title).toHaveText('Your Cart');
    await expect(cart.items).toHaveCount(2);
    await expect(cart.itemNames).toHaveCount(2);
    const actualNames = await cart.itemNames.allTextContents();
    for (const product of expected) {
      const index = actualNames.indexOf(product.name);
      expect(index).toBeGreaterThanOrEqual(0);
      await expect(cart.itemNames.nth(index)).toHaveText(product.name);
      await expect(cart.items.nth(index)).toContainText(product.description);
      await expect(cart.itemQuantities.nth(index)).toHaveText('1');
      await expect(cart.itemPrices.nth(index)).toHaveText(product.price);
      await expect.poll(async () => parsePrice(await cart.itemPrices.nth(index).innerText())).toBeCloseTo(parsePrice(product.price), 2);
    }
  });
});

test.describe('PRD-14b', () => {
  test('TC-025 – Returns to the catalog via Continue Shopping', async ({ page }) => {
    const cart = await openCartWith(page, 'standard_user');
    await cart.continueShopping();
    await expect(page).toHaveURL(/\/inventory\.html$/);
    await expect(new InventoryPage(page).title).toHaveText('Products');
  });
});

test.describe('PRD-15', () => {
  test('TC-026 – Starts checkout from a cart containing a product', async ({ page }) => {
    const cart = await openCartWith(page, 'standard_user', 'backpack');
    await expect(cart.checkoutButton).toBeVisible();
    await expect(cart.checkoutButton).toBeEnabled();
    await expect(cart.checkoutButton).toHaveText('Checkout');
    const info = await openCheckoutInfo(page, cart);
    await expect(info.title).toHaveText('Checkout: Your Information');
  });
});

test.describe('PRD-16a', () => {
  test('TC-027 – Shows an error when the checkout first name is missing', async ({ page }) => {
    const cart = await openCartWith(page, 'standard_user', 'backpack');
    const info = await openCheckoutInfo(page, cart);
    await info.fill('', 'Cohen', '12345');
    await info.continue();
    await expect(page).toHaveURL(/\/checkout-step-one\.html$/);
    await expect(info.title).toHaveText('Checkout: Your Information');
    await expect(info.error).toBeVisible();
    await expect(info.error).toHaveText('Error: First Name is required');
  });
});

test.describe('PRD-16b', () => {
  test('TC-028 – Shows an error when the checkout last name is missing', async ({ page }) => {
    const cart = await openCartWith(page, 'standard_user', 'backpack');
    const info = await openCheckoutInfo(page, cart);
    await info.fill('Dana', '', '12345');
    await info.continue();
    await expect(page).toHaveURL(/\/checkout-step-one\.html$/);
    await expect(info.title).toHaveText('Checkout: Your Information');
    await expect(info.error).toBeVisible();
    await expect(info.error).toHaveText('Error: Last Name is required');
  });
});

test.describe('PRD-18a', () => {
  test('TC-029 – Lists every selected product exactly once in order overview', async ({ page }) => {
    const cart = await openCartWith(page, 'standard_user', 'backpack', 'bikeLight');
    const info = await openCheckoutInfo(page, cart);
    const overview = await submitValidCheckoutInfo(page, info);
    await expect(overview.title).toHaveText('Checkout: Overview');
    await expect(overview.items).toHaveCount(2);
    await expect(overview.itemNames).toHaveCount(2);
    await expect(overview.itemNames.filter({ hasText: /^Sauce Labs Backpack$/ })).toHaveCount(1);
    await expect(overview.itemNames.filter({ hasText: /^Sauce Labs Bike Light$/ })).toHaveCount(1);
  });
});

test.describe('PRD-18b', () => {
  test('TC-030 – Shows the correct subtotal and total in order overview', async ({ page }) => {
    const cart = await openCartWith(page, 'standard_user', 'backpack', 'bikeLight');
    await expect(cart.itemPrices).toHaveCount(2);
    await expect(cart.itemQuantities).toHaveText(['1', '1']);
    const prices = (await cart.itemPrices.allTextContents()).map(text => parsePrice(text));
    const expectedSubtotal = prices.reduce((sum, price) => sum + price, 0);
    const info = await openCheckoutInfo(page, cart);
    const overview = await submitValidCheckoutInfo(page, info);
    await expect(overview.title).toHaveText('Checkout: Overview');
    await expect(overview.items).toHaveCount(2);
    await expect(overview.subtotalLabel).toBeVisible();
    await expect(overview.taxLabel).toBeVisible();
    await expect(overview.totalLabel).toBeVisible();
    await expect(overview.subtotalLabel).toHaveText(/^Item total: \$\d+\.\d{2}$/);
    await expect(overview.taxLabel).toHaveText(/^Tax: \$\d+\.\d{2}$/);
    await expect(overview.totalLabel).toHaveText(/^Total: \$\d+\.\d{2}$/);
    for (const [previous, next] of [
      [overview.items.last(), overview.subtotalLabel],
      [overview.subtotalLabel, overview.taxLabel],
      [overview.taxLabel, overview.totalLabel],
    ] as const) {
      await expect.poll(async () => {
        const previousBox = await previous.boundingBox();
        const nextBox = await next.boundingBox();
        return previousBox !== null && nextBox !== null && previousBox.y + previousBox.height <= nextBox.y;
      }).toBe(true);
    }
    await expect.poll(() => overview.subtotal()).toBeCloseTo(expectedSubtotal, 2);
    const displayedSubtotal = await overview.subtotal();
    const displayedTax = await overview.tax();
    await expect.poll(() => overview.total()).toBeCloseTo(displayedSubtotal + displayedTax, 2);
  });
});

test.describe('PRD-20a', () => {
  const cases = [
    ['TC-031 – Shows a confirmation after finishing an order', 'standard_user'],
    ['TC-032 – Shows a confirmation after finishing an order for error_user', 'error_user'],
  ] as const;
  for (const [title, username] of cases) {
    test(title, async ({ page }) => {
      const overview = await openOverviewWithBackpack(page, username);
      await overview.finish();
      const complete = new CheckoutCompletePage(page);
      await expect(complete.header).toBeVisible();
      await expect(complete.header).toHaveText('Thank you for your order!');
    });
  }
});

test.describe('PRD-20b', () => {
  const cases = [
    ['TC-033 – Empties the cart after finishing an order', 'standard_user'],
    ['TC-034 – Empties the cart after finishing an order for error_user', 'error_user'],
  ] as const;
  for (const [title, username] of cases) {
    test(title, async ({ page }) => {
      const overview = await openOverviewWithBackpack(page, username);
      await overview.finish();
      await expect(page).toHaveURL(/\/checkout-complete\.html$/);
      const cart = new CartPage(page);
      await cart.goto();
      await expect(cart.title).toHaveText('Your Cart');
      await expect(cart.items).toHaveCount(0);
      const inventory = new InventoryPage(page);
      await expect(inventory.cartLink).toBeVisible();
      await expect(inventory.cartBadge).toBeHidden();
    });
  }
});

test.describe('PRD-21', () => {
  test('TC-035 – Returns to the cart when checkout information is canceled', async ({ page }) => {
    const cart = await openCartWith(page, 'standard_user', 'backpack');
    const info = await openCheckoutInfo(page, cart);
    await info.cancel();
    await expect(page).toHaveURL(/\/cart\.html$/);
    await expect(cart.title).toHaveText('Your Cart');
  });
});
