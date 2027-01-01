import { expectBody, expectError } from '../../../api/assertions';
import { userListSchema, userSchema } from '../../../api/schemas';
import { expect, test } from '../../../fixtures/apiFixtures';
import { environment } from '../../../utils/environment';
import { buildUser, withoutPassword } from '../../../utils/testData';

test.describe('Users API', { tag: ['@api', '@regression'] }, () => {
  test(
    'USER-API-01 the list is paginated and responds within budget',
    { tag: '@smoke' },
    async ({ adminApi }) => {
      const startedAt = performance.now();
      const response = await adminApi.users.list({ page: 1, pageSize: 3 });
      const elapsedMs = performance.now() - startedAt;

      const list = await expectBody(response, 200, userListSchema);
      expect(list).toMatchObject({ page: 1, pageSize: 3 });
      expect(list.data).toHaveLength(3);
      expect(list.total).toBeGreaterThan(3);
      expect(elapsedMs).toBeLessThan(environment.responseTimeBudgetMs);
    },
  );

  test('USER-API-02 pages do not overlap', async ({ adminApi, testUsers }) => {
    const { lastName } = buildUser();
    const created = [
      await testUsers.create({ lastName }),
      await testUsers.create({ lastName }),
      await testUsers.create({ lastName }),
    ];

    const readPage = async (page: number) => {
      const response = await adminApi.users.list({ search: lastName, page, pageSize: 2 });
      return expectBody(response, 200, userListSchema);
    };
    const first = await readPage(1);
    const second = await readPage(2);

    expect(first.total).toBe(3);
    const ids = [...first.data, ...second.data].map((user) => user.id);
    expect(ids).toEqual(created.map((user) => user.id));
  });

  test('USER-API-03 filters return only matching users', async ({ adminApi, testUsers }) => {
    const { lastName } = buildUser();
    await testUsers.create({ lastName });
    await testUsers.create({ lastName, role: 'admin' });
    const match = await testUsers.create({ lastName, role: 'admin', status: 'inactive' });

    const response = await adminApi.users.list({
      search: lastName,
      role: 'admin',
      status: 'inactive',
    });

    const list = await expectBody(response, 200, userListSchema);
    expect(list.data.map((user) => user.id)).toEqual([match.id]);
  });

  test(
    'USER-API-04 a single user can be read by ID',
    { tag: '@smoke' },
    async ({ adminApi, standardUser }) => {
      const user = await expectBody(await adminApi.users.get(standardUser.id), 200, userSchema);

      const expected = withoutPassword(standardUser);
      expect(user).toEqual(expected);
    },
  );

  test(
    'USER-API-05 creating a user stores exactly what was sent',
    { tag: ['@smoke', '@critical'] },
    async ({ adminApi, testUsers }) => {
      const details = buildUser();
      testUsers.deleteAfterTest(details.username);

      const response = await adminApi.users.create(details);

      const created = await expectBody(response, 201, userSchema);
      const sent = withoutPassword(details);
      expect(created).toMatchObject(sent);
      expect(response.headers()['location']).toBe(`/api/users/${created.id}`);

      const stored = await expectBody(await adminApi.users.get(created.id), 200, userSchema);
      expect(stored).toEqual(created);
    },
  );

  test('USER-API-06 a partial update changes only the given field', async ({
    adminApi,
    standardUser,
  }) => {
    const response = await adminApi.users.update(standardUser.id, { department: 'Legal' });
    await expectBody(response, 200, userSchema);

    const stored = await expectBody(await adminApi.users.get(standardUser.id), 200, userSchema);
    const original = withoutPassword(standardUser);
    expect(stored).toEqual({
      ...original,
      department: 'Legal',
      updatedAt: stored.updatedAt,
    });
    expect(Date.parse(stored.updatedAt)).toBeGreaterThanOrEqual(Date.parse(original.updatedAt));
  });

  test(
    'USER-API-07 a deleted user is gone',
    { tag: '@critical' },
    async ({ adminApi, standardUser }) => {
      const response = await adminApi.users.delete(standardUser.id);
      expect(response.status()).toBe(204);
      expect(await response.text()).toBe('');

      await expectError(await adminApi.users.get(standardUser.id), 404, 'USER_NOT_FOUND');
    },
  );
});
