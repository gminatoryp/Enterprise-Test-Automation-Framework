import { api, byId, fillDetails, loadHeader, onSubmit, roleLabel, statusLabel } from './common.js';

const form = byId('profile-form');
const pageStatus = byId('page-status');

function show(user) {
  byId('profile-name').textContent = `${user.firstName} ${user.lastName}`;
  fillDetails(byId('profile-details'), [
    ['Username', user.username],
    ['Email', user.email],
    ['Department', user.department],
    ['Role', roleLabel(user.role)],
    ['Status', statusLabel(user.status)],
  ]);
}

try {
  const me = await loadHeader();
  const id = location.pathname.split('/')[2] ?? String(me.id);
  const user = await api('GET', `/api/users/${encodeURIComponent(id)}`);
  show(user);
  pageStatus.textContent = '';

  if (user.id === me.id) {
    for (const name of ['firstName', 'lastName', 'email', 'department']) {
      form.elements.namedItem(name).value = user[name];
    }
    byId('edit-section').hidden = false;
    onSubmit(form, async (values) => {
      pageStatus.textContent = '';
      show(await api('PATCH', `/api/users/${user.id}`, values));
      pageStatus.textContent = 'Your profile was updated.';
    });
  }
} catch (error) {
  pageStatus.textContent = `This profile could not be loaded. ${error.message}.`;
}
