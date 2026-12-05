import { Locator, Page } from '@playwright/test';
import { parsePrice } from './products';

export class CheckoutOverviewPage {
  readonly title: Locator;
  readonly items: Locator;
  readonly itemNames: Locator;
  readonly itemPrices: Locator;
  readonly subtotalLabel: Locator;
  readonly taxLabel: Locator;
  readonly totalLabel: Locator;
  readonly finishButton: Locator;
  readonly cancelButton: Locator;

  constructor(readonly page: Page) {
    this.title = page.getByTestId('title');
    this.items = page.getByTestId('inventory-item');
    this.itemNames = page.getByTestId('inventory-item-name');
    this.itemPrices = page.getByTestId('inventory-item-price');
    this.subtotalLabel = page.getByTestId('subtotal-label');
    this.taxLabel = page.getByTestId('tax-label');
    this.totalLabel = page.getByTestId('total-label');
    this.finishButton = page.getByTestId('finish');
    this.cancelButton = page.getByTestId('cancel');
  }

  async subtotal(): Promise<number> {
    return parsePrice(await this.subtotalLabel.textContent());
  }

  async tax(): Promise<number> {
    return parsePrice(await this.taxLabel.textContent());
  }

  async total(): Promise<number> {
    return parsePrice(await this.totalLabel.textContent());
  }

  async finish() {
    await this.finishButton.click();
  }
}
