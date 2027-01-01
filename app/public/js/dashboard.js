import { byId, loadHeader, roleLabel } from './common.js';

try {
  const user = await loadHeader();
  byId('welcome').textContent = `Welcome, ${user.firstName}`;
  byId('access-summary').textContent =
    `You are signed in as ${user.username} (${roleLabel(user.role)}).`;
} catch {
  byId('access-summary').textContent = 'Your account could not be loaded. Refresh to try again.';
}
