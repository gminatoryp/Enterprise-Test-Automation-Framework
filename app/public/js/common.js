/** Calls the API. Throws an Error carrying `status` and `details` when it fails. */
export async function api(method, path, body) {
  const response = await fetch(path, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  if (response.status === 204) return undefined;
  const payload = await response.json();
  if (response.ok) return payload;
  // A session can end while a page is open, for example when an admin deactivates the user.
  if (response.status === 401 && location.pathname !== '/login') location.assign('/login');
  throw Object.assign(new Error(payload.error.message), {
    status: response.status,
    details: payload.error.details,
  });
}

/** Creates an element. Uses textContent, so user-supplied text is never parsed as HTML. */
export function element(tag, text = '', attributes = {}) {
  const node = document.createElement(tag);
  node.textContent = text;
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  return node;
}

export const byId = (id) => document.getElementById(id);
export const roleLabel = (role) => (role === 'admin' ? 'Administrator' : 'Standard user');
export const statusLabel = (status) => (status === 'active' ? 'Active' : 'Inactive');

export function fillDetails(list, entries) {
  list.replaceChildren(
    ...entries.flatMap(([term, value]) => [element('dt', term), element('dd', String(value))]),
  );
}

/** Draws the header and returns the signed-in user. */
export async function loadHeader() {
  const user = await api('GET', '/api/auth/me');
  const links = [
    ['/dashboard', 'Dashboard'],
    ['/users', 'Users'],
    ['/profile', 'My profile'],
  ];
  if (user.role === 'admin') links.push(['/admin', 'Administration']);

  const nav = element('nav', '', { 'aria-label': 'Main' });
  for (const [href, text] of links) {
    const link = element('a', text, { href });
    if (location.pathname === href) link.setAttribute('aria-current', 'page');
    nav.append(link);
  }
  const signOut = element('button', 'Sign out', { type: 'button' });
  signOut.addEventListener('click', async () => {
    await api('POST', '/api/auth/logout');
    location.assign('/login');
  });
  byId('site-header').append(element('strong', 'Roster'), nav, signOut);
  return user;
}

export function clearErrors(form) {
  byId('form-alert').hidden = true;
  for (const message of form.querySelectorAll('.field-error')) message.textContent = '';
  for (const input of form.querySelectorAll('[aria-invalid]'))
    input.removeAttribute('aria-invalid');
}

/** Shows field errors next to their inputs, and anything else in the alert. */
export function showErrors(form, error) {
  const unplaced = [];
  for (const { field, message } of error.details ?? []) {
    const input = form.elements.namedItem(field);
    if (!input) {
      unplaced.push(message);
      continue;
    }
    input.setAttribute('aria-invalid', 'true');
    const slot = byId(`${field}-error`);
    if (!slot.textContent) slot.textContent = message;
  }
  form.querySelector('[aria-invalid]')?.focus();
  if (!error.details?.length || unplaced.length) {
    const alert = byId('form-alert');
    alert.textContent = unplaced[0] ?? error.message;
    alert.hidden = false;
  }
}

/** Runs `save` on submit, blocking double submission and displaying any errors. */
export function onSubmit(form, save) {
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearErrors(form);
    const button = form.querySelector('[type=submit]');
    button.disabled = true;
    try {
      await save(Object.fromEntries(new FormData(form)));
    } catch (error) {
      showErrors(form, error);
    } finally {
      button.disabled = false;
    }
  });
}
