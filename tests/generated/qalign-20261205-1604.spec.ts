import { test, expect } from '@playwright/test';
import { LoginPage, InventoryPage, CartPage, CheckoutInfoPage, CheckoutOverviewPage, CheckoutCompletePage, parsePrice } from '../../pages';
import type { Browser, Page } from '@playwright/test';

const SITE_URL = 'https://www.saucedemo.com';
const BACKPACK = 'Sauce Labs Backpack';
const BIKE_LIGHT = 'Sauce Labs Bike Light';
const PRODUCT_KEYS = ['backpack', 'bikeLight', 'boltTShirt', 'fleeceJacket', 'onesie', 'redTShirt'] as const;
const DOLLAR_AMOUNT = /^\$\d+\.\d{2}$/;
const SHOP_SCREENS = ['Products', 'Your Cart', 'Checkout: Your Information', 'Checkout: Overview'] as const;
type ShopScreen = (typeof SHOP_SCREENS)[number];

async function signIn(page: Page, user: string) {
  const login = new LoginPage(page);
  await login.goto();
  await login.login(user);
  await expect(page).toHaveURL(`${SITE_URL}/inventory.html`);
  return new InventoryPage(page);
}

async function expectLoginControls(login: LoginPage) {
  await expect(login.username).toBeVisible();
  await expect(login.password).toBeVisible();
  await expect(login.loginButton).toBeVisible();
}

async function openCartWithProducts(page: Page, inventory: InventoryPage, ...keys: (typeof PRODUCT_KEYS)[number][]) {
  for (const key of keys) await inventory.addToCart(key);
  await inventory.openCart();
  await expect(page).toHaveURL(`${SITE_URL}/cart.html`);
  return new CartPage(page);
}

async function openCheckoutInfo(page: Page, cart: CartPage) {
  await cart.checkout();
  const info = new CheckoutInfoPage(page);
  await expect(page).toHaveURL(`${SITE_URL}/checkout-step-one.html`);
  await expect(info.title).toHaveText('Checkout: Your Information');
  return info;
}

async function submitCheckoutInfo(page: Page, info: CheckoutInfoPage) {
  await info.fill('Dana', 'Cohen', '12345');
  await info.continue();
  const overview = new CheckoutOverviewPage(page);
  await expect(page).toHaveURL(`${SITE_URL}/checkout-step-two.html`);
  await expect(overview.title).toHaveText('Checkout: Overview');
  return overview;
}

async function overviewWithBackpack(page: Page, user: string) {
  const inventory = await signIn(page, user);
  const cart = await openCartWithProducts(page, inventory, 'backpack');
  const info = await openCheckoutInfo(page, cart);
  return submitCheckoutInfo(page, info);
}

async function onEachShopScreen(browser: Browser, check: (page: Page, inventory: InventoryPage) => Promise<void>) {
  for (const screen of SHOP_SCREENS) {
    await test.step(screen, async () => {
      const page = await browser.newPage({ baseURL: SITE_URL });
      try {
        const inventory = await signIn(page, 'standard_user');
        if (screen === 'Products') {
          await expect(inventory.title).toHaveText('Products');
        } else {
          const cart = await openCartWithProducts(page, inventory, 'backpack');
          await expect(cart.title).toHaveText('Your Cart');
          if (screen !== 'Your Cart') {
            const info = await openCheckoutInfo(page, cart);
            if (screen === 'Checkout: Overview') await submitCheckoutInfo(page, info);
          }
        }
        await expect(inventory.logoutLink).toBeHidden();
        await check(page, inventory);
      } finally {
        await page.close();
      }
    });
  }
}

async function expectEmptyCartAfterFinish(page: Page, user: string) {
  const overview = await overviewWithBackpack(page, user);
  await overview.finish();
  await expect(page).toHaveURL(`${SITE_URL}/checkout-complete.html`);
  const cart = new CartPage(page);
  await cart.goto();
  await expect(cart.title).toHaveText('Your Cart');
  await expect(cart.items).toHaveCount(0);
  const inventory = new InventoryPage(page);
  await expect(inventory.cartLink).toBeVisible();
  await expect(inventory.cartBadge).toBeHidden();
}

