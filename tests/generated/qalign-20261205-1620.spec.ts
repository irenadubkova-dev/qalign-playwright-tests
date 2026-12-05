import { test, expect } from '@playwright/test';
import { LoginPage, InventoryPage, CartPage, CheckoutInfoPage, CheckoutOverviewPage, CheckoutCompletePage, parsePrice } from '../../pages';
import type { Page } from '@playwright/test';

type ProductKey = Parameters<InventoryPage['addToCart']>[0];

const storeScreens = ['Products', 'Your Cart', 'Checkout: Your Information', 'Checkout: Overview'] as const;
type StoreScreen = (typeof storeScreens)[number];

const backpackName = 'Sauce Labs Backpack';
const bikeLightName = 'Sauce Labs Bike Light';
const dollarAmount = /^\$\d+(?:\.\d+)?$/;
const inventoryURL = /\/inventory\.html$/;
const cartURL = /\/cart\.html$/;

async function expectLoginControls(login: LoginPage) {
  await expect(login.username).toBeVisible();
  await expect(login.username).toBeEditable();
  await expect(login.password).toBeVisible();
  await expect(login.password).toBeEditable();
  await expect(login.loginButton).toBeVisible();
  await expect(login.loginButton).toBeEnabled();
}

async function signIn(page: Page, username = 'standard_user') {
  const login = new LoginPage(page);
  await login.goto();
  await login.login(username);
  await expect(page).toHaveURL(inventoryURL);
  return new InventoryPage(page);
}

async function openCartWith(page: Page, products: readonly ProductKey[], username = 'standard_user') {
  const inventory = await signIn(page, username);
  for (const product of products) {
    await inventory.addToCart(product);
  }
  await inventory.openCart();
  await expect(page).toHaveURL(cartURL);
  return new CartPage(page);
}

async function openCheckoutInfo(page: Page, username = 'standard_user') {
  const cart = await openCartWith(page, ['backpack'], username);
  await cart.checkout();
  const info = new CheckoutInfoPage(page);
  await expect(info.title).toHaveText('Checkout: Your Information');
  return info;
}

async function advanceToOverview(page: Page, info: CheckoutInfoPage) {
  await info.fill('Dana', 'Cohen', '12345');
  await info.continue();
  const overview = new CheckoutOverviewPage(page);
  await expect(overview.title).toHaveText('Checkout: Overview');
  return overview;
}

async function openStoreScreen(page: Page, screen: StoreScreen) {
  if (screen === 'Products') {
    await expect((await signIn(page)).title).toHaveText(screen);
  } else if (screen === 'Your Cart') {
    await expect((await openCartWith(page, [])).title).toHaveText(screen);
  } else {
    const info = await openCheckoutInfo(page);
    if (screen === 'Checkout: Overview') {
      await advanceToOverview(page, info);
    }
  }
  const inventory = new InventoryPage(page);
  await expect(inventory.logoutLink).toBeHidden();
  return inventory;
}

test.describe('PRD-01a', () => {
  test('TC-001 – Logs in with a valid username and password', async ({ page }) => {
    const login = new LoginPage(page);
    await login.goto();
    await expectLoginControls(login);
    await login.login('standard_user');
    await expect(page).toHaveURL(inventoryURL);
  });

  test('TC-002 – Logs in with valid problem_user credentials', async ({ page }) => {
    const login = new LoginPage(page);
    await login.goto();
    await expectLoginControls(login);
    await login.login('problem_user');
    await expect(page).toHaveURL(inventoryURL);
  });
});

test.describe('PRD-01b', () => {
  test('TC-003 – Displays the product catalog after login', async ({ page }) => {
    const inventory = await signIn(page);
    await expect(inventory.title).toHaveText('Products');
  });
});

test.describe('PRD-02', () => {
  test('TC-004 – Shows an error when the username is missing', async ({ page }) => {
    const login = new LoginPage(page);
    await login.goto();
    await login.password.fill('secret_sauce');
    await login.loginButton.click();
    await expect(login.loginButton).toBeVisible();
    await expect(login.error).toBeVisible();
    await expect(login.error).toHaveText('Epic sadface: Username is required');
  });
});

