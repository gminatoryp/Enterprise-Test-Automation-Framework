import { randomUUID } from 'node:crypto';
import type { NewUser, Store } from './store';

/** Creates the administrator plus a few fictional people so the app looks realistic. */
export function seed(store: Store, admin: { username: string; password: string }): void {
  store.addUser({
    username: admin.username,
    password: admin.password,
    firstName: 'Site',
    lastName: 'Administrator',
    email: 'administrator@example.com',
    department: 'IT',
    role: 'admin',
    status: 'active',
  });

  const people: [string, string, string, NewUser['role'], NewUser['status']][] = [
    ['Alice', 'Marsh', 'Finance', 'user', 'active'],
    ['Ben', 'Okoro', 'Engineering', 'user', 'active'],
    ['Carla', 'Reyes', 'Human Resources', 'admin', 'active'],
    ['Dev', 'Patel', 'Engineering', 'user', 'inactive'],
    ['Erin', 'Walsh', 'Operations', 'user', 'active'],
    ['Farid', 'Haddad', 'Finance', 'user', 'inactive'],
  ];
  for (const [firstName, lastName, department, role, status] of people) {
    const username = `${firstName}.${lastName}`.toLowerCase();
    store.addUser({
      username,
      // Random and never shown: nobody signs in as these people.
      password: randomUUID(),
      firstName,
      lastName,
      email: `${username}@example.com`,
      department,
      role,
      status,
    });
  }
}