test.describe('PRD-01a', () => {
  test('TC-001 – התחברות באמצעות שם משתמש וסיסמה תקינים', async ({ page }) => {
    const login = new LoginPage(page);
    await login.goto();
    await expectLoginControls(login);
    await expect(login.username).toBeEditable();
    await expect(login.password).toBeEditable();
    await expect(login.loginButton).toBeEnabled();
    await login.login('standard_user');
    await expect(page).toHaveURL(`${SITE_URL}/inventory.html`);
  });

  test('TC-002 – התחברות באמצעות פרטים תקינים של problem_user', async ({ page }) => {
    const login = new LoginPage(page);
    await login.goto();
    await expectLoginControls(login);
    await expect(login.username).toBeEditable();
    await expect(login.password).toBeEditable();
    await expect(login.loginButton).toBeEnabled();
    await login.login('problem_user');
    await expect(page).toHaveURL(`${SITE_URL}/inventory.html`);
  });
});

test.describe('PRD-01b', () => {
  test('TC-003 – הצגת קטלוג לאחר התחברות מוצלחת', async ({ page }) => {
    const inventory = await signIn(page, 'standard_user');
    await expect(inventory.title).toHaveText('Products');
  });
});

test.describe('PRD-02', () => {
  test('TC-004 – הצגת הודעת חובה כששם המשתמש חסר', async ({ page }) => {
    const login = new LoginPage(page);
    await login.goto();
    await login.login('');
    await expect(page).toHaveURL(`${SITE_URL}/`);
    await expectLoginControls(login);
    await expect(login.error).toBeVisible();
    await expect(login.error).toHaveText('Epic sadface: Username is required');
  });
});

test.describe('PRD-03', () => {
  test('TC-005 – הצגת הודעת חובה כשהסיסמה חסרה', async ({ page }) => {
    const login = new LoginPage(page);
    await login.goto();
    await login.username.fill('standard_user');
    await login.loginButton.click();
    await expect(page).toHaveURL(`${SITE_URL}/`);
    await expectLoginControls(login);
    await expect(login.error).toBeVisible();
    await expect(login.error).toHaveText('Epic sadface: Password is required');
  });
});

test.describe('PRD-04', () => {
  test('TC-006 – דחיית סיסמה שאינה תואמת למשתמש', async ({ page }) => {
    const login = new LoginPage(page);
    await login.goto();
    await login.login('standard_user', 'wrong_password');
    await expect(page).not.toHaveURL(`${SITE_URL}/inventory.html`);
    await expect(login.error).toBeVisible();
    await expect(login.error).toHaveText('Epic sadface: Username and password do not match any user in this service');
  });
});

test.describe('PRD-05a', () => {
  test('TC-007 – דחיית התחברות של משתמש חסום עם סיסמה תקינה', async ({ page }) => {
    const login = new LoginPage(page);
    await login.goto();
    await login.login('locked_out_user');
    await expect(page).toHaveURL(`${SITE_URL}/`);
    await expectLoginControls(login);
    await expect(new InventoryPage(page).title).toBeHidden();
  });
});

test.describe('PRD-05b', () => {
  test('TC-008 – הצגת הודעה ייעודית למשתמש חסום', async ({ page }) => {
    const login = new LoginPage(page);
    await login.goto();
    await login.login('locked_out_user');
    await expect(login.error).toBeVisible();
    await expect(login.error).toHaveText('Epic sadface: Sorry, this user has been locked out.');
  });
});

test.describe('PRD-08a', () => {
  test('TC-009 – פתיחת תפריט הצד וזמינות Logout במסכי החנות', async ({ browser }) => {
    await onEachShopScreen(browser, async (_page, inventory) => {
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
    });
  });

  test('TC-010 – סיום התחברות דרך תפריט הצד', async ({ browser }) => {
    await onEachShopScreen(browser, async (page, inventory) => {
      await inventory.openMenu();
      await inventory.logoutLink.click();
      await expect(page).toHaveURL(`${SITE_URL}/`);
      await expectLoginControls(new LoginPage(page));
    });
  });
});

