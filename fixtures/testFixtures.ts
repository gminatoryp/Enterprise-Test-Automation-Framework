import type { Credentials } from '../api/schemas';
import { expectBody } from '../api/assertions';
import { AuthClient } from '../api/clients/AuthClient';
import { loginSchema } from '../api/schemas';
import { AdministrationPage } from '../pages/AdministrationPage';
import { DashboardPage } from '../pages/DashboardPage';
import { LoginPage } from '../pages/LoginPage';
import { ProfilePage } from '../pages/ProfilePage';
import { RegistrationPage } from '../pages/RegistrationPage';
import { UserManagementPage } from '../pages/UserManagementPage';
import { test as apiTest } from './apiFixtures';

interface UiFixtures {
  /** Signs the browser in without using the login form. */
  signInAs: (credentials: Credentials) => Promise<void>;
  loginPage: LoginPage;
  registrationPage: RegistrationPage;
  dashboardPage: DashboardPage;
  userManagementPage: UserManagementPage;
  profilePage: ProfilePage;
  administrationPage: AdministrationPage;
}

/** UI tests get every API fixture as well, for fast setup and for checking results. */
export const test = apiTest.extend<UiFixtures>({
  signInAs: async ({ context }, use) => {
    await use(async ({ username, password }) => {
      // context.request shares its cookies with the browser, so this API login
      // also signs the page in. Only the login tests need to go through the form.
      const response = await new AuthClient(context.request).login({ username, password });
      await expectBody(response, 200, loginSchema);
    });
  },

  loginPage: async ({ page }, use) => use(new LoginPage(page)),
  registrationPage: async ({ page }, use) => use(new RegistrationPage(page)),
  dashboardPage: async ({ page }, use) => use(new DashboardPage(page)),
  userManagementPage: async ({ page }, use) => use(new UserManagementPage(page)),
  profilePage: async ({ page }, use) => use(new ProfilePage(page)),
  administrationPage: async ({ page }, use) => use(new AdministrationPage(page)),
});

export { expect } from '@playwright/test';
