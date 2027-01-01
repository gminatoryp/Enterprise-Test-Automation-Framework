import { expectBody, expectError } from '../../api/assertions';
import { ApiSession } from '../../api/clients/ApiSession';
import { endpoints } from '../../api/endpoints/endpoints';
import { userListSchema, userSchema } from '../../api/schemas';
import { expect, test } from '../../fixtures/apiFixtures';
import { buildRegistration, buildUser, unknownUserId, withoutPassword } from '../../utils/testData';

test.describe('Invalid API requests', { tag: ['@api', '@negative', '@regression'] }, () => {
  test('NEG-01 an empty create request names every required field', async ({ adminApi }) => {
    const error = await expectError(await adminApi.users.create({}), 400, 'VALIDATION_ERROR');

    expect(error.details.map((detail) => detail.field).sort()).toEqual(
      Object.keys(buildUser()).sort(),
    );
  });

  for (const [field, value] of [
    ['email', 'not-an-email'],
    ['password', 'short'],
    ['role', 'superuser'],
    ['status', 'deleted'],
    ['username', 'has spaces'],
    ['firstName', 'x'.repeat(51)],
    ['department', 42],
  ] as const) {
    test(`NEG-02 creating a user with an invalid ${field} is rejected`, async ({
      adminApi,
      testUsers,
    }) => {
      const details = buildUser();
      // Only matters if the app wrongly accepts the request.
      testUsers.deleteAfterTest(details.username);

      const response = await adminApi.users.create({ ...details, [field]: value });

      const error = await expectError(response, 400, 'VALIDATION_ERROR');
      expect(error.details.map((detail) => detail.field)).toEqual([field]);

      const list = await adminApi.users.list({ search: details.email });
      expect((await expectBody(list, 200, userListSchema)).total).toBe(0);
    });
  }

  test(
    'NEG-03 registration cannot be used to claim the administrator role',
    { tag: '@critical' },
    async ({ anonymousApi, testUsers }) => {
      const details = buildRegistration();
      testUsers.deleteAfterTest(details.username);

      const response = await anonymousApi.auth.register({ ...details, role: 'admin' });

      await expectError(response, 400, 'VALIDATION_ERROR');
    },
  );

  test('NEG-04 malformed user IDs are rejected', async ({ adminApi }) => {
    for (const id of ['abc', '0', '-1', '1.5']) {
      await test.step(`ID "${id}"`, async () => {
        await expectError(await adminApi.users.get(id), 400, 'VALIDATION_ERROR');
      });
    }
  });

  test('NEG-05 an unknown user ID returns 404 for every operation', async ({ adminApi }) => {
    const responses = [
      await adminApi.users.get(unknownUserId),
      await adminApi.users.update(unknownUserId, { department: 'Nowhere' }),
      await adminApi.users.delete(unknownUserId),
    ];
    for (const response of responses) await expectError(response, 404, 'USER_NOT_FOUND');
  });

  test('NEG-06 usernames and emails must be unique, ignoring case', async ({
    adminApi,
    testUsers,
    standardUser,
  }) => {
    for (const field of ['username', 'email'] as const) {
      const details = buildUser({ [field]: standardUser[field].toUpperCase() });
      testUsers.deleteAfterTest(details.username);

      const error = await expectError(await adminApi.users.create(details), 409, 'DUPLICATE_USER');
      expect(error.details[0]?.field).toBe(field);
    }
  });

  test('NEG-07 a rejected update leaves the user unchanged', async ({ adminApi, standardUser }) => {
    const invalid = { department: 'Finance', email: 'not-an-email' };
    await expectError(
      await adminApi.users.update(standardUser.id, invalid),
      400,
      'VALIDATION_ERROR',
    );
    await expectError(await adminApi.users.update(standardUser.id, {}), 400, 'VALIDATION_ERROR');

    const stored = await expectBody(await adminApi.users.get(standardUser.id), 200, userSchema);
    const original = withoutPassword(standardUser);
    expect(stored).toEqual(original);
  });

  test('NEG-08 a body that is not JSON gets a clear error', async ({ anonymousApi }) => {
    const response = await anonymousApi.request.post(endpoints.login, {
      headers: { 'Content-Type': 'application/json' },
      data: Buffer.from('{"username": '),
    });

    await expectError(response, 400, 'MALFORMED_JSON');
  });

  test('NEG-09 login reports each missing field', async ({ anonymousApi }) => {
    const error = await expectError(await anonymousApi.auth.login({}), 400, 'VALIDATION_ERROR');

    expect(error.details.map((detail) => detail.field)).toEqual(['username', 'password']);
  });

  test(
    'NEG-10 an administrator cannot lock themselves out',
    { tag: '@critical' },
    async ({ testUsers }) => {
      // Uses its own administrator. If this rule broke, the shared one would be lost.
      const admin = await testUsers.create({ role: 'admin' });
      const session = await ApiSession.signIn(admin);

      for (const response of [
        await session.users.delete(admin.id),
        await session.users.update(admin.id, { role: 'user' }),
        await session.users.update(admin.id, { status: 'inactive' }),
      ]) {
        await expectError(response, 409, 'SELF_LOCKOUT');
      }
      await session.dispose();
    },
  );
});
