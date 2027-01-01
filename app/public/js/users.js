import {
  api,
  avatar,
  byId,
  clearErrors,
  dotLabel,
  element,
  loadHeader,
  onSubmit,
  roleLabel,
  statusLabel,
} from './common.js';

const PAGE_SIZE = 10;
const userDialog = byId('user-dialog');
const userForm = byId('user-form');
const deleteDialog = byId('delete-dialog');

let isAdmin = false;
let page = 1;
let latestRequest = 0;
let editing = null;
let deleting = null;

async function refresh() {
  const request = ++latestRequest;
  const query = new URLSearchParams({ page, pageSize: PAGE_SIZE });
  for (const [name, id] of [
    ['search', 'search'],
    ['role', 'role-filter'],
    ['status', 'status-filter'],
  ]) {
    if (byId(id).value) query.set(name, byId(id).value);
  }

  try {
    const { data, total } = await api('GET', `/api/users?${query}`);
    // Responses can arrive out of order while someone types. Only draw the newest.
    if (request !== latestRequest) return;
    const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    // Deleting the last row of the last page leaves us one page too far.
    if (page > pages) {
      page = pages;
      return refresh();
    }
    byId('user-rows').replaceChildren(...data.map(drawRow));
    byId('result-count').textContent =
      total === 0 ? 'No users match your search.' : `${total} ${total === 1 ? 'user' : 'users'}`;
    byId('page-label').textContent = `Page ${page} of ${pages}`;
    byId('previous').disabled = page === 1;
    byId('next').disabled = page === pages;
  } catch (error) {
    if (request !== latestRequest) return;
    byId('user-rows').replaceChildren();
    byId('result-count').textContent = `Users could not be loaded. ${error.message}.`;
  }
}

function drawRow(user) {
  const row = element('tr');
  const person = element('div', '', { class: 'person' });
  const names = element('div', '', { class: 'person-text' });
  names.append(
    element('a', user.username, { href: `/profile/${user.id}` }),
    element('span', `${user.firstName} ${user.lastName}`),
  );
  person.append(avatar(user), names);
  const cells = [
    person,
    user.email,
    user.department,
    dotLabel(roleLabel(user.role), user.role === 'admin' ? 'amber' : 'blue'),
    dotLabel(statusLabel(user.status), user.status === 'active' ? 'green' : 'grey'),
  ];
  for (const content of cells) {
    const cell = element('td');
    // append() adds strings as plain text, never as HTML.
    cell.append(content);
    row.append(cell);
  }
  if (isAdmin) {
    const actions = element('td');
    const edit = element('button', 'Edit', {
      type: 'button',
      'aria-label': `Edit ${user.username}`,
    });
    edit.addEventListener('click', () => openUserDialog(user));
    const remove = element('button', 'Delete', {
      type: 'button',
      'aria-label': `Delete ${user.username}`,
    });
    remove.addEventListener('click', () => openDeleteDialog(user));
    actions.append(edit, remove);
    row.append(actions);
  }
  return row;
}

function openUserDialog(user) {
  editing = user;
  userForm.reset();
  clearErrors(userForm);
  byId('dialog-title').textContent = user ? `Edit ${user.username}` : 'New user';
  byId('account-fields').hidden = Boolean(user);
  // Disabled inputs are left out of FormData, so an edit never sends username or password.
  for (const name of ['username', 'password']) userForm.elements.namedItem(name).disabled = !!user;
  for (const name of ['firstName', 'lastName', 'email', 'department', 'role', 'status']) {
    if (user) userForm.elements.namedItem(name).value = user[name];
  }
  userDialog.showModal();
}

function openDeleteDialog(user) {
  deleting = user;
  byId('delete-name').textContent = user.username;
  byId('delete-alert').hidden = true;
  deleteDialog.showModal();
}

onSubmit(userForm, async (values) => {
  const user = editing
    ? await api('PATCH', `/api/users/${editing.id}`, values)
    : await api('POST', '/api/users', values);
  userDialog.close();
  byId('notice').textContent = `${user.username} was ${editing ? 'updated' : 'created'}.`;
  await refresh();
});

byId('confirm-delete').addEventListener('click', async () => {
  try {
    await api('DELETE', `/api/users/${deleting.id}`);
    deleteDialog.close();
    byId('notice').textContent = `${deleting.username} was deleted.`;
    await refresh();
  } catch (error) {
    byId('delete-alert').textContent = error.message;
    byId('delete-alert').hidden = false;
  }
});

for (const button of document.querySelectorAll('[data-close]')) {
  button.addEventListener('click', () => button.closest('dialog').close());
}
byId('new-user').addEventListener('click', () => openUserDialog(null));
byId('filters').addEventListener('submit', (event) => event.preventDefault());
for (const id of ['search', 'role-filter', 'status-filter']) {
  byId(id).addEventListener('input', () => {
    page = 1;
    void refresh();
  });
}
byId('previous').addEventListener('click', () => {
  page -= 1;
  void refresh();
});
byId('next').addEventListener('click', () => {
  page += 1;
  void refresh();
});

try {
  isAdmin = (await loadHeader()).role === 'admin';
  byId('new-user').hidden = !isAdmin;
  byId('actions-heading').hidden = !isAdmin;
  await refresh();
} catch (error) {
  byId('result-count').textContent = `Users could not be loaded. ${error.message}.`;
}
