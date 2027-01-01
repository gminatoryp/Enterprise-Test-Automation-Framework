import { api, byId, onSubmit } from './common.js';

onSubmit(byId('register-form'), async (values) => {
  await api('POST', '/api/auth/register', values);
  await api('POST', '/api/auth/login', { username: values.username, password: values.password });
  location.assign('/dashboard');
});