test.describe('PRD-08b', () => {
  test('TC-011 – חזרה למסך ההתחברות אחרי Logout', async ({ page }) => {
    const inventory = await signIn(page, 'standard_user');
    await inventory.openMenu();
    await inventory.logoutLink.click();
    await expect(page).toHaveURL(`${SITE_URL}/`);
    await expectLoginControls(new LoginPage(page));
  });
});

test.describe('PRD-09a', () => {
  test('TC-012 – הצגת שישה מוצרים בקטלוג', async ({ page }) => {
    const inventory = await signIn(page, 'standard_user');
    await inventory.goto();
    await expect(inventory.title).toHaveText('Products');
    await expect(inventory.items).toHaveCount(6);
  });
});

test.describe('PRD-09b', () => {
  test('TC-013 – הצגת פרטי כל מוצר בקטלוג', async ({ page }) => {
    const inventory = await signIn(page, 'standard_user');
    await inventory.goto();
    for (const collection of [inventory.items, inventory.itemNames, inventory.itemDescriptions, inventory.itemPrices, inventory.itemImages]) {
      await expect(collection).toHaveCount(6);
    }
    for (let i = 0; i < 6; i++) {
      const name = inventory.itemNames.nth(i);
      const description = inventory.itemDescriptions.nth(i);
      const price = inventory.itemPrices.nth(i);
      await expect(name).toBeVisible();
      await expect(name).toHaveText(/\S/);
      await expect(description).toBeVisible();
      await expect(description).toHaveText(/\S/);
      await expect(price).toBeVisible();
      await expect(price).toHaveText(DOLLAR_AMOUNT);
      await expect(inventory.itemImages.nth(i)).toBeVisible();
    }
    await expect.poll(() => inventory.itemImages.evaluateAll(images => images.filter(image => image instanceof HTMLImageElement && image.complete && image.naturalWidth > 0).length)).toBe(6);
  });
});

test.describe('PRD-09c', () => {
  test('TC-014 – הצגת Add to cart לכל מוצר שלא נבחר', async ({ page }) => {
    const inventory = await signIn(page, 'standard_user');
    await inventory.goto();
    await expect(inventory.items).toHaveCount(6);
    for (const key of PRODUCT_KEYS) {
      const button = inventory.addToCartButton(key);
      await expect(button).toBeVisible();
      await expect(button).toHaveText('Add to cart');
      await expect(button).toBeEnabled();
    }
  });
});

test.describe('PRD-10a', () => {
  test('TC-015 – מיון מוצרים לפי שם בשני הכיוונים', async ({ page }) => {
    const inventory = await signIn(page, 'standard_user');
    await expect(inventory.itemNames).toHaveCount(6);
    const initial = await inventory.getNames();
    for (const [mode, direction] of [['za', -1], ['az', 1]] as const) {
      await inventory.sortBy(mode);
      const sorted = [...initial].sort((a, b) => direction * a.localeCompare(b, 'en'));
      await expect.poll(() => inventory.getNames()).toEqual(sorted);
    }
  });
});

test.describe('PRD-10b', () => {
  test('TC-016 – מיון מוצרים לפי מחיר בשני הכיוונים', async ({ page }) => {
    const inventory = await signIn(page, 'standard_user');
    await expect(inventory.itemNames).toHaveCount(6);
    await expect(inventory.itemPrices).toHaveCount(6);
    const names = await inventory.getNames();
    const prices = await inventory.getPrices();
    const initial = names.map((name, i) => ({ name, price: prices[i] }));
    const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, 'en');
    for (const [mode, direction] of [['lohi', 1], ['hilo', -1]] as const) {
      await inventory.sortBy(mode);
      await expect.poll(() => inventory.getPrices()).toEqual([...prices].sort((a, b) => direction * (a - b)));
      await expect.poll(async () => {
        const currentNames = await inventory.getNames();
        const currentPrices = await inventory.getPrices();
        return currentNames.map((name, i) => ({ name, price: currentPrices[i] })).sort(byName);
      }).toEqual([...initial].sort(byName));
    }
  });
});

