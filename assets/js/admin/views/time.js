/**
 * PAGE 4 – Time Tracking
 */

import { store } from '../store.js';
import {
  bindPagination,
  closeModal,
  confirmDialog,
  escapeHtml,
  exportCsv,
  formatCurrency,
  formatDate,
  openModal,
  paginateItems,
  renderPaginationHtml,
  showToast,
  sortItems,
  statusBadge,
} from '../ui.js';

const viewState = {
  search: '',
  projectId: 'all',
  billable: 'all',
  sortKey: 'date',
  sortDir: 'desc',
  page: 1,
};

function openTimeFormModal(existing = null, onSaved) {
  const state = store.getState();
  const isEdit = Boolean(existing);
  const customerMap = Object.fromEntries(state.customers.map((c) => [c.id, c]));

  if (state.projects.length === 0) {
    showToast('Create a project before logging time.', 'error');
    return;
  }

  const today = new Date().toISOString().slice(0, 10);
  const projectOptions = state.projects
    .map((p) => {
      const cust = customerMap[p.customerId];
      return `<option value="${escapeHtml(p.id)}" ${existing?.projectId === p.id ? 'selected' : ''}>${escapeHtml(p.name)} — ${escapeHtml(cust ? cust.company : '')}</option>`;
    })
    .join('');

  openModal({
    title: isEdit ? 'Edit Time Entry' : 'Log Working Hours',
    subtitle: 'Track billable and non-billable hours per project.',
    bodyHtml: `
      <form id="time-form" class="admin-form-grid admin-form-grid--2" novalidate>
        <div class="admin-field admin-field--full">
          <label class="admin-label" for="time-project">Project &amp; Customer *</label>
          <select id="time-project" name="projectId" class="admin-select admin-select-full" required>${projectOptions}</select>
        </div>
        <div class="admin-field">
          <label class="admin-label" for="time-date">Date *</label>
          <input id="time-date" name="date" type="date" class="admin-input admin-input-full" required value="${escapeHtml(existing?.date || today)}" />
        </div>
        <div class="admin-field">
          <label class="admin-label" for="time-hours">Hours Worked *</label>
          <input id="time-hours" name="hours" type="number" min="0.25" max="24" step="0.25" class="admin-input admin-input-full" required value="${escapeHtml(existing?.hours ?? 2.0)}" />
        </div>
        <div class="admin-field admin-field--full">
          <label class="admin-label" for="time-desc">Task Description *</label>
          <textarea id="time-desc" name="description" class="admin-textarea admin-textarea-full" required placeholder="Describe the completed task...">${escapeHtml(existing?.description || '')}</textarea>
        </div>
        <div class="admin-field admin-field--full">
          <label style="display:inline-flex;align-items:center;gap:0.5rem;font-size:var(--text-sm);cursor:pointer;">
            <input type="checkbox" name="billable" ${existing ? (existing.billable ? 'checked' : '') : 'checked'} />
            <span>Billable time entry</span>
          </label>
        </div>
        <p id="time-form-error" class="admin-field-error admin-field--full" hidden></p>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn-secondary btn-sm" data-modal-cancel>Cancel</button>
      <button type="submit" form="time-form" class="btn btn-primary btn-sm">${isEdit ? 'Save Entry' : 'Add Entry'}</button>
    `,
    onMount({ bodyEl, footerEl }) {
      footerEl.querySelector('[data-modal-cancel]').addEventListener('click', closeModal);
      const form = bodyEl.querySelector('#time-form');
      const errEl = bodyEl.querySelector('#time-form-error');

      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(form);
        const payload = {
          projectId: String(fd.get('projectId') || ''),
          date: String(fd.get('date') || ''),
          hours: Number(fd.get('hours')),
          description: String(fd.get('description') || '').trim(),
          billable: form.querySelector('input[name="billable"]').checked,
        };

        if (!payload.projectId || !payload.date || !payload.description) {
          errEl.textContent = 'Project, date, and task description are required.';
          errEl.hidden = false;
          return;
        }
        if (!payload.hours || payload.hours <= 0) {
          errEl.textContent = 'Hours worked must be greater than zero.';
          errEl.hidden = false;
          return;
        }

        try {
          if (isEdit) {
            store.updateTimeEntry(existing.id, payload);
            showToast('Time entry updated.');
          } else {
            store.addTimeEntry(payload);
            showToast(`Logged ${payload.hours} hrs.`);
          }
          closeModal();
          onSaved();
        } catch (err) {
          errEl.textContent = err.message;
          errEl.hidden = false;
        }
      });
    },
  });
}

