import { expectBody, expectError } from '../../../api/assertions';
import { ApiSession } from '../../../api/clients/ApiSession';
import { auditLogSchema, summarySchema, userSchema } from '../../../api/schemas';
import { expect, test } from '../../../fixtures/apiFixtures';
import { buildUser, withoutPassword } from '../../../utils/testData';

test.describe('Authorization', { tag: ['@api', '@regression'] }, () => {
  test('RBAC-API-01 administrators can read the summary and audit log', async ({
    adminApi,
    standardUser,
  }) => {
    const summary = await expectBody(await adminApi.admin.summary(), 200, summarySchema);
    expect(summary.active + summary.inactive).toBe(summary.total);

    const log = await expectBody(await adminApi.admin.auditLog(), 200, auditLogSchema);
    expect(log.data).toContainEqual(
      expect.objectContaining({ action: 'created', target: standardUser.username }),
    );
  });

  test(
    'RBAC-API-02 a standard user cannot create, change or delete other users',
    { tag: ['@negative', '@critical'] },
    async ({ standardApi, adminApi, testUsers }) => {
      const victim = withoutPassword(await testUsers.create());
      const newUser = buildUser();
      testUsers.deleteAfterTest(newUser.username);

      const attempts = [
        await standardApi.users.create(newUser),
        await standardApi.users.update(victim.id, { department: 'Hijacked' }),
        await standardApi.users.delete(victim.id),
      ];
      for (const response of attempts) await expectError(response, 403, 'FORBIDDEN');

      // A 403 is only convincing if nothing changed behind it.
      const stored = await expectBody(await adminApi.users.get(victim.id), 200, userSchema);
      expect(stored).toEqual(victim);
    },
  );

  test(
    'RBAC-API-03 a standard user cannot promote themselves',
    { tag: ['@negative', '@critical'] },
    async ({ standardApi, standardUser }) => {
      const response = await standardApi.users.update(standardUser.id, { role: 'admin' });
      await expectError(response, 403, 'FORBIDDEN');

      const me = await expectBody(await standardApi.auth.me(), 200, userSchema);
      expect(me.role).toBe('user');
    },
  );

  test(
    'RBAC-API-04 a standard user cannot read administration data',
    { tag: '@negative' },
    async ({ standardApi }) => {
      await expectError(await standardApi.admin.summary(), 403, 'FORBIDDEN');
      await expectError(await standardApi.admin.auditLog(), 403, 'FORBIDDEN');
    },
  );

  for (const [description, header] of [
    ['no token', undefined],
    ['an invented token', `Bearer ${'0'.repeat(64)}`],
    ['the wrong scheme', 'Basic YWRtaW46YWRtaW4='],
  ] as const) {
    test(
      `RBAC-API-05 requests with ${description} are refused`,
      { tag: ['@negative', '@critical'] },
      async ({ standardUser }) => {
        const session = await ApiSession.open(header);

        const responses = [
          await session.users.list(),
          await session.users.get(standardUser.id),
          await session.users.create(buildUser()),
          await session.users.update(standardUser.id, { department: 'Hijacked' }),
          await session.users.delete(standardUser.id),
          await session.admin.summary(),
        ];

        for (const response of responses) {
          await expectError(response, 401, 'UNAUTHENTICATED');
          expect(response.headers()['www-authenticate']).toBe('Bearer');
        }
        await session.dispose();
      },
    );
  }
});