test.describe('PRD-12a', () => {
  test('TC-017 – החלפת Add to cart ב-Remove לאחר הוספת מוצר', async ({ page }) => {
    const inventory = await signIn(page, 'standard_user');
    await expect(inventory.addToCartButton('backpack')).toHaveText('Add to cart');
    await inventory.addToCart('backpack');
    await expect(inventory.removeButton('backpack')).toBeVisible();
    await expect(inventory.removeButton('backpack')).toHaveText('Remove');
    await expect(inventory.addToCartButton('backpack')).toBeHidden();
  });

  test('TC-018 – החלפת Add to cart ב-Remove עבור error_user', async ({ page }) => {
    const inventory = await signIn(page, 'error_user');
    await expect(inventory.addToCartButton('backpack')).toHaveText('Add to cart');
    await inventory.addToCart('backpack');
    await expect(inventory.removeButton('backpack')).toBeVisible();
    await expect(inventory.removeButton('backpack')).toHaveText('Remove');
    await expect(inventory.addToCartButton('backpack')).toBeHidden();
  });
});

test.describe('PRD-12b', () => {
  test('TC-019 – הגדלת מונה העגלה באחד לכל מוצר שנוסף', async ({ page }) => {
    const inventory = await signIn(page, 'standard_user');
    await expect(inventory.cartBadge).toBeHidden();
    await inventory.addToCart('backpack');
    await expect(inventory.cartBadge).toBeVisible();
    await expect(inventory.cartBadge).toHaveText('1');
    await inventory.addToCart('bikeLight');
    await expect(inventory.cartBadge).toHaveText('2');
  });

  test('TC-020 – הגדלת מונה העגלה באחד לכל מוצר שנוסף עבור error_user', async ({ page }) => {
    const inventory = await signIn(page, 'error_user');
    await expect(inventory.cartBadge).toBeHidden();
    await inventory.addToCart('backpack');
    await expect(inventory.cartBadge).toBeVisible();
    await expect(inventory.cartBadge).toHaveText('1');
    await inventory.addToCart('bikeLight');
    await expect(inventory.cartBadge).toHaveText('2');
  });
});

test.describe('PRD-13', () => {
  test('TC-021 – הפחתת מונה העגלה בהסרה ממסך המוצרים', async ({ page }) => {
    const inventory = await signIn(page, 'standard_user');
    await inventory.addToCart('backpack');
    await inventory.addToCart('bikeLight');
    await expect(inventory.cartBadge).toHaveText('2');
    await inventory.removeFromCart('backpack');
    await expect(inventory.cartBadge).toBeVisible();
    await expect(inventory.cartBadge).toHaveText('1');
  });

  test('TC-022 – הפחתת מונה העגלה בהסרה ממסך העגלה', async ({ page }) => {
    const inventory = await signIn(page, 'standard_user');
    const cart = await openCartWithProducts(page, inventory, 'backpack', 'bikeLight');
    await expect(inventory.cartBadge).toHaveText('2');
    await cart.remove('bikeLight');
    await expect(inventory.cartBadge).toBeVisible();
    await expect(inventory.cartBadge).toHaveText('1');
    await expect(cart.title).toHaveText('Your Cart');
    await expect(cart.items).toHaveCount(1);
    await expect(cart.itemNames).toHaveText([BACKPACK]);
  });

  test('TC-023 – הסתרת מונה העגלה לאחר הסרת המוצר האחרון', async ({ page }) => {
    const inventory = await signIn(page, 'standard_user');
    const cart = await openCartWithProducts(page, inventory, 'backpack');
    await expect(inventory.cartBadge).toHaveText('1');
    await cart.remove('backpack');
    await expect(inventory.cartLink).toBeVisible();
    await expect(inventory.cartBadge).toBeHidden();
  });
});

