import { expect, test as base } from '@playwright/test';
import { expectBody } from '../api/assertions';
import { ApiSession } from '../api/clients/ApiSession';
import { userListSchema, userSchema, type NewUser, type User } from '../api/schemas';
import { environment } from '../utils/environment';
import { buildUser } from '../utils/testData';

/** A user that exists in the app, together with the password needed to sign in. */
export type TestUser = User & { password: string };

export interface TestUsers {
  /** Creates a user through the API. It is deleted when the test ends. */
  create(overrides?: Partial<NewUser>): Promise<TestUser>;
  /** Registers a user that the test creates some other way, so it is deleted too. */
  deleteAfterTest(username: string): void;
}

interface ApiFixtures {
  anonymousApi: ApiSession;
  testUsers: TestUsers;
  standardUser: TestUser;
  standardApi: ApiSession;
}

interface ApiWorkerFixtures {
  adminApi: ApiSession;
}

export const test = base.extend<ApiFixtures, ApiWorkerFixtures>({
  // Worker scope: one admin sign-in per worker process rather than one per test.
  // Safe to share because tests never sign this session out or change the admin.
  adminApi: [
    async ({}, use) => {
      const session = await ApiSession.signIn(environment.admin);
      await use(session);
      await session.dispose();
    },
    { scope: 'worker' },
  ],

  anonymousApi: async ({}, use) => {
    const session = await ApiSession.open();
    await use(session);
    await session.dispose();
  },

  testUsers: async ({ adminApi }, use) => {
    const usernames: string[] = [];

    await use({
      async create(overrides) {
        const details = buildUser(overrides);
        // Remember it before creating it, so a failure halfway still gets cleaned up.
        usernames.push(details.username);
        const user = await expectBody(await adminApi.users.create(details), 201, userSchema);
        return { ...user, password: details.password };
      },
      deleteAfterTest(username) {
        usernames.push(username);
      },
    });

    // Code after use() is teardown. It runs whether the test passed or failed.
    for (const username of usernames) {
      const response = await adminApi.users.list({ search: username, pageSize: 100 });
      const { data } = await expectBody(response, 200, userListSchema);
      // No match means the test already deleted the user, which is fine.
      for (const user of data.filter((candidate) => candidate.username === username)) {
        const deletion = await adminApi.users.delete(user.id);
        expect(deletion.status(), `Cleanup failed for ${username}`).toBe(204);
      }
    }
  },

  standardUser: async ({ testUsers }, use) => {
    await use(await testUsers.create());
  },

  standardApi: async ({ standardUser }, use) => {
    const session = await ApiSession.signIn(standardUser);
    await use(session);
    await session.dispose();
  },
});

export { expect };
