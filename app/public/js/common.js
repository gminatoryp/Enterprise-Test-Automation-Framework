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
    ...entries.map(([term, value]) => {
      const pair = element('div');
      pair.append(element('dt', term), element('dd', String(value)));
      return pair;
    }),
  );
}

/** A circle with the person's initials. Decorative: the name is always next to it. */
export function avatar({ firstName, lastName }) {
  const initials = `${firstName[0]}${lastName[0]}`.toUpperCase();
  return element('span', initials, { class: 'avatar', 'aria-hidden': 'true' });
}

/** Text with a colored dot in front. The text carries the meaning, not the color. */
export function dotLabel(text, color) {
  const label = element('span', '', { class: 'label' });
  label.append(element('span', '', { class: `dot ${color}` }), text);
  return label;
}

export function auditRow(entry) {
  const row = element('tr');
  const time = new Date(entry.at).toLocaleString();
  row.append(...[time, entry.actor, entry.action, entry.target].map((text) => element('td', text)));
  return row;
}

function icon(name) {
  const svgNamespace = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNamespace, 'svg');
  svg.setAttribute('aria-hidden', 'true');
  for (const [key, value] of [
    ['fill', 'none'],
    ['stroke', 'currentColor'],
    ['stroke-width', '1.6'],
  ]) {
    svg.setAttribute(key, value);
  }
  const use = document.createElementNS(svgNamespace, 'use');
  use.setAttribute('href', `/assets/icons.svg#${name}`);
  svg.append(use);
  return svg;
}

/** Draws the sidebar and returns the signed-in user. */
export async function loadHeader() {
  const user = await api('GET', '/api/auth/me');
  const header = byId('site-header');

  const brand = element('p', '', { class: 'brand' });
  brand.append(
    element('img', '', { src: '/assets/favicon.svg', alt: '', width: 32, height: 32 }),
    'Roster',
  );
  // Only visible on small screens, where the menu starts closed.
  const toggle = element('button', 'Menu', {
    type: 'button',
    class: 'menu-toggle',
    'aria-expanded': 'false',
  });
  toggle.addEventListener('click', () => {
    toggle.setAttribute('aria-expanded', String(header.classList.toggle('open')));
  });
  const top = element('div', '', { class: 'sidebar-top' });
  top.append(brand, toggle);

  const links = [
    ['/dashboard', 'Dashboard', 'dashboard'],
    ['/users', 'Users', 'users'],
    ['/profile', 'My profile', 'profile'],
  ];
  if (user.role === 'admin') links.push(['/admin', 'Administration', 'administration']);
  const nav = element('nav', '', { 'aria-label': 'Main' });
  for (const [href, text, iconName] of links) {
    const link = element('a', '', { href });
    link.append(icon(iconName), text);
    if (location.pathname === href) link.setAttribute('aria-current', 'page');
    nav.append(link);
  }

  const names = element('span', '', { class: 'person-text' });
  names.append(
    element('strong', `${user.firstName} ${user.lastName}`),
    element('span', user.email),
  );
  const person = element('div', '', { class: 'person' });
  person.append(avatar(user), names);
  const signOut = element('button', 'Sign out', { type: 'button' });
  signOut.addEventListener('click', async () => {
    await api('POST', '/api/auth/logout');
    location.assign('/login');
  });
  const account = element('div', '', { class: 'account' });
  account.append(person, signOut);

  header.append(top, nav, account);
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