test.describe('PRD-14a', () => {
  test('TC-024 – הצגת המוצרים שנבחרו ופרטיהם בעגלה', async ({ page }) => {
    test.fixme(true, 'CartPage exposes neither the QTY heading nor product descriptions.');
    const inventory = await signIn(page, 'standard_user');
    await expect(inventory.itemNames).toHaveCount(6);
    const names = await inventory.getNames();
    const prices = await inventory.getPrices();
    const chosen = [BACKPACK, BIKE_LIGHT];
    const cart = await openCartWithProducts(page, inventory, 'backpack', 'bikeLight');
    await expect(cart.title).toHaveText('Your Cart');
    await expect(cart.items).toHaveCount(2);
    await expect(cart.itemQuantities).toHaveText(['1', '1']);
    await expect(cart.itemPrices).toHaveCount(2);
    const cartNames = (await cart.itemNames.allTextContents()).map(name => name.trim());
    expect([...cartNames].sort()).toEqual([...chosen].sort());
    for (const name of chosen) {
      const price = cart.itemPrices.nth(cartNames.indexOf(name));
      await expect(price).toHaveText(DOLLAR_AMOUNT);
      await expect.poll(async () => parsePrice(await price.innerText())).toBeCloseTo(prices[names.indexOf(name)], 2);
    }
  });
});

test.describe('PRD-14b', () => {
  test('TC-025 – חזרה לקטלוג באמצעות Continue Shopping', async ({ page }) => {
    const inventory = await signIn(page, 'standard_user');
    const cart = new CartPage(page);
    await cart.goto();
    await cart.continueShopping();
    await expect(page).toHaveURL(`${SITE_URL}/inventory.html`);
    await expect(inventory.title).toHaveText('Products');
  });
});

test.describe('PRD-15', () => {
  test('TC-026 – מעבר לתשלום מעגלה עם מוצר', async ({ page }) => {
    const inventory = await signIn(page, 'standard_user');
    const cart = await openCartWithProducts(page, inventory, 'backpack');
    await expect(cart.checkoutButton).toBeVisible();
    await expect(cart.checkoutButton).toBeEnabled();
    await openCheckoutInfo(page, cart);
  });
});

test.describe('PRD-16a', () => {
  test('TC-027 – הצגת הודעת חובה כשחסר שם פרטי בפרטי התשלום', async ({ page }) => {
    const inventory = await signIn(page, 'standard_user');
    const cart = await openCartWithProducts(page, inventory, 'backpack');
    const info = await openCheckoutInfo(page, cart);
    await info.fill('', 'Cohen', '12345');
    await info.continue();
    await expect(page).toHaveURL(`${SITE_URL}/checkout-step-one.html`);
    await expect(info.title).toHaveText('Checkout: Your Information');
    await expect(info.error).toBeVisible();
    await expect(info.error).toHaveText('Error: First Name is required');
  });
});

test.describe('PRD-16b', () => {
  test('TC-028 – הצגת הודעת חובה כשחסר שם משפחה בפרטי התשלום', async ({ page }) => {
    const inventory = await signIn(page, 'standard_user');
    const cart = await openCartWithProducts(page, inventory, 'backpack');
    const info = await openCheckoutInfo(page, cart);
    await info.fill('Dana', '', '12345');
    await info.continue();
    await expect(page).toHaveURL(`${SITE_URL}/checkout-step-one.html`);
    await expect(info.title).toHaveText('Checkout: Your Information');
    await expect(info.error).toBeVisible();
    await expect(info.error).toHaveText('Error: Last Name is required');
  });
});