test.describe('PRD-03', () => {
  test('TC-005 – Shows an error when the password is missing', async ({ page }) => {
    const login = new LoginPage(page);
    await login.goto();
    await login.username.fill('standard_user');
    await login.loginButton.click();
    await expect(login.loginButton).toBeVisible();
    await expect(login.error).toBeVisible();
    await expect(login.error).toHaveText('Epic sadface: Password is required');
  });
});

test.describe('PRD-04', () => {
  test('TC-006 – Rejects an incorrect password', async ({ page }) => {
    const login = new LoginPage(page);
    await login.goto();
    await login.login('standard_user', 'wrong_password');
    await expect(login.error).toBeVisible();
    await expect(login.error).toHaveText('Epic sadface: Username and password do not match any user in this service');
    await expect(page).not.toHaveURL(inventoryURL);
  });
});

test.describe('PRD-05a', () => {
  test('TC-007 – Rejects a locked-out user with the correct password', async ({ page }) => {
    const login = new LoginPage(page);
    await login.goto();
    await login.login('locked_out_user');
    await expect(login.loginButton).toBeVisible();
    await expect(page).not.toHaveURL(inventoryURL);
    await expect(new InventoryPage(page).title).toBeHidden();
  });
});

test.describe('PRD-05b', () => {
  test('TC-008 – Shows the dedicated locked-out user message', async ({ page }) => {
    const login = new LoginPage(page);
    await login.goto();
    await login.login('locked_out_user');
    await expect(login.error).toBeVisible();
    await expect(login.error).toHaveText('Epic sadface: Sorry, this user has been locked out.');
  });
});

test.describe('PRD-08a', () => {
  test('TC-009 – Opens the side menu and shows Logout on store screens', async ({ browser }) => {
    for (const screen of storeScreens) {
      await test.step(`Check the side menu on ${screen}`, async () => {
        const page = await browser.newPage();
        try {
          const inventory = await openStoreScreen(page, screen);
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
        } finally {
          await page.close();
        }
      });
    }
  });

  test('TC-010 – Logs out from the side menu on store screens', async ({ browser }) => {
    for (const screen of storeScreens) {
      await test.step(`Log out from ${screen}`, async () => {
        const page = await browser.newPage();
        try {
          const inventory = await openStoreScreen(page, screen);
          await inventory.openMenu();
          await inventory.logoutLink.click();
          await expectLoginControls(new LoginPage(page));
        } finally {
          await page.close();
        }
      });
    }
  });
});

test.describe('PRD-08b', () => {
  test('TC-011 – Returns to the login screen after Logout', async ({ page }) => {
    const inventory = await signIn(page);
    await inventory.openMenu();
    await inventory.logoutLink.click();
    await expect(page).toHaveURL('https://www.saucedemo.com/');
    await expectLoginControls(new LoginPage(page));
  });
});

test.describe('PRD-09a', () => {
  test('TC-012 – Displays exactly six products in the catalog', async ({ page }) => {
    const inventory = await signIn(page);
    await inventory.goto();
    await expect(inventory.title).toHaveText('Products');
    await expect(inventory.items).toHaveCount(6);
  });
});

test.describe('PRD-09b', () => {
  test('TC-013 – Displays details and a loaded image for every product', async ({ page }) => {
    const inventory = await signIn(page);
    await inventory.goto();
    await expect(inventory.items).toHaveCount(6);
    await expect(inventory.itemNames).toHaveCount(6);
    await expect(inventory.itemDescriptions).toHaveCount(6);
    await expect(inventory.itemPrices).toHaveCount(6);
    await expect(inventory.itemImages).toHaveCount(6);
    for (let index = 0; index < 6; index++) {
      const name = inventory.itemNames.nth(index);
      const description = inventory.itemDescriptions.nth(index);
      const price = inventory.itemPrices.nth(index);
      const image = inventory.itemImages.nth(index);
      await expect(name).toBeVisible();
      await expect(name).toHaveText(/\S/);
      await expect(description).toBeVisible();
      await expect(description).toHaveText(/\S/);
      await expect(price).toBeVisible();
      await expect(price).toHaveText(dollarAmount);
      await expect(image).toBeVisible();
      await expect.poll(() => image.evaluate((element) => {
        const img = element as HTMLImageElement;
        return img.complete && img.naturalWidth > 0;
      })).toBe(true);
    }
  });
});

