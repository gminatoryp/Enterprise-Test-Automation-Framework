import type { Locator, Page } from '@playwright/test';

export class ProfilePage {
  readonly name: Locator;
  readonly department: Locator;
  readonly details: Locator;
  readonly status: Locator;
  readonly saveButton: Locator;

  constructor(private readonly page: Page) {
    this.name = page.getByRole('heading', { level: 1 });
    this.department = page.getByLabel('Department');
    this.details = page.getByRole('definition');
    this.status = page.getByRole('status');
    this.saveButton = page.getByRole('button', { name: 'Save changes' });
  }

  /** Opens your own profile, or someone else's when given their ID. */
  async goto(userId?: number): Promise<void> {
    await this.page.goto(userId === undefined ? '/profile' : `/profile/${userId}`);
  }

  async updateDepartment(department: string): Promise<void> {
    await this.department.fill(department);
    await this.saveButton.click();
  }
}
