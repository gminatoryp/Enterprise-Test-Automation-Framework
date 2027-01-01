import { randomUUID } from 'node:crypto';
import type { NewUser, RegistrationDetails } from '../api/schemas';

/** Every record created by a test starts with this, so stray data is easy to recognize. */
export const TEST_USER_PREFIX = 'qa-';

/**
 * Builds a valid new user. Each call gets a random suffix, so tests running in
 * parallel never collide. Pass overrides for the fields your test cares about.
 */
export function buildUser(overrides: Partial<NewUser> = {}): NewUser {
  const id = randomUUID().slice(0, 8);
  return {
    username: `${TEST_USER_PREFIX}${id}`,
    password: `Temp-${randomUUID()}`,
    firstName: 'Quinn',
    lastName: `Tester-${id}`,
    email: `${TEST_USER_PREFIX}${id}@example.com`,
    department: 'Quality',
    role: 'user',
    status: 'active',
    ...overrides,
  };
}

/** Self-registration takes the same details without role and status. */
export function buildRegistration(
  overrides: Partial<RegistrationDetails> = {},
): RegistrationDetails {
  const { username, password, firstName, lastName, email, department } = buildUser();
  return { username, password, firstName, lastName, email, department, ...overrides };
}

/** Valid-looking values that match no account. */
export const unknownCredentials = { username: 'qa-nobody', password: 'not-a-real-password-1' };
export const unknownUserId = 999_999_999;

/** The API never returns passwords, so drop ours before comparing with a response. */
export function withoutPassword<T extends { password: string }>(user: T): Omit<T, 'password'> {
  const copy: Partial<T> = { ...user };
  delete copy.password;
  return copy as Omit<T, 'password'>;
}