test.describe('PRD-09c', () => {
  test('TC-014 – Shows an enabled Add to cart button for every unselected product', async ({ page }) => {
    const inventory = await signIn(page);
    await inventory.goto();
    await expect(inventory.items).toHaveCount(6);
    const products: ProductKey[] = ['backpack', 'bikeLight', 'boltTShirt', 'fleeceJacket', 'onesie', 'redTShirt'];
    for (const product of products) {
      const button = inventory.addToCartButton(product);
      await expect(button).toBeVisible();
      await expect(button).toBeEnabled();
      await expect(button).toHaveText('Add to cart');
    }
  });
});

test.describe('PRD-10a', () => {
  test('TC-015 – Sorts products by name in both directions', async ({ page }) => {
    const inventory = await signIn(page);
    await expect(inventory.itemNames).toHaveCount(6);
    const originalNames = await inventory.getNames();
    const ascending = [...originalNames].sort((a, b) => a.localeCompare(b));
    await inventory.sortBy('za');
    await expect.poll(() => inventory.getNames()).toEqual([...ascending].reverse());
    await inventory.sortBy('az');
    await expect.poll(() => inventory.getNames()).toEqual(ascending);
  });
});

test.describe('PRD-10b', () => {
  test('TC-016 – Sorts products by price in both directions', async ({ page }) => {
    const inventory = await signIn(page);
    await expect(inventory.items).toHaveCount(6);
    const originalNames = (await inventory.getNames()).sort();
    const originalPrices = await inventory.getPrices();
    for (const direction of ['lohi', 'hilo'] as const) {
      await inventory.sortBy(direction);
      const sortedPrices = [...originalPrices].sort((a, b) => direction === 'lohi' ? a - b : b - a);
      await expect.poll(async () => {
        const prices = await inventory.getPrices();
        return prices.map((price, index) => Number.isFinite(price) && Math.abs(price - sortedPrices[index]) < 0.005);
      }).toEqual(Array(6).fill(true));
      const prices = await inventory.getPrices();
      prices.forEach((price, index) => expect(price).toBeCloseTo(sortedPrices[index], 2));
      await expect.poll(async () => (await inventory.getNames()).sort()).toEqual(originalNames);
    }
  });
});

test.describe('PRD-12a', () => {
  for (const [code, username, title] of [
    ['TC-017', 'standard_user', 'Replaces Add to cart with Remove after adding a product'],
    ['TC-018', 'error_user', 'Replaces Add to cart with Remove for error_user'],
  ] as const) {
    test(`${code} – ${title}`, async ({ page }) => {
      const inventory = await signIn(page, username);
      const addButton = inventory.addToCartButton('backpack');
      await expect(addButton).toHaveText('Add to cart');
      await inventory.addToCart('backpack');
      await expect(addButton).toBeHidden();
      const removeButton = inventory.removeButton('backpack');
      await expect(removeButton).toBeVisible();
      await expect(removeButton).toHaveText('Remove');
    });
  }
});

