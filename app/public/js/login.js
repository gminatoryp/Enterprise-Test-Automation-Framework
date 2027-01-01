import { api, byId, onSubmit } from './common.js';

onSubmit(byId('login-form'), async (values) => {
  await api('POST', '/api/auth/login', values);
  location.assign('/dashboard');
});
