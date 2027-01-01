import { api, byId, element, fillDetails, loadHeader } from './common.js';

try {
  await loadHeader();
  const [summary, audit] = await Promise.all([
    api('GET', '/api/admin/summary'),
    api('GET', '/api/admin/audit-log'),
  ]);
  fillDetails(byId('summary'), [
    ['Total accounts', summary.total],
    ['Active', summary.active],
    ['Inactive', summary.inactive],
    ['Administrators', summary.administrators],
  ]);
  byId('audit-rows').replaceChildren(
    ...audit.data.map((entry) => {
      const row = element('tr');
      const time = new Date(entry.at).toLocaleString();
      row.append(...[time, entry.actor, entry.action, entry.target].map((t) => element('td', t)));
      return row;
    }),
  );
  byId('page-status').textContent = audit.data.length ? '' : 'No account changes recorded yet.';
} catch (error) {
  byId('page-status').textContent = `Administration data could not be loaded. ${error.message}.`;
}