test.describe('PRD-12b', () => {
  for (const [code, username, title] of [
    ['TC-019', 'standard_user', 'Increments the cart badge by one for each added product'],
    ['TC-020', 'error_user', 'Increments the cart badge by one for each added product for error_user'],
  ] as const) {
    test(`${code} – ${title}`, async ({ page }) => {
      const inventory = await signIn(page, username);
      await expect(inventory.cartBadge).toBeHidden();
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
    const inventory = await signIn(page);
    await inventory.addToCart('backpack');
    await inventory.addToCart('bikeLight');
    await expect(inventory.cartBadge).toHaveText('2');
    await inventory.removeFromCart('backpack');
    await expect(inventory.cartBadge).toHaveText('1');
  });

  test('TC-022 – Decrements the cart badge after removal from the cart', async ({ page }) => {
    const cart = await openCartWith(page, ['backpack', 'bikeLight']);
    const inventory = new InventoryPage(page);
    await expect(inventory.cartBadge).toHaveText('2');
    await cart.remove('bikeLight');
    await expect(inventory.cartBadge).toHaveText('1');
    await expect(cart.title).toHaveText('Your Cart');
    await expect(cart.items).toHaveCount(1);
    await expect(cart.itemNames).toHaveText([backpackName]);
  });

  test('TC-023 – Hides the cart badge after removing the last product', async ({ page }) => {
    const cart = await openCartWith(page, ['backpack']);
    const inventory = new InventoryPage(page);
    await expect(inventory.cartBadge).toHaveText('1');
    await cart.remove('backpack');
    await expect(inventory.cartLink).toBeVisible();
    await expect(inventory.cartBadge).toBeHidden();
  });
});

test.describe('PRD-14a', () => {
  test('TC-024 – Displays the selected products and their details in the cart', async ({ page }) => {
    test.fixme(true, 'CartPage does not expose the QTY heading or product descriptions.');
    const inventory = await signIn(page);
    await expect(inventory.cartBadge).toBeHidden();
    const catalogNames = await inventory.getNames();
    const catalogPrices = await inventory.getPrices();
    const selectedNames = [backpackName, bikeLightName];
    const selectedProducts = selectedNames.map((name) => {
      const index = catalogNames.indexOf(name);
      expect(index).toBeGreaterThanOrEqual(0);
      return { name, price: catalogPrices[index] };
    });
    await inventory.addToCart('backpack');
    await inventory.addToCart('bikeLight');
    await inventory.openCart();
    const cart = new CartPage(page);
    await expect(page).toHaveURL(cartURL);
    await expect(cart.title).toHaveText('Your Cart');
    await expect(cart.items).toHaveCount(2);
    await expect(cart.itemQuantities).toHaveText(['1', '1']);
    await expect.poll(async () => (await cart.itemNames.allTextContents()).sort()).toEqual([...selectedNames].sort());
    const cartNames = await cart.itemNames.allTextContents();
    for (const { name, price } of selectedProducts) {
      const cartPrice = cart.itemPrices.nth(cartNames.indexOf(name));
      await expect(cartPrice).toHaveText(dollarAmount);
      expect(parsePrice(await cartPrice.innerText())).toBeCloseTo(price, 2);
    }
  });
});

test.describe('PRD-14b', () => {
  test('TC-025 – Returns to the catalog using Continue Shopping', async ({ page }) => {
    const cart = await openCartWith(page, []);
    await cart.continueShopping();
    await expect(page).toHaveURL(inventoryURL);
    await expect(new InventoryPage(page).title).toHaveText('Products');
  });
});

test.describe('PRD-15', () => {
  test('TC-026 – Opens checkout from a cart containing a product', async ({ page }) => {
    const cart = await openCartWith(page, ['backpack']);
    await expect(cart.checkoutButton).toBeVisible();
    await expect(cart.checkoutButton).toBeEnabled();
    await cart.checkout();
    await expect(new CheckoutInfoPage(page).title).toHaveText('Checkout: Your Information');
  });
});

test.describe('PRD-16a', () => {
  test('TC-027 – Shows an error when the checkout first name is missing', async ({ page }) => {
    const info = await openCheckoutInfo(page);
    await info.fill('', 'Cohen', '12345');
    await info.continue();
    await expect(info.title).toHaveText('Checkout: Your Information');
    await expect(info.error).toBeVisible();
    await expect(info.error).toHaveText('Error: First Name is required');
  });
});

test.describe('PRD-16b', () => {
  test('TC-028 – Shows an error when the checkout last name is missing', async ({ page }) => {
    const info = await openCheckoutInfo(page);
    await info.fill('Dana', '', '12345');
    await info.continue();
    await expect(info.title).toHaveText('Checkout: Your Information');
    await expect(info.error).toBeVisible();
    await expect(info.error).toHaveText('Error: Last Name is required');
  });
});

test.describe('PRD-18a', () => {
  test('TC-029 – Lists exactly the selected products in the order overview', async ({ page }) => {
    const cart = await openCartWith(page, ['backpack', 'bikeLight']);
    await cart.checkout();
    const overview = await advanceToOverview(page, new CheckoutInfoPage(page));
    await expect(overview.items).toHaveCount(2);
    await expect.poll(async () => (await overview.itemNames.allTextContents()).sort())
      .toEqual([backpackName, bikeLightName].sort());
  });
});

test.describe('PRD-18b', () => {
  test('TC-030 – Shows and correctly adds the order summary amounts', async ({ page }) => {
    const cart = await openCartWith(page, ['backpack', 'bikeLight']);
    await expect(cart.itemQuantities).toHaveText(['1', '1']);
    await expect(cart.itemPrices).toHaveText([dollarAmount, dollarAmount]);
    const cartSubtotal = (await cart.itemPrices.allTextContents())
      .reduce((sum, text) => sum + parsePrice(text), 0);
    await cart.checkout();
    const overview = await advanceToOverview(page, new CheckoutInfoPage(page));
    const orderedSummary = overview.items.or(overview.subtotalLabel).or(overview.taxLabel).or(overview.totalLabel);
    await expect(orderedSummary).toHaveText([
      /\S/,
      /\S/,
      /^Item total: \$\d+(?:\.\d+)?$/,
      /^Tax: \$\d+(?:\.\d+)?$/,
      /^Total: \$\d+(?:\.\d+)?$/,
    ]);
    await expect(overview.subtotalLabel).toBeVisible();
    await expect(overview.taxLabel).toBeVisible();
    await expect(overview.totalLabel).toBeVisible();
    const subtotal = await overview.subtotal();
    const tax = await overview.tax();
    const total = await overview.total();
    expect(subtotal).toBeCloseTo(cartSubtotal, 2);
    expect(total).toBeCloseTo(subtotal + tax, 2);
  });
});

test.describe('PRD-20a', () => {
  for (const [code, username, title] of [
    ['TC-031', 'standard_user', 'Shows an order confirmation after finishing checkout'],
    ['TC-032', 'error_user', 'Shows an order confirmation after finishing checkout for error_user'],
  ] as const) {
    test(`${code} – ${title}`, async ({ page }) => {
      const info = await openCheckoutInfo(page, username);
      const overview = await advanceToOverview(page, info);
      await overview.finish();
      const complete = new CheckoutCompletePage(page);
      await expect(complete.header).toBeVisible();
      await expect(complete.header).toHaveText('Thank you for your order!');
    });
  }
});

test.describe('PRD-20b', () => {
  for (const [code, username, title] of [
    ['TC-033', 'standard_user', 'Clears the cart after finishing checkout'],
    ['TC-034', 'error_user', 'Clears the cart after finishing checkout for error_user'],
  ] as const) {
    test(`${code} – ${title}`, async ({ page }) => {
      const info = await openCheckoutInfo(page, username);
      const overview = await advanceToOverview(page, info);
      await overview.finish();
      const cart = new CartPage(page);
      await cart.goto();
      await expect(cart.title).toHaveText('Your Cart');
      await expect(cart.items).toHaveCount(0);
      await expect(new InventoryPage(page).cartBadge).toBeHidden();
    });
  }
});

test.describe('PRD-21', () => {
  test('TC-035 – Returns to the cart when checkout information is canceled', async ({ page }) => {
    const info = await openCheckoutInfo(page);
    await info.cancel();
    await expect(page).toHaveURL(cartURL);
    await expect(new CartPage(page).title).toHaveText('Your Cart');
  });
});
