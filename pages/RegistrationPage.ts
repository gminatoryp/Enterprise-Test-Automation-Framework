import type { Page } from '@playwright/test';
import type { RegistrationDetails } from '../api/schemas';

export class RegistrationPage {
  constructor(private readonly page: Page) {}

  async goto(): Promise<void> {
    await this.page.goto('/register');
  }

  async register(details: RegistrationDetails): Promise<void> {
    await this.page.getByLabel('Username').fill(details.username);
    await this.page.getByLabel('First name').fill(details.firstName);
    await this.page.getByLabel('Last name').fill(details.lastName);
    await this.page.getByLabel('Email').fill(details.email);
    await this.page.getByLabel('Department').fill(details.department);
    await this.page.getByLabel('Password').fill(details.password);
    await this.page.getByRole('button', { name: 'Create account' }).click();
  }
}
