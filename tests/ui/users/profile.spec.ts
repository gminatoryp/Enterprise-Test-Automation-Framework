import { expect, test } from '../../../fixtures/testFixtures';

test.describe('Profile page', { tag: ['@ui', '@regression'] }, () => {
  test('USER-UI-10 a user can update their own profile', async ({
    page,
    signInAs,
    profilePage,
    standardUser,
  }) => {
    await signInAs(standardUser);
    await profilePage.goto();
    await expect(profilePage.department).toHaveValue(standardUser.department);

    await profilePage.updateDepartment('Research');
    await expect(profilePage.status).toHaveText('Your profile was updated.');

    await page.reload();
    await expect(profilePage.details.filter({ hasText: 'Research' })).toBeVisible();
  });

  test("USER-UI-11 another person's profile is read-only", async ({
    signInAs,
    profilePage,
    standardUser,
    testUsers,
  }) => {
    const colleague = await testUsers.create({ firstName: 'Morgan' });

    await signInAs(standardUser);
    await profilePage.goto(colleague.id);

    await expect(profilePage.name).toHaveText(`Morgan ${colleague.lastName}`);
    await expect(profilePage.details.filter({ hasText: colleague.email })).toBeVisible();
    await expect(profilePage.saveButton).toBeHidden();
  });
});
