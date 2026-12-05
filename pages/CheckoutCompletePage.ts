import { Locator, Page } from '@playwright/test';

export class CheckoutCompletePage {
  readonly title: Locator;
  readonly header: Locator;
  readonly backHomeButton: Locator;

  constructor(readonly page: Page) {
    this.title = page.getByTestId('title');
    this.header = page.getByTestId('complete-header');
    this.backHomeButton = page.getByTestId('back-to-products');
  }

  async backHome() {
    await this.backHomeButton.click();
  }
}
