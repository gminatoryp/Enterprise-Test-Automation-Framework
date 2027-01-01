import { expect, test } from '../../../fixtures/testFixtures';
import { buildRegistration } from '../../../utils/testData';

test.describe('Registration page', { tag: ['@ui', '@regression'] }, () => {
  test(
    'AUTH-UI-08 a new person can register and is signed in as a standard user',
    { tag: '@critical' },
    async ({ page, registrationPage, dashboardPage, testUsers }) => {
      const details = buildRegistration({ firstName: 'Riley' });
      testUsers.deleteAfterTest(details.username);

      await registrationPage.goto();
      await registrationPage.register(details);

      await expect(dashboardPage.welcome('Riley')).toBeVisible();
      await expect(
        page.getByText(`You are signed in as ${details.username} (Standard user).`),
      ).toBeVisible();
    },
  );

  test(
    'AUTH-UI-09 registration explains a taken username and a weak password',
    { tag: '@negative' },
    async ({ page, registrationPage, standardUser }) => {
      await registrationPage.goto();

      await registrationPage.register(buildRegistration({ password: 'short' }));
      await expect(page.getByLabel('Password')).toHaveAccessibleDescription(
        'Password must be at least 10 characters and include a number',
      );

      await registrationPage.register(buildRegistration({ username: standardUser.username }));
      await expect(page.getByLabel('Username')).toHaveAccessibleDescription(
        'That username is already in use',
      );
      await expect(page).toHaveURL('/register');
    },
  );
});
