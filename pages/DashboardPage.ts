import type { Locator, Page } from '@playwright/test';

export class DashboardPage {
  readonly navigation: Locator;
  readonly administrationLink: Locator;

  constructor(private readonly page: Page) {
    this.navigation = page.getByRole('navigation', { name: 'Main' });
    this.administrationLink = this.navigation.getByRole('link', { name: 'Administration' });
  }

  async goto(): Promise<void> {
    await this.page.goto('/dashboard');
  }

  welcome(firstName: string): Locator {
    return this.page.getByRole('heading', { name: `Welcome, ${firstName}` });
  }

  async signOut(): Promise<void> {
    await this.page.getByRole('button', { name: 'Sign out' }).click();
  }
}
