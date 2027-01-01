import { expectBody } from '../../../api/assertions';
import { userListSchema } from '../../../api/schemas';
import { expect, test } from '../../../fixtures/testFixtures';
import { environment } from '../../../utils/environment';
import { buildUser } from '../../../utils/testData';

test.describe('User management page', { tag: ['@ui', '@regression'] }, () => {
  test.beforeEach(async ({ signInAs, userManagementPage }) => {
    await signInAs(environment.admin);
    await userManagementPage.goto();
  });

  test(
    'USER-UI-01 the list shows each user with their details',
    { tag: '@smoke' },
    async ({ userManagementPage, standardUser }) => {
      await userManagementPage.search(standardUser.username);

      const row = userManagementPage.row(standardUser.username);
      await expect(row).toContainText(`${standardUser.firstName} ${standardUser.lastName}`);
      await expect(row).toContainText(standardUser.email);
      await expect(row).toContainText(standardUser.department);
      await expect(row).toContainText('Standard user');
      await expect(row).toContainText('Active');
    },
  );

  test('USER-UI-02 search narrows the list to matching users', async ({
    userManagementPage,
    testUsers,
  }) => {
    const wanted = await testUsers.create();
    const other = await testUsers.create();

    await userManagementPage.search(wanted.email);

    await expect(userManagementPage.resultCount).toHaveText('1 user');
    await expect(userManagementPage.row(wanted.username)).toBeVisible();
    await expect(userManagementPage.row(other.username)).toBeHidden();
  });

  test('USER-UI-03 role and status filters combine with search', async ({
    userManagementPage,
    testUsers,
  }) => {
    // A shared last name keeps other tests' users out of these results.
    const { lastName } = buildUser();
    const activeUser = await testUsers.create({ lastName });
    const inactiveUser = await testUsers.create({ lastName, status: 'inactive' });
    const inactiveAdmin = await testUsers.create({ lastName, status: 'inactive', role: 'admin' });

    await userManagementPage.search(lastName);
    await expect(userManagementPage.resultCount).toHaveText('3 users');

    await userManagementPage.filterByStatus('Inactive');
    await expect(userManagementPage.resultCount).toHaveText('2 users');
    await expect(userManagementPage.row(activeUser.username)).toBeHidden();

    await userManagementPage.filterByRole('Administrator');
    await expect(userManagementPage.resultCount).toHaveText('1 user');
    await expect(userManagementPage.row(inactiveAdmin.username)).toBeVisible();
    await expect(userManagementPage.row(inactiveUser.username)).toBeHidden();
  });

  test('USER-UI-04 a search with no matches says so', async ({ userManagementPage }) => {
    await userManagementPage.search(buildUser().username);

    await expect(userManagementPage.resultCount).toHaveText('No users match your search.');
    await expect(userManagementPage.rows).toHaveCount(0);
  });

  test(
    'USER-UI-05 an administrator can create a user',
    { tag: '@critical' },
    async ({ userManagementPage, testUsers, adminApi }) => {
      const newUser = buildUser({ role: 'admin' });
      testUsers.deleteAfterTest(newUser.username);

      await userManagementPage.openNewUser();
      await userManagementPage.fillUserForm(newUser);
      await userManagementPage.saveUser();

      await expect(userManagementPage.notice).toHaveText(`${newUser.username} was created.`);
      await expect(userManagementPage.userDialog).toBeHidden();

      // The screen says it worked. Ask the API whether it really did.
      const response = await adminApi.users.list({ search: newUser.username });
      const { data } = await expectBody(response, 200, userListSchema);
      expect(data).toHaveLength(1);
      expect(data[0]).toMatchObject({ email: newUser.email, role: 'admin', status: 'active' });
    },
  );

  test('USER-UI-06 an administrator can edit a user', async ({
    userManagementPage,
    standardUser,
  }) => {
    await userManagementPage.search(standardUser.username);
    await userManagementPage.openEdit(standardUser.username);
    await userManagementPage.fillUserForm({ department: 'Finance', status: 'inactive' });
    await userManagementPage.saveUser();

    await expect(userManagementPage.notice).toHaveText(`${standardUser.username} was updated.`);
    const row = userManagementPage.row(standardUser.username);
    await expect(row).toContainText('Finance');
    await expect(row).toContainText('Inactive');
    await expect(row).toContainText(standardUser.email);
  });

  test(
    'USER-UI-07 deleting a user requires confirmation',
    { tag: '@critical' },
    async ({ userManagementPage, standardUser }) => {
      const row = userManagementPage.row(standardUser.username);
      await userManagementPage.search(standardUser.username);

      await userManagementPage.openDelete(standardUser.username);
      await expect(userManagementPage.deleteDialog).toBeVisible();
      await userManagementPage.cancelDelete();
      await expect(userManagementPage.deleteDialog).toBeHidden();
      await expect(row).toBeVisible();

      await userManagementPage.openDelete(standardUser.username);
      await userManagementPage.confirmDelete();
      await expect(userManagementPage.notice).toHaveText(`${standardUser.username} was deleted.`);
      await expect(row).toBeHidden();
    },
  );

  test(
    'USER-UI-08 the form explains invalid and missing values',
    { tag: '@negative' },
    async ({ userManagementPage }) => {
      const { userDialog } = userManagementPage;

      await userManagementPage.openNewUser();
      await userManagementPage.fillUserForm(
        buildUser({ firstName: '', email: 'not-an-email', password: 'short' }),
      );
      await userManagementPage.saveUser();

      await expect(userDialog.getByLabel('First name')).toHaveAccessibleDescription(
        'First name is required',
      );
      await expect(userDialog.getByLabel('Email')).toHaveAccessibleDescription(
        'Enter a valid email address',
      );
      await expect(userDialog.getByLabel('Temporary password')).toHaveAccessibleDescription(
        'Password must be at least 10 characters and include a number',
      );
      await expect(userDialog).toBeVisible();
    },
  );

  test(
    'USER-UI-09 markup in a name is shown as text, not run',
    { tag: '@negative' },
    async ({ page, userManagementPage, testUsers }) => {
      const firstName = '<img src=x alt=injected>';
      const user = await testUsers.create({ firstName });

      await userManagementPage.search(user.username);

      await expect(userManagementPage.row(user.username)).toContainText(firstName);
      await expect(page.getByRole('img', { name: 'injected' })).toHaveCount(0);
    },
  );
});