test.describe('PRD-18a', () => {
  test('TC-029 – הצגת כל המוצרים שנבחרו בסקירת ההזמנה', async ({ page }) => {
    const inventory = await signIn(page, 'standard_user');
    const cart = await openCartWithProducts(page, inventory, 'backpack', 'bikeLight');
    const overview = await submitCheckoutInfo(page, await openCheckoutInfo(page, cart));
    await expect(overview.items).toHaveCount(2);
    await expect(overview.itemNames.filter({ hasText: /^Sauce Labs Backpack$/ })).toHaveCount(1);
    await expect(overview.itemNames.filter({ hasText: /^Sauce Labs Bike Light$/ })).toHaveCount(1);
  });
});

test.describe('PRD-18b', () => {
  test('TC-030 – הצגת רכיבי הסיכום הכספי בסקירת ההזמנה', async ({ page }) => {
    const inventory = await signIn(page, 'standard_user');
    const cart = await openCartWithProducts(page, inventory, 'backpack', 'bikeLight');
    await expect(cart.itemQuantities).toHaveText(['1', '1']);
    await expect(cart.itemPrices).toHaveText([DOLLAR_AMOUNT, DOLLAR_AMOUNT]);
    const expectedSubtotal = (await cart.itemPrices.allTextContents()).map(text => parsePrice(text.trim())).reduce((sum, price) => sum + price, 0);
    const overview = await submitCheckoutInfo(page, await openCheckoutInfo(page, cart));
    await expect(overview.items).toHaveCount(2);
    await expect(overview.subtotalLabel).toBeVisible();
    await expect(overview.subtotalLabel).toHaveText(/^Item total: \$\d+\.\d{2}$/);
    await expect(overview.taxLabel).toBeVisible();
    await expect(overview.taxLabel).toHaveText(/^Tax: \$\d+\.\d{2}$/);
    await expect(overview.totalLabel).toBeVisible();
    await expect(overview.totalLabel).toHaveText(/^Total: \$\d+\.\d{2}$/);
    const summary = await Promise.all([overview.subtotalLabel.elementHandle(), overview.taxLabel.elementHandle(), overview.totalLabel.elementHandle()]);
    await expect.poll(() => overview.items.last().evaluate((row, labels) => labels.every(label => Boolean(row.compareDocumentPosition(label) & Node.DOCUMENT_POSITION_FOLLOWING)), summary)).toBe(true);
    await expect.poll(() => overview.subtotal()).toBeCloseTo(expectedSubtotal, 2);
    await expect.poll(() => overview.total()).toBeCloseTo(await overview.subtotal() + await overview.tax(), 2);
  });
});

test.describe('PRD-20a', () => {
  test('TC-031 – הצגת אישור לאחר סיום הזמנה', async ({ page }) => {
    const overview = await overviewWithBackpack(page, 'standard_user');
    await overview.finish();
    const complete = new CheckoutCompletePage(page);
    await expect(complete.header).toBeVisible();
    await expect(complete.header).toHaveText('Thank you for your order!');
  });

  test('TC-032 – הצגת אישור לאחר סיום הזמנה עבור error_user', async ({ page }) => {
    const overview = await overviewWithBackpack(page, 'error_user');
    await overview.finish();
    const complete = new CheckoutCompletePage(page);
    await expect(complete.header).toBeVisible();
    await expect(complete.header).toHaveText('Thank you for your order!');
  });
});

test.describe('PRD-20b', () => {
  test('TC-033 – ריקון העגלה לאחר סיום הזמנה', async ({ page }) => {
    await expectEmptyCartAfterFinish(page, 'standard_user');
  });

  test('TC-034 – ריקון העגלה לאחר סיום הזמנה עבור error_user', async ({ page }) => {
    await expectEmptyCartAfterFinish(page, 'error_user');
  });
});

test.describe('PRD-21', () => {
  test('TC-035 – חזרה לעגלה בביטול שלב פרטי התשלום', async ({ page }) => {
    const inventory = await signIn(page, 'standard_user');
    const cart = await openCartWithProducts(page, inventory, 'backpack');
    const info = await openCheckoutInfo(page, cart);
    await info.cancel();
    await expect(page).toHaveURL(`${SITE_URL}/cart.html`);
    await expect(cart.title).toHaveText('Your Cart');
  });
});
