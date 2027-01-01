import { expectBody, expectError } from '../../api/assertions';
import { ApiSession } from '../../api/clients/ApiSession';
import { userSchema } from '../../api/schemas';
import { expect, test } from '../../fixtures/testFixtures';
import { DashboardPage } from '../../pages/DashboardPage';
import { LoginPage } from '../../pages/LoginPage';
import { environment } from '../../utils/environment';
import { buildUser } from '../../utils/testData';

/**
 * End-to-end journeys that cross roles and layers. Single features are covered
 * in tests/ui and tests/api; these check that the features work together.
 */
test.describe('Critical workflows', { tag: ['@ui', '@regression', '@critical'] }, () => {
  test('FLOW-01 joiner to leaver: an account works from creation until deletion', async ({
    page,
    browser,
    signInAs,
    loginPage,
    dashboardPage,
    userManagementPage,
    testUsers,
    anonymousApi,
  }) => {
    const employee = buildUser({ firstName: 'Jordan' });
    testUsers.deleteAfterTest(employee.username);

    await test.step('The administrator creates the account', async () => {
      await signInAs(environment.admin);
      await userManagementPage.goto();
      await userManagementPage.openNewUser();
      await userManagementPage.fillUserForm(employee);
      await userManagementPage.saveUser();
      await expect(userManagementPage.notice).toHaveText(`${employee.username} was created.`);
    });

    await test.step('The employee signs in from their own browser', async () => {
      const employeeContext = await browser.newContext({ baseURL: environment.baseUrl });
      const employeePage = await employeeContext.newPage();
      await employeePage.goto('/login');
      await new LoginPage(employeePage).signIn(employee);
      await expect(new DashboardPage(employeePage).welcome('Jordan')).toBeVisible();
      await employeeContext.close();
    });

    await test.step('The administrator deletes the account', async () => {
      await userManagementPage.search(employee.username);
      await userManagementPage.openDelete(employee.username);
      await userManagementPage.confirmDelete();
      await expect(userManagementPage.notice).toHaveText(`${employee.username} was deleted.`);
    });

    await test.step('The employee can no longer sign in', async () => {
      await dashboardPage.signOut();
      await expect(page).toHaveURL('/login');
      await loginPage.signIn(employee);
      await expect(loginPage.alert).toHaveText('Incorrect username or password');
      const { username, password } = employee;
      const response = await anonymousApi.auth.login({ username, password });
      await expectError(response, 401, 'INVALID_CREDENTIALS');
    });
  });

  test('FLOW-02 a role change takes effect without signing in again', async ({
    signInAs,
    administrationPage,
    standardUser,
    adminApi,
  }) => {
    await signInAs(standardUser);
    await administrationPage.goto();
    await expect(administrationPage.accessDenied).toBeVisible();

    const promotion = await adminApi.users.update(standardUser.id, { role: 'admin' });
    await expectBody(promotion, 200, userSchema);
    await administrationPage.goto();
    await expect(administrationPage.accountSummary).toContainText('Total accounts');

    const demotion = await adminApi.users.update(standardUser.id, { role: 'user' });
    await expectBody(demotion, 200, userSchema);
    await administrationPage.goto();
    await expect(administrationPage.accessDenied).toBeVisible();
  });

  test('FLOW-03 deactivating a user ends every session they have open', async ({
    page,
    signInAs,
    profilePage,
    standardUser,
    adminApi,
  }) => {
    const apiSession = await ApiSession.signIn(standardUser);
    await signInAs(standardUser);
    await profilePage.goto();
    await expect(profilePage.department).toHaveValue(standardUser.department);

    const response = await adminApi.users.update(standardUser.id, { status: 'inactive' });
    await expectBody(response, 200, userSchema);

    // The page was already open. The next thing the user does must send them to login.
    await profilePage.updateDepartment('Too late');
    await expect(page).toHaveURL('/login');
    await expectError(await apiSession.auth.me(), 401, 'UNAUTHENTICATED');
    await apiSession.dispose();
  });
});
