import { Locator, Page } from '@playwright/test';
import { PASSWORD } from './products';

export class LoginPage {
  readonly username: Locator;
  readonly password: Locator;
  readonly loginButton: Locator;
  readonly error: Locator;
  readonly errorCloseButton: Locator;

  constructor(readonly page: Page) {
    this.username = page.getByTestId('username');
    this.password = page.getByTestId('password');
    this.loginButton = page.getByTestId('login-button');
    this.error = page.getByTestId('error');
    this.errorCloseButton = page.getByTestId('error-button');
  }

  async goto() {
    await this.page.goto('/');
  }

  /** Fills the form and clicks Login. Pass '' to leave a field empty. */
  async login(username: string, password: string = PASSWORD) {
    if (username) await this.username.fill(username);
    if (password) await this.password.fill(password);
    await this.loginButton.click();
  }

  async closeError() {
    await this.errorCloseButton.click();
  }
}
