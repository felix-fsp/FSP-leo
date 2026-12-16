/**
 * PAGE 3 – Project Management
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
  customerId: 'all',
  status: 'all',
  sortKey: 'deadline',
  sortDir: 'asc',
  page: 1,
};

function openProjectFormModal(existing = null, onSaved) {
  const state = store.getState();
  const isEdit = Boolean(existing);

  if (state.customers.length === 0) {
    showToast('Please add at least one customer before creating a project.', 'error');
    return;
  }

  const today = new Date().toISOString().slice(0, 10);
  const customerOptions = state.customers
    .map(
      (c) =>
        `<option value="${escapeHtml(c.id)}" ${existing?.customerId === c.id ? 'selected' : ''}>${escapeHtml(c.company)} (${escapeHtml(c.name)})</option>`
    )
    .join('');

  openModal({
    title: isEdit ? 'Edit Project' : 'Add Project',
    subtitle: isEdit ? `Editing ${existing.name}` : 'Assign a new project to a customer.',
    bodyHtml: `
      <form id="project-form" class="admin-form-grid admin-form-grid--2" novalidate>
        <div class="admin-field">
          <label class="admin-label" for="proj-name">Project Name *</label>
          <input id="proj-name" name="name" type="text" class="admin-input admin-input-full" required value="${escapeHtml(existing?.name || '')}" placeholder="e.g. Brand System Refresh" />
        </div>
        <div class="admin-field">
          <label class="admin-label" for="proj-customer">Customer *</label>
          <select id="proj-customer" name="customerId" class="admin-select admin-select-full" required>${customerOptions}</select>
        </div>
        <div class="admin-field">
          <label class="admin-label" for="proj-start">Start Date *</label>
          <input id="proj-start" name="startDate" type="date" class="admin-input admin-input-full" required value="${escapeHtml(existing?.startDate || today)}" />
        </div>
        <div class="admin-field">
          <label class="admin-label" for="proj-deadline">Deadline *</label>
          <input id="proj-deadline" name="deadline" type="date" class="admin-input admin-input-full" required value="${escapeHtml(existing?.deadline || today)}" />
        </div>
        <div class="admin-field">
          <label class="admin-label" for="proj-rate">Hourly Rate *</label>
          <input id="proj-rate" name="hourlyRate" type="number" min="0" step="0.01" class="admin-input admin-input-full" required value="${escapeHtml(existing?.hourlyRate ?? 100)}" />
        </div>
        <div class="admin-field">
          <label class="admin-label" for="proj-budget">Budget *</label>
          <input id="proj-budget" name="budget" type="number" min="0" step="0.01" class="admin-input admin-input-full" required value="${escapeHtml(existing?.budget ?? 2500)}" />
        </div>
        <div class="admin-field admin-field--full">
          <label class="admin-label" for="proj-status">Project Status *</label>
          <select id="proj-status" name="status" class="admin-select admin-select-full">
            ${['Active', 'Paused', 'Completed']
              .map((st) => `<option value="${st}" ${existing?.status === st ? 'selected' : ''}>${st}</option>`)
              .join('')}
          </select>
        </div>
        <div class="admin-field admin-field--full">
          <label class="admin-label" for="proj-desc">Project Description</label>
          <textarea id="proj-desc" name="description" class="admin-textarea admin-textarea-full" placeholder="Scope, deliverables, and key milestones...">${escapeHtml(existing?.description || '')}</textarea>
        </div>
        <p id="project-form-error" class="admin-field-error admin-field--full" hidden></p>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn-secondary btn-sm" data-modal-cancel>Cancel</button>
      <button type="submit" form="project-form" class="btn btn-primary btn-sm">${isEdit ? 'Save Project' : 'Create Project'}</button>
    `,
    onMount({ bodyEl, footerEl }) {
      footerEl.querySelector('[data-modal-cancel]').addEventListener('click', closeModal);
      const form = bodyEl.querySelector('#project-form');
      const errEl = bodyEl.querySelector('#project-form-error');

      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(form);
        const payload = {
          name: String(fd.get('name') || '').trim(),
          customerId: String(fd.get('customerId') || ''),
          startDate: String(fd.get('startDate') || ''),
          deadline: String(fd.get('deadline') || ''),
          hourlyRate: Number(fd.get('hourlyRate')),
          budget: Number(fd.get('budget')),
          status: String(fd.get('status') || 'Active'),
          description: String(fd.get('description') || '').trim(),
        };

        if (!payload.name || !payload.customerId || !payload.startDate || !payload.deadline) {
          errEl.textContent = 'Please complete all required project fields.';
          errEl.hidden = false;
          return;
        }
        if (payload.hourlyRate < 0 || payload.budget < 0) {
          errEl.textContent = 'Hourly rate and budget cannot be negative.';
          errEl.hidden = false;
          return;
        }

        try {
          if (isEdit) {
            store.updateProject(existing.id, payload);
            showToast(`Updated project "${payload.name}".`);
          } else {
            store.addProject(payload);
            showToast(`Created project "${payload.name}".`);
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

function openProjectDetailModal(project) {
  const state = store.getState();
  const currency = state.settings.financial.currency || 'USD';
  const cust = state.customers.find((c) => c.id === project.customerId);
  const logs = state.timeEntries.filter((t) => t.projectId === project.id);
  const totalHrs = logs.reduce((s, l) => s + Number(l.hours || 0), 0);

  openModal({
    title: project.name,
    subtitle: cust ? `${cust.company} · ${cust.name}` : 'Project Details',
    bodyHtml: `
      <div class="admin-detail-grid">
        <div><p class="admin-detail-label">Status</p><div style="margin-top:4px;">${statusBadge(project.status)}</div></div>
        <div><p class="admin-detail-label">Customer</p><p class="admin-detail-val">${escapeHtml(cust ? cust.company : '—')}</p></div>
        <div><p class="admin-detail-label">Start Date</p><p class="admin-detail-val">${formatDate(project.startDate)}</p></div>
        <div><p class="admin-detail-label">Deadline</p><p class="admin-detail-val">${formatDate(project.deadline)}</p></div>
        <div><p class="admin-detail-label">Hourly Rate</p><p class="admin-detail-val tabular-nums">${escapeHtml(formatCurrency(project.hourlyRate, currency))}/hr</p></div>
        <div><p class="admin-detail-label">Budget</p><p class="admin-detail-val tabular-nums">${escapeHtml(formatCurrency(project.budget, currency))}</p></div>
        <div><p class="admin-detail-label">Hours Logged</p><p class="admin-detail-val tabular-nums">${totalHrs.toFixed(1)} hrs (${logs.length} entries)</p></div>
        <div class="admin-field--full"><p class="admin-detail-label">Description</p><p class="admin-detail-val">${escapeHtml(project.description || '—')}</p></div>
      </div>
    `,
    footerHtml: `<button type="button" class="btn btn-primary btn-sm" data-detail-close>Close</button>`,
    onMount({ footerEl }) {
      footerEl.querySelector('[data-detail-close]').addEventListener('click', closeModal);
    },
  });
}

export function renderProjectsView(root) {
  const state = store.getState();
  const currency = state.settings.financial.currency || 'USD';
  const customerMap = Object.fromEntries(state.customers.map((c) => [c.id, c]));

  const q = viewState.search.trim().toLowerCase();
  let filtered = state.projects.filter((p) => {
    const cust = customerMap[p.customerId];
    const custLabel = cust ? `${cust.company} ${cust.name}`.toLowerCase() : '';
    const matchesSearch =
      !q ||
      p.name.toLowerCase().includes(q) ||
      p.description.toLowerCase().includes(q) ||
      custLabel.includes(q);
    if (!matchesSearch) return false;
    if (viewState.customerId !== 'all' && p.customerId !== viewState.customerId) return false;
    if (viewState.status !== 'all' && p.status !== viewState.status) return false;
    return true;
  });

  filtered = sortItems(filtered, viewState.sortKey, viewState.sortDir, {
    customer: (p) => customerMap[p.customerId]?.company || '',
  });

  const paged = paginateItems(filtered, viewState.page, 6);
  viewState.page = paged.page;

  const sortArrow = (key) =>
    viewState.sortKey === key ? (viewState.sortDir === 'asc' ? '↑' : '↓') : '';

  root.innerHTML = `
    <div class="admin-section-bar">
      <div class="admin-actions-row">
        <span class="admin-badge admin-badge--success tabular-nums">${state.projects.filter((p) => p.status === 'Active').length} Active</span>
        <span class="admin-badge admin-badge--warning tabular-nums">${state.projects.filter((p) => p.status === 'Paused').length} Paused</span>
        <span class="admin-badge admin-badge--accent tabular-nums">${state.projects.filter((p) => p.status === 'Completed').length} Completed</span>
      </div>
      <div class="admin-actions-row">
        <button type="button" class="btn btn-secondary btn-sm" id="proj-export-btn">Export CSV</button>
        <button type="button" class="btn btn-primary btn-sm" id="proj-add-btn">+ Add Project</button>
      </div>
    </div>

    <section class="admin-card">
      <div class="admin-toolbar">
        <div class="admin-filters">
          <input
            type="search"
            id="proj-search-input"
            class="admin-input"
            style="min-width:200px;flex:1;max-width:280px;"
            placeholder="Search project or customer..."
            value="${escapeHtml(viewState.search)}"
            aria-label="Search projects"
          />
          <select id="proj-customer-filter" class="admin-select" aria-label="Filter by customer">
            <option value="all">All Customers</option>
            ${state.customers
              .map(
                (c) =>
                  `<option value="${escapeHtml(c.id)}" ${viewState.customerId === c.id ? 'selected' : ''}>${escapeHtml(c.company)}</option>`
              )
              .join('')}
          </select>
          <select id="proj-status-filter" class="admin-select" aria-label="Filter by status">
            <option value="all" ${viewState.status === 'all' ? 'selected' : ''}>All Statuses</option>
            <option value="Active" ${viewState.status === 'Active' ? 'selected' : ''}>Active</option>
            <option value="Paused" ${viewState.status === 'Paused' ? 'selected' : ''}>Paused</option>
            <option value="Completed" ${viewState.status === 'Completed' ? 'selected' : ''}>Completed</option>
          </select>
        </div>
      </div>

      <div class="admin-table-wrap">
        <table class="admin-table">
          <thead>
            <tr>
              <th><button type="button" class="admin-sort-btn" data-sort="name">Project ${sortArrow('name')}</button></th>
              <th><button type="button" class="admin-sort-btn" data-sort="customer">Customer ${sortArrow('customer')}</button></th>
              <th><button type="button" class="admin-sort-btn" data-sort="deadline">Timeline ${sortArrow('deadline')}</button></th>
              <th class="col-right"><button type="button" class="admin-sort-btn" data-sort="hourlyRate">Rate ${sortArrow('hourlyRate')}</button></th>
              <th class="col-right"><button type="button" class="admin-sort-btn" data-sort="budget">Budget ${sortArrow('budget')}</button></th>
              <th><button type="button" class="admin-sort-btn" data-sort="status">Status ${sortArrow('status')}</button></th>
              <th class="col-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            ${
              paged.items.length === 0
                ? `<tr><td colspan="7"><div class="admin-empty"><p class="admin-empty-title">No matching projects</p><p class="admin-empty-desc">Adjust your filters or create a new project.</p></div></td></tr>`
                : paged.items
                    .map((p) => {
                      const cust = customerMap[p.customerId];
                      return `
                        <tr>
                          <td>
                            <span class="admin-cell-primary">${escapeHtml(p.name)}</span>
                            <span class="admin-cell-sub">${escapeHtml(p.description.slice(0, 58))}${p.description.length > 58 ? '…' : ''}</span>
                          </td>
                          <td>${escapeHtml(cust ? cust.company : '—')}</td>
                          <td class="tabular-nums">
                            <span>${formatDate(p.startDate)}</span>
                            <span class="admin-cell-sub">Due ${formatDate(p.deadline)}</span>
                          </td>
                          <td class="col-right tabular-nums">${escapeHtml(formatCurrency(p.hourlyRate, currency))}/hr</td>
                          <td class="col-right tabular-nums"><strong>${escapeHtml(formatCurrency(p.budget, currency))}</strong></td>
                          <td>${statusBadge(p.status)}</td>
                          <td class="col-right">
                            <div class="admin-row-actions">
                              <button type="button" class="btn btn-secondary admin-btn-xs" data-proj-view="${escapeHtml(p.id)}">View</button>
                              <button type="button" class="btn btn-secondary admin-btn-xs" data-proj-edit="${escapeHtml(p.id)}">Edit</button>
                              <button type="button" class="btn admin-btn-danger admin-btn-xs" data-proj-delete="${escapeHtml(p.id)}">Delete</button>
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

  root.querySelector('#proj-add-btn').addEventListener('click', () => {
    openProjectFormModal(null, () => renderProjectsView(root));
  });

  root.querySelector('#proj-export-btn').addEventListener('click', () => {
    exportCsv(
      'fsp-projects.csv',
      ['Project Name', 'Customer', 'Start Date', 'Deadline', 'Hourly Rate', 'Budget', 'Status'],
      filtered.map((p) => [
        p.name,
        customerMap[p.customerId]?.company || '',
        p.startDate,
        p.deadline,
        p.hourlyRate,
        p.budget,
        p.status,
      ])
    );
    showToast('Exported projects CSV.');
  });

  const searchInput = root.querySelector('#proj-search-input');
  searchInput.addEventListener('input', (e) => {
    viewState.search = e.target.value;
    viewState.page = 1;
    renderProjectsView(root);
    const nextInput = root.querySelector('#proj-search-input');
    if (nextInput) {
      nextInput.focus();
      nextInput.setSelectionRange(nextInput.value.length, nextInput.value.length);
    }
  });

  root.querySelector('#proj-customer-filter').addEventListener('change', (e) => {
    viewState.customerId = e.target.value;
    viewState.page = 1;
    renderProjectsView(root);
  });

  root.querySelector('#proj-status-filter').addEventListener('change', (e) => {
    viewState.status = e.target.value;
    viewState.page = 1;
    renderProjectsView(root);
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
      renderProjectsView(root);
    });
  });

  root.querySelectorAll('[data-proj-view]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = state.projects.find((p) => p.id === btn.getAttribute('data-proj-view'));
      if (target) openProjectDetailModal(target);
    });
  });

  root.querySelectorAll('[data-proj-edit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = state.projects.find((p) => p.id === btn.getAttribute('data-proj-edit'));
      if (target) openProjectFormModal(target, () => renderProjectsView(root));
    });
  });

  root.querySelectorAll('[data-proj-delete]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const target = state.projects.find((p) => p.id === btn.getAttribute('data-proj-delete'));
      if (!target) return;
      const ok = await confirmDialog({
        title: 'Delete Project',
        message: `Delete project "${target.name}" and its unbilled time logs?`,
        confirmText: 'Delete Project',
        danger: true,
      });
      if (!ok) return;
      try {
        store.deleteProject(target.id);
        showToast(`Deleted project "${target.name}".`);
        renderProjectsView(root);
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });

  bindPagination(root, paged.page, (nextPage) => {
    viewState.page = nextPage;
    renderProjectsView(root);
  });
}
