import { expect, test } from '../../../fixtures/testFixtures';
import { environment } from '../../../utils/environment';
import { unknownCredentials } from '../../../utils/testData';

test.describe('Login page', { tag: ['@ui', '@regression'] }, () => {
  test(
    'AUTH-UI-01 valid credentials open the dashboard',
    { tag: ['@smoke', '@critical'] },
    async ({ page, loginPage, dashboardPage, standardUser }) => {
      await loginPage.goto();
      await loginPage.signIn(standardUser);

      await expect(page).toHaveURL('/dashboard');
      await expect(dashboardPage.welcome(standardUser.firstName)).toBeVisible();
    },
  );

  test(
    'AUTH-UI-02 an unknown username is rejected',
    { tag: '@negative' },
    async ({ page, loginPage }) => {
      await loginPage.goto();
      await loginPage.signIn(unknownCredentials);

      await expect(loginPage.alert).toHaveText('Incorrect username or password');
      await expect(page).toHaveURL('/login');
    },
  );

  test(
    'AUTH-UI-03 a wrong password is rejected with the same message',
    { tag: '@negative' },
    async ({ page, loginPage, standardUser }) => {
      await loginPage.goto();
      await loginPage.signIn({ ...standardUser, password: unknownCredentials.password });

      // Identical to AUTH-UI-02: a different message would reveal which usernames exist.
      await expect(loginPage.alert).toHaveText('Incorrect username or password');
      await expect(page).toHaveURL('/login');
    },
  );

  test(
    'AUTH-UI-04 empty fields show a message for each field',
    { tag: '@negative' },
    async ({ page, loginPage }) => {
      await loginPage.goto();
      await loginPage.submit.click();

      await expect(loginPage.username).toHaveAccessibleDescription('Username is required');
      await expect(loginPage.password).toHaveAccessibleDescription('Password is required');
      await expect(page).toHaveURL('/login');
    },
  );

  test(
    'AUTH-UI-05 signing out ends the session',
    { tag: ['@smoke', '@critical'] },
    async ({ page, signInAs, dashboardPage, standardUser }) => {
      await signInAs(standardUser);
      await dashboardPage.goto();
      await dashboardPage.signOut();
      await expect(page).toHaveURL('/login');

      // Going back to a protected page proves the session is gone, not just the view.
      await page.goto('/users');
      await expect(page).toHaveURL('/login');
    },
  );

  for (const path of ['/dashboard', '/users', '/profile', '/admin']) {
    test(
      `AUTH-UI-06 opening ${path} without a session redirects to login`,
      { tag: ['@negative', '@critical'] },
      async ({ page, loginPage }) => {
        await page.goto(path);

        await expect(page).toHaveURL('/login');
        await expect(loginPage.submit).toBeVisible();
      },
    );
  }

  test(
    'AUTH-UI-07 the configured administrator can sign in through the form',
    { tag: '@smoke' },
    async ({ loginPage, dashboardPage }) => {
      await loginPage.goto();
      await loginPage.signIn(environment.admin);

      await expect(dashboardPage.administrationLink).toBeVisible();
    },
  );
});