export function renderTimeView(root) {
  const state = store.getState();
  const currency = state.settings.financial.currency || 'USD';
  const projectMap = Object.fromEntries(state.projects.map((p) => [p.id, p]));
  const customerMap = Object.fromEntries(state.customers.map((c) => [c.id, c]));

  const q = viewState.search.trim().toLowerCase();
  let filtered = state.timeEntries.filter((t) => {
    const proj = projectMap[t.projectId];
    const cust = customerMap[t.customerId];
    const matchesSearch =
      !q ||
      t.description.toLowerCase().includes(q) ||
      (proj && proj.name.toLowerCase().includes(q)) ||
      (cust && cust.company.toLowerCase().includes(q));
    if (!matchesSearch) return false;
    if (viewState.projectId !== 'all' && t.projectId !== viewState.projectId) return false;
    if (viewState.billable === 'billable' && !t.billable) return false;
    if (viewState.billable === 'non-billable' && t.billable) return false;
    return true;
  });

  const totalHours = filtered.reduce((s, t) => s + Number(t.hours || 0), 0);
  const billableHours = filtered
    .filter((t) => t.billable)
    .reduce((s, t) => s + Number(t.hours || 0), 0);
  const nonBillableHours = totalHours - billableHours;
  const totalBillableAmount = filtered
    .filter((t) => t.billable)
    .reduce((s, t) => {
      const rate = projectMap[t.projectId]?.hourlyRate || 0;
      return s + Number(t.hours || 0) * rate;
    }, 0);

  filtered = sortItems(filtered, viewState.sortKey, viewState.sortDir, {
    project: (t) => projectMap[t.projectId]?.name || '',
    customer: (t) => customerMap[t.customerId]?.company || '',
    amount: (t) => (t.billable ? Number(t.hours || 0) * (projectMap[t.projectId]?.hourlyRate || 0) : 0),
  });

  const paged = paginateItems(filtered, viewState.page, 6);
  viewState.page = paged.page;

  const sortArrow = (key) =>
    viewState.sortKey === key ? (viewState.sortDir === 'asc' ? '↑' : '↓') : '';

  root.innerHTML = `
    <div class="admin-section-bar">
      <div></div>
      <div class="admin-actions-row">
        <button type="button" class="btn btn-secondary btn-sm" id="time-export-btn">Export CSV</button>
        <button type="button" class="btn btn-primary btn-sm" id="time-add-btn">+ Add Time Entry</button>
      </div>
    </div>

    <section class="admin-kpi-grid" style="grid-template-columns:repeat(auto-fit,minmax(200px,1fr));">
      <article class="admin-kpi-card">
        <span class="admin-kpi-label">Total Hours</span>
        <p class="admin-kpi-value">${totalHours.toFixed(2)} hrs</p>
        <p class="admin-kpi-note">${filtered.length} matching entries</p>
      </article>
      <article class="admin-kpi-card">
        <span class="admin-kpi-label">Billable Hours</span>
        <p class="admin-kpi-value">${billableHours.toFixed(2)} hrs</p>
        <p class="admin-kpi-note">Eligible for client invoicing</p>
      </article>
      <article class="admin-kpi-card">
        <span class="admin-kpi-label">Non-billable Hours</span>
        <p class="admin-kpi-value">${nonBillableHours.toFixed(2)} hrs</p>
        <p class="admin-kpi-note">Internal ops &amp; admin</p>
      </article>
      <article class="admin-kpi-card">
        <span class="admin-kpi-label">Total Billable Amount</span>
        <p class="admin-kpi-value">${escapeHtml(formatCurrency(totalBillableAmount, currency))}</p>
        <p class="admin-kpi-note">Calculated from project rates</p>
      </article>
    </section>

    <section class="admin-card">
      <div class="admin-toolbar">
        <div class="admin-filters">
          <input
            type="search"
            id="time-search-input"
            class="admin-input"
            style="min-width:200px;flex:1;max-width:280px;"
            placeholder="Search task, project, customer..."
            value="${escapeHtml(viewState.search)}"
            aria-label="Search time entries"
          />
          <select id="time-project-filter" class="admin-select" aria-label="Filter by project">
            <option value="all">All Projects</option>
            ${state.projects
              .map(
                (p) =>
                  `<option value="${escapeHtml(p.id)}" ${viewState.projectId === p.id ? 'selected' : ''}>${escapeHtml(p.name)}</option>`
              )
              .join('')}
          </select>
          <select id="time-billable-filter" class="admin-select" aria-label="Filter by billable status">
            <option value="all" ${viewState.billable === 'all' ? 'selected' : ''}>All Types</option>
            <option value="billable" ${viewState.billable === 'billable' ? 'selected' : ''}>Billable</option>
            <option value="non-billable" ${viewState.billable === 'non-billable' ? 'selected' : ''}>Non-billable</option>
          </select>
        </div>
      </div>

      <div class="admin-table-wrap">
        <table class="admin-table">
          <thead>
            <tr>
              <th><button type="button" class="admin-sort-btn" data-sort="date">Date ${sortArrow('date')}</button></th>
              <th><button type="button" class="admin-sort-btn" data-sort="project">Project ${sortArrow('project')}</button></th>
              <th><button type="button" class="admin-sort-btn" data-sort="customer">Customer ${sortArrow('customer')}</button></th>
              <th>Task Description</th>
              <th class="col-right"><button type="button" class="admin-sort-btn" data-sort="hours">Hours ${sortArrow('hours')}</button></th>
              <th>Type</th>
              <th class="col-right"><button type="button" class="admin-sort-btn" data-sort="amount">Billable Value ${sortArrow('amount')}</button></th>
              <th class="col-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            ${
              paged.items.length === 0
                ? `<tr><td colspan="8"><div class="admin-empty"><p class="admin-empty-title">No time entries found</p><p class="admin-empty-desc">Log your first working session or adjust filters.</p></div></td></tr>`
                : paged.items
                    .map((t) => {
                      const proj = projectMap[t.projectId];
                      const cust = customerMap[t.customerId];
                      const amount = t.billable ? Number(t.hours || 0) * (proj?.hourlyRate || 0) : 0;
                      return `
                        <tr>
                          <td class="tabular-nums">${formatDate(t.date)}</td>
                          <td><span class="admin-cell-primary">${escapeHtml(proj ? proj.name : '—')}</span></td>
                          <td>${escapeHtml(cust ? cust.company : '—')}</td>
                          <td>${escapeHtml(t.description)}</td>
                          <td class="col-right tabular-nums"><strong>${Number(t.hours).toFixed(2)}</strong></td>
                          <td>${statusBadge(t.billable ? 'Billable' : 'Non-billable')}</td>
                          <td class="col-right tabular-nums">${t.billable ? escapeHtml(formatCurrency(amount, currency)) : '—'}</td>
                          <td class="col-right">
                            <div class="admin-row-actions">
                              <button type="button" class="btn btn-secondary admin-btn-xs" data-time-edit="${escapeHtml(t.id)}">Edit</button>
                              <button type="button" class="btn admin-btn-danger admin-btn-xs" data-time-delete="${escapeHtml(t.id)}">Delete</button>
                            </div>
                          </td>
                        </tr>
                      `;
                    })
                    .join('')
            }
          </tbody>
        </table>
      </div>

      ${renderPaginationHtml(paged)}
    </section>
  `;

  root.querySelector('#time-add-btn').addEventListener('click', () => {
    openTimeFormModal(null, () => renderTimeView(root));
  });

  root.querySelector('#time-export-btn').addEventListener('click', () => {
    exportCsv(
      'fsp-time-entries.csv',
      ['Date', 'Project', 'Customer', 'Description', 'Hours', 'Type', 'Billable Amount'],
      filtered.map((t) => {
        const proj = projectMap[t.projectId];
        const amount = t.billable ? Number(t.hours || 0) * (proj?.hourlyRate || 0) : 0;
        return [
          t.date,
          proj?.name || '',
          customerMap[t.customerId]?.company || '',
          t.description,
          t.hours,
          t.billable ? 'Billable' : 'Non-billable',
          amount.toFixed(2),
        ];
      })
    );
    showToast('Exported time entries CSV.');
  });

  const searchInput = root.querySelector('#time-search-input');
  searchInput.addEventListener('input', (e) => {
    viewState.search = e.target.value;
    viewState.page = 1;
    renderTimeView(root);
    const nextInput = root.querySelector('#time-search-input');
    if (nextInput) {
      nextInput.focus();
      nextInput.setSelectionRange(nextInput.value.length, nextInput.value.length);
    }
  });

  root.querySelector('#time-project-filter').addEventListener('change', (e) => {
    viewState.projectId = e.target.value;
    viewState.page = 1;
    renderTimeView(root);
  });

  root.querySelector('#time-billable-filter').addEventListener('change', (e) => {
    viewState.billable = e.target.value;
    viewState.page = 1;
    renderTimeView(root);
  });

  root.querySelectorAll('[data-sort]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.getAttribute('data-sort');
      if (viewState.sortKey === key) {
        viewState.sortDir = viewState.sortDir === 'asc' ? 'desc' : 'asc';
      } else {
        viewState.sortKey = key;
        viewState.sortDir = 'asc';
      }
      renderTimeView(root);
    });
  });

  root.querySelectorAll('[data-time-edit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = state.timeEntries.find((t) => t.id === btn.getAttribute('data-time-edit'));
      if (target) openTimeFormModal(target, () => renderTimeView(root));
    });
  });

  root.querySelectorAll('[data-time-delete]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-time-delete');
      const ok = await confirmDialog({
        title: 'Delete Time Entry',
        message: 'Remove this logged time entry permanently?',
        confirmText: 'Delete Entry',
        danger: true,
      });
      if (!ok) return;
      store.deleteTimeEntry(id);
      showToast('Time entry deleted.');
      renderTimeView(root);
    });
  });

  bindPagination(root, paged.page, (nextPage) => {
    viewState.page = nextPage;
    renderTimeView(root);
  });
}
