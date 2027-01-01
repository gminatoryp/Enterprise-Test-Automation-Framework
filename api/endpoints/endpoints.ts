/** Every API path in one place. */
export const endpoints = {
  login: '/api/auth/login',
  logout: '/api/auth/logout',
  register: '/api/auth/register',
  me: '/api/auth/me',
  users: '/api/users',
  user: (id: number | string) => `/api/users/${id}`,
  adminSummary: '/api/admin/summary',
  auditLog: '/api/admin/audit-log',
};
