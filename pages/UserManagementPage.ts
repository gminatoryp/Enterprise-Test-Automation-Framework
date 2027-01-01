import type { Locator, Page } from '@playwright/test';
import type { NewUser } from '../api/schemas';

export class UserManagementPage {
  readonly table: Locator;
  readonly rows: Locator;
  readonly resultCount: Locator;
  readonly notice: Locator;
  readonly newUserButton: Locator;
  readonly userDialog: Locator;
  readonly deleteDialog: Locator;

  constructor(private readonly page: Page) {
    this.table = page.getByRole('table', { name: 'Users' });
    // Only data rows contain a link to a profile; the heading row does not.
    this.rows = this.table.getByRole('row').filter({ has: page.getByRole('link') });
    this.resultCount = page.getByTestId('result-count');
    this.notice = page.getByRole('status');
    this.newUserButton = page.getByRole('button', { name: 'New user' });
    this.userDialog = page.getByRole('dialog', { name: /^(New user|Edit )/ });
    this.deleteDialog = page.getByRole('dialog', { name: 'Delete user' });
  }

  async goto(): Promise<void> {
    await this.page.goto('/users');
  }

  /** Finds a row by username. Other tests add rows too, so never rely on position. */
  row(username: string): Locator {
    return this.rows.filter({
      has: this.page.getByRole('link', { name: username, exact: true }),
    });
  }

  async search(text: string): Promise<void> {
    await this.page.getByLabel('Search').fill(text);
  }

  async filterByRole(label: string): Promise<void> {
    await this.page.getByLabel('Filter by role').selectOption({ label });
  }

  async filterByStatus(label: string): Promise<void> {
    await this.page.getByLabel('Filter by status').selectOption({ label });
  }

  async openNewUser(): Promise<void> {
    await this.newUserButton.click();
  }

  async openEdit(username: string): Promise<void> {
    await this.page.getByRole('button', { name: `Edit ${username}` }).click();
  }

  async openDelete(username: string): Promise<void> {
    await this.page.getByRole('button', { name: `Delete ${username}` }).click();
  }

  /** Fills only the fields that are given, so creating and editing share one method. */
  async fillUserForm(user: Partial<NewUser>): Promise<void> {
    const textFields = {
      Username: user.username,
      'Temporary password': user.password,
      'First name': user.firstName,
      'Last name': user.lastName,
      Email: user.email,
      Department: user.department,
    };
    for (const [label, value] of Object.entries(textFields)) {
      if (value !== undefined) await this.userDialog.getByLabel(label).fill(value);
    }
    if (user.role) await this.userDialog.getByLabel('Role').selectOption(user.role);
    if (user.status) await this.userDialog.getByLabel('Status').selectOption(user.status);
  }

  async saveUser(): Promise<void> {
    await this.userDialog.getByRole('button', { name: 'Save user' }).click();
  }

  async confirmDelete(): Promise<void> {
    await this.deleteDialog.getByRole('button', { name: 'Delete user' }).click();
  }

  async cancelDelete(): Promise<void> {
    await this.deleteDialog.getByRole('button', { name: 'Cancel' }).click();
  }
}
