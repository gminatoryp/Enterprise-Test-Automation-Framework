import { api, auditRow, byId, element, loadHeader, roleLabel } from './common.js';

const RECENT_CHANGES = 5;

const percent = (part, whole) => `${Math.round((part / whole) * 100)}%`;

/** The list endpoint already counts matches, so ask for one record and read `total`. */
async function countUsers(filter = '') {
  return (await api('GET', `/api/users?pageSize=1${filter}`)).total;
}

function figure(value, text) {
  const node = element('div');
  node.append(element('strong', String(value)), text);
  return node;
}

function drawRoles(standard, administrators) {
  const total = standard + administrators;
  const parts = [
    [standard, 'Standard users', 'blue'],
    [administrators, 'Administrators', 'amber'],
  ];
  byId('role-figures').replaceChildren(...parts.map(([count, text]) => figure(count, text)));
  byId('role-shares').replaceChildren(
    ...parts.map(([count]) => figure(percent(count, total), 'of accounts')),
  );
  byId('role-bar').replaceChildren(
    ...parts.map(([count, , color]) => {
      const part = element('span', '', { class: color });
      part.style.flexGrow = count;
      return part;
    }),
  );
}

function drawStatus(active, inactive) {
  const total = active + inactive;
  const parts = [
    [active, 'Active', 'green'],
    [inactive, 'Inactive', 'grey'],
  ];
  byId('total-accounts').textContent = total;

  let start = 0;
  const arcs = parts.map(([count, , color]) => {
    const arc = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    const share = (count / total) * 100;
    // pathLength makes the whole circle 100 units long, so lengths are percentages.
    for (const [name, value] of Object.entries({
      class: color,
      cx: 60,
      cy: 60,
      r: 48,
      pathLength: 100,
      'stroke-dasharray': `${Math.max(share - 1, 0)} 100`,
      'stroke-dashoffset': -start,
    })) {
      arc.setAttribute(name, value);
    }
    start += share;
    return arc;
  });
  byId('status-ring').replaceChildren(...arcs);

  byId('status-legend').replaceChildren(
    ...parts.map(([count, text, color]) => {
      const item = element('li');
      item.append(
        element('span', '', { class: `dot ${color}` }),
        text,
        element('b', `${count} (${percent(count, total)})`),
      );
      return item;
    }),
  );
}

async function drawActivity() {
  const { data } = await api('GET', '/api/admin/audit-log');
  byId('activity-rows').replaceChildren(...data.slice(0, RECENT_CHANGES).map(auditRow));
  byId('activity-empty').hidden = data.length > 0;
  byId('activity').querySelector('.table-wrap').hidden = data.length === 0;
  byId('activity').hidden = false;
}

try {
  const user = await loadHeader();
  byId('welcome').textContent = `Welcome, ${user.firstName}`;
  const [standard, administrators, active, inactive] = await Promise.all([
    countUsers('&role=user'),
    countUsers('&role=admin'),
    countUsers('&status=active'),
    countUsers('&status=inactive'),
  ]);
  drawRoles(standard, administrators);
  drawStatus(active, inactive);
  if (user.role === 'admin') await drawActivity();
  byId('access-summary').textContent =
    `You are signed in as ${user.username} (${roleLabel(user.role)}).`;
} catch {
  byId('access-summary').textContent = 'The dashboard could not be loaded. Refresh to try again.';
}
