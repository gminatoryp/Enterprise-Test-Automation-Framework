import { expect, test } from '../../../fixtures/testFixtures';
import { environment } from '../../../utils/environment';

test.describe('Role-based access in the UI', { tag: ['@ui', '@regression'] }, () => {
  test(
    'RBAC-UI-01 an administrator can open the administration area',
    { tag: ['@smoke', '@critical'] },
    async ({ signInAs, dashboardPage, administrationPage }) => {
      await signInAs(environment.admin);
      await dashboardPage.goto();
      await dashboardPage.administrationLink.click();

      await expect(administrationPage.heading).toBeVisible();
      await expect(administrationPage.accountSummary).toContainText('Total accounts');
    },
  );

  test('RBAC-UI-02 the audit log records who created an account', async ({
    signInAs,
    administrationPage,
    standardUser,
  }) => {
    await signInAs(environment.admin);
    await administrationPage.goto();

    const entry = administrationPage.auditLog
      .getByRole('row')
      .filter({ hasText: standardUser.username });
    await expect(entry).toContainText(environment.admin.username);
    await expect(entry).toContainText('created');
  });

  test(
    'RBAC-UI-03 a standard user can browse users but sees no admin controls',
    { tag: '@critical' },
    async ({ page, signInAs, dashboardPage, userManagementPage, standardUser }) => {
      await signInAs(standardUser);
      await userManagementPage.goto();
      await userManagementPage.search(standardUser.username);

      // Wait for the row first: "hidden" would also be true of a page still loading.
      await expect(userManagementPage.row(standardUser.username)).toBeVisible();
      await expect(userManagementPage.newUserButton).toBeHidden();
      await expect(page.getByRole('button', { name: /^(Edit|Delete) / })).toHaveCount(0);
      await expect(dashboardPage.administrationLink).toHaveCount(0);
    },
  );

  test(
    'RBAC-UI-04 a standard user who types the admin address is refused',
    { tag: ['@negative', '@critical'] },
    async ({ signInAs, administrationPage, standardUser }) => {
      await signInAs(standardUser);
      const response = await administrationPage.goto();

      expect(response?.status()).toBe(403);
      await expect(administrationPage.accessDenied).toBeVisible();
      await expect(administrationPage.accountSummary).toBeHidden();
    },
  );
});
