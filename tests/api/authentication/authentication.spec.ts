import { expectBody, expectError } from '../../../api/assertions';
import { ApiSession } from '../../../api/clients/ApiSession';
import { loginSchema, userSchema } from '../../../api/schemas';
import { expect, test } from '../../../fixtures/apiFixtures';
import { buildRegistration, unknownCredentials } from '../../../utils/testData';

test.describe('Authentication API', { tag: ['@api', '@regression'] }, () => {
  test(
    'AUTH-API-01 login returns a working token for the right user',
    { tag: ['@smoke', '@critical'] },
    async ({ anonymousApi, standardUser }) => {
      const { username, password } = standardUser;
      const response = await anonymousApi.auth.login({ username, password });

      const { token, user } = await expectBody(response, 200, loginSchema);
      expect(user.id).toBe(standardUser.id);
      expect(response.headers()['cache-control']).toBe('no-store');
      expect(response.headers()['set-cookie']).toContain('HttpOnly');

      const session = await ApiSession.open(`Bearer ${token}`);
      const me = await expectBody(await session.auth.me(), 200, userSchema);
      expect(me.username).toBe(username);
      await session.dispose();
    },
  );

  test(
    'AUTH-API-02 wrong username and wrong password are indistinguishable',
    { tag: '@negative' },
    async ({ anonymousApi, standardUser }) => {
      const wrongUsername = await anonymousApi.auth.login(unknownCredentials);
      const wrongPassword = await anonymousApi.auth.login({
        username: standardUser.username,
        password: unknownCredentials.password,
      });

      const first = await expectError(wrongUsername, 401, 'INVALID_CREDENTIALS');
      const second = await expectError(wrongPassword, 401, 'INVALID_CREDENTIALS');
      expect(second).toEqual(first);
    },
  );

  test(
    'AUTH-API-03 an inactive account cannot sign in',
    { tag: ['@negative', '@critical'] },
    async ({ anonymousApi, testUsers }) => {
      const { username, password } = await testUsers.create({ status: 'inactive' });

      const response = await anonymousApi.auth.login({ username, password });

      await expectError(response, 403, 'ACCOUNT_INACTIVE');
    },
  );

  test('AUTH-API-04 logout revokes the token', { tag: '@critical' }, async ({ standardApi }) => {
    expect((await standardApi.auth.logout()).status()).toBe(204);

    await expectError(await standardApi.auth.me(), 401, 'UNAUTHENTICATED');
  });

  test('AUTH-API-05 registration creates an active standard user', async ({
    anonymousApi,
    testUsers,
  }) => {
    const details = buildRegistration();
    testUsers.deleteAfterTest(details.username);

    const user = await expectBody(await anonymousApi.auth.register(details), 201, userSchema);

    expect(user).toMatchObject({ username: details.username, role: 'user', status: 'active' });
  });
});
