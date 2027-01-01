import type { Locator, Page } from '@playwright/test';

export class AdministrationPage {
  readonly heading: Locator;
  readonly accountSummary: Locator;
  readonly auditLog: Locator;
  readonly accessDenied: Locator;

  constructor(private readonly page: Page) {
    this.heading = page.getByRole('heading', { name: 'Administration', level: 1 });
    this.accountSummary = page.getByRole('region', { name: 'Account summary' });
    this.auditLog = page.getByRole('table', { name: 'Audit log' });
    this.accessDenied = page.getByRole('heading', { name: 'Access denied' });
  }

  /** Returns the response so a test can check the HTTP status of the page itself. */
  goto() {
    return this.page.goto('/admin');
  }
}
