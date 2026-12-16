/**
 * PAGE 2 – Customer Management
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
} from '../ui.js';

const viewState = {
  search: '',
  filter: 'all',
  sortKey: 'createdAt',
  sortDir: 'desc',
  page: 1,
};

function openCustomerFormModal(existing = null, onSaved) {
  const isEdit = Boolean(existing);
  openModal({
    title: isEdit ? 'Edit Customer' : 'Add Customer',
    subtitle: isEdit ? `Updating ${existing.name}` : 'Create a new client profile in FSP.',
    bodyHtml: `
      <form id="customer-form" class="admin-form-grid admin-form-grid--2" novalidate>
        <div class="admin-field">
          <label class="admin-label" for="cust-name">Customer Name *</label>
          <input id="cust-name" name="name" type="text" class="admin-input admin-input-full" required value="${escapeHtml(existing?.name || '')}" placeholder="e.g. Elena Vance" />
        </div>
        <div class="admin-field">
          <label class="admin-label" for="cust-company">Company Name *</label>
          <input id="cust-company" name="company" type="text" class="admin-input admin-input-full" required value="${escapeHtml(existing?.company || '')}" placeholder="e.g. Northwind Studio" />
        </div>
        <div class="admin-field">
          <label class="admin-label" for="cust-email">Email Address *</label>
          <input id="cust-email" name="email" type="email" class="admin-input admin-input-full" required value="${escapeHtml(existing?.email || '')}" placeholder="name@company.com" />
        </div>
        <div class="admin-field">
          <label class="admin-label" for="cust-phone">Phone Number *</label>
          <input id="cust-phone" name="phone" type="tel" class="admin-input admin-input-full" required value="${escapeHtml(existing?.phone || '')}" placeholder="+1 (555) 234-8910" />
        </div>
        <div class="admin-field admin-field--full">
          <label class="admin-label" for="cust-address">Address</label>
          <textarea id="cust-address" name="address" class="admin-textarea admin-textarea-full" placeholder="Street, City, State / Country">${escapeHtml(existing?.address || '')}</textarea>
        </div>
        <p id="customer-form-error" class="admin-field-error admin-field--full" hidden></p>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn-secondary btn-sm" data-modal-cancel>Cancel</button>
      <button type="submit" form="customer-form" class="btn btn-primary btn-sm">${isEdit ? 'Save Changes' : 'Create Customer'}</button>
    `,
    onMount({ bodyEl, footerEl }) {
      footerEl.querySelector('[data-modal-cancel]').addEventListener('click', closeModal);
      const form = bodyEl.querySelector('#customer-form');
      const errEl = bodyEl.querySelector('#customer-form-error');

      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(form);
        const payload = {
          name: String(fd.get('name') || '').trim(),
          company: String(fd.get('company') || '').trim(),
          email: String(fd.get('email') || '').trim(),
          phone: String(fd.get('phone') || '').trim(),
          address: String(fd.get('address') || '').trim(),
        };

        if (!payload.name || !payload.company || !payload.email || !payload.phone) {
          errEl.textContent = 'Customer name, company, email, and phone are required.';
          errEl.hidden = false;
          return;
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.email)) {
          errEl.textContent = 'Please enter a valid email address.';
          errEl.hidden = false;
          return;
        }

        try {
          if (isEdit) {
            store.updateCustomer(existing.id, payload);
            showToast(`Updated ${payload.name}.`);
          } else {
            store.addCustomer(payload);
            showToast(`Added ${payload.name} (${payload.company}).`);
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

function openCustomerDetailModal(customer) {
  const state = store.getState();
  const currency = state.settings.financial.currency || 'USD';
  const projects = state.projects.filter((p) => p.customerId === customer.id);
  const invoices = state.invoices.filter((i) => i.customerId === customer.id);

  openModal({
    title: customer.company,
    subtitle: `Primary Contact: ${customer.name}`,
    size: 'lg',
    bodyHtml: `
      <div class="admin-detail-grid">
        <div><p class="admin-detail-label">Customer Name</p><p class="admin-detail-val">${escapeHtml(customer.name)}</p></div>
        <div><p class="admin-detail-label">Email Address</p><p class="admin-detail-val">${escapeHtml(customer.email)}</p></div>
        <div><p class="admin-detail-label">Phone Number</p><p class="admin-detail-val">${escapeHtml(customer.phone)}</p></div>
        <div><p class="admin-detail-label">Registration Date</p><p class="admin-detail-val">${formatDate(customer.createdAt)}</p></div>
        <div class="admin-field--full"><p class="admin-detail-label">Address</p><p class="admin-detail-val">${escapeHtml(customer.address || '—')}</p></div>
        <div><p class="admin-detail-label">Total Projects</p><p class="admin-detail-val tabular-nums">${customer.totalProjects}</p></div>
        <div><p class="admin-detail-label">Total Revenue</p><p class="admin-detail-val tabular-nums">${escapeHtml(formatCurrency(customer.totalRevenue, currency))}</p></div>
      </div>

      <div style="margin-top:1.5rem;">
        <h3 class="admin-card-title" style="margin-bottom:0.5rem;">Linked Projects (${projects.length})</h3>
        ${
          projects.length === 0
            ? `<p class="admin-card-subtitle">No projects linked to this customer.</p>`
            : `<ul style="display:flex;flex-direction:column;gap:0.5rem;">${projects
                .map(
                  (p) => `
                  <li style="display:flex;justify-content:space-between;padding:0.5rem 0.75rem;border:1px solid var(--color-border);border-radius:var(--radius-md);font-size:var(--text-sm);">
                    <span>${escapeHtml(p.name)}</span>
                    <span style="color:var(--color-text-muted);">${escapeHtml(p.status)} · ${escapeHtml(formatCurrency(p.budget, currency))}</span>
                  </li>
                `
                )
                .join('')}</ul>`
        }
      </div>

      <div style="margin-top:1.25rem;">
        <h3 class="admin-card-title" style="margin-bottom:0.5rem;">Invoices (${invoices.length})</h3>
        ${
          invoices.length === 0
            ? `<p class="admin-card-subtitle">No invoices generated yet.</p>`
            : `<ul style="display:flex;flex-direction:column;gap:0.5rem;">${invoices
                .map(
                  (i) => `
                  <li style="display:flex;justify-content:space-between;padding:0.5rem 0.75rem;border:1px solid var(--color-border);border-radius:var(--radius-md);font-size:var(--text-sm);">
                    <span class="tabular-nums">${escapeHtml(i.number)} (${escapeHtml(i.status)})</span>
                    <span class="tabular-nums">${escapeHtml(formatCurrency(i.totalAmount, currency))}</span>
                  </li>
                `
                )
                .join('')}</ul>`
        }
      </div>
    `,
    footerHtml: `<button type="button" class="btn btn-primary btn-sm" data-detail-close>Close</button>`,
    onMount({ footerEl }) {
      footerEl.querySelector('[data-detail-close]').addEventListener('click', closeModal);
    },
  });
}

export function renderCustomersView(root) {
  const state = store.getState();
  const currency = state.settings.financial.currency || 'USD';
  const allCustomers = store.getCustomersEnriched();

  const q = viewState.search.trim().toLowerCase();
  let filtered = allCustomers.filter((c) => {
    const matchesSearch =
      !q ||
      c.name.toLowerCase().includes(q) ||
      c.email.toLowerCase().includes(q) ||
      c.company.toLowerCase().includes(q) ||
      c.phone.toLowerCase().includes(q);
    if (!matchesSearch) return false;
    if (viewState.filter === 'with-projects') return c.totalProjects > 0;
    if (viewState.filter === 'no-projects') return c.totalProjects === 0;
    if (viewState.filter === 'revenue') return c.totalRevenue > 0;
    return true;
  });

  filtered = sortItems(filtered, viewState.sortKey, viewState.sortDir);
  const paged = paginateItems(filtered, viewState.page, 6);
  viewState.page = paged.page;

  const sortArrow = (key) =>
    viewState.sortKey === key ? (viewState.sortDir === 'asc' ? '↑' : '↓') : '';

  root.innerHTML = `
    <div class="admin-section-bar">
      <div class="admin-actions-row">
        <span class="admin-badge admin-badge--accent tabular-nums">${allCustomers.length} Total Customers</span>
      </div>
      <div class="admin-actions-row">
        <button type="button" class="btn btn-secondary btn-sm" id="cust-export-btn">Export CSV</button>
        <button type="button" class="btn btn-primary btn-sm" id="cust-add-btn">+ Add Customer</button>
      </div>
    </div>

    <section class="admin-card">
      <div class="admin-toolbar">
        <div class="admin-filters">
          <input
            type="search"
            id="cust-search-input"
            class="admin-input"
            style="min-width:220px;flex:1;max-width:320px;"
            placeholder="Search name, company, email, phone..."
            value="${escapeHtml(viewState.search)}"
            aria-label="Search customers"
          />
          <select id="cust-filter-select" class="admin-select" aria-label="Filter customers">
            <option value="all" ${viewState.filter === 'all' ? 'selected' : ''}>All Customers</option>
            <option value="with-projects" ${viewState.filter === 'with-projects' ? 'selected' : ''}>With Projects</option>
            <option value="no-projects" ${viewState.filter === 'no-projects' ? 'selected' : ''}>No Linked Projects</option>
            <option value="revenue" ${viewState.filter === 'revenue' ? 'selected' : ''}>With Revenue</option>
          </select>
        </div>
      </div>

      <div class="admin-table-wrap">
        <table class="admin-table">
          <thead>
            <tr>
              <th><button type="button" class="admin-sort-btn" data-sort="name">Customer ${sortArrow('name')}</button></th>
              <th><button type="button" class="admin-sort-btn" data-sort="company">Company ${sortArrow('company')}</button></th>
              <th>Phone</th>
              <th><button type="button" class="admin-sort-btn" data-sort="createdAt">Registered ${sortArrow('createdAt')}</button></th>
              <th><button type="button" class="admin-sort-btn" data-sort="totalProjects">Projects ${sortArrow('totalProjects')}</button></th>
              <th class="col-right"><button type="button" class="admin-sort-btn" data-sort="totalRevenue">Revenue ${sortArrow('totalRevenue')}</button></th>
              <th class="col-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            ${
              paged.items.length === 0
                ? `<tr><td colspan="7"><div class="admin-empty"><p class="admin-empty-title">No matching customers</p><p class="admin-empty-desc">Try clearing your search or adding a new customer.</p></div></td></tr>`
                : paged.items
                    .map(
                      (c) => `
                  <tr>
                    <td>
                      <span class="admin-cell-primary">${escapeHtml(c.name)}</span>
                      <span class="admin-cell-sub">${escapeHtml(c.email)}</span>
                    </td>
                    <td>
                      <span class="admin-cell-primary">${escapeHtml(c.company)}</span>
                      <span class="admin-cell-sub">${escapeHtml(c.address || 'No address')}</span>
                    </td>
                    <td class="tabular-nums">${escapeHtml(c.phone)}</td>
                    <td class="tabular-nums">${formatDate(c.createdAt)}</td>
                    <td class="tabular-nums">${c.totalProjects}</td>
                    <td class="col-right tabular-nums"><strong>${escapeHtml(formatCurrency(c.totalRevenue, currency))}</strong></td>
                    <td class="col-right">
                      <div class="admin-row-actions">
                        <button type="button" class="btn btn-secondary admin-btn-xs" data-cust-view="${escapeHtml(c.id)}">View</button>
                        <button type="button" class="btn btn-secondary admin-btn-xs" data-cust-edit="${escapeHtml(c.id)}">Edit</button>
                        <button type="button" class="btn admin-btn-danger admin-btn-xs" data-cust-delete="${escapeHtml(c.id)}">Delete</button>
                      </div>
                    </td>
                  </tr>
                `
                    )
                    .join('')
            }
          </tbody>
        </table>
      </div>

      ${renderPaginationHtml(paged)}
    </section>
  `;

  root.querySelector('#cust-add-btn').addEventListener('click', () => {
    openCustomerFormModal(null, () => renderCustomersView(root));
  });

  root.querySelector('#cust-export-btn').addEventListener('click', () => {
    exportCsv(
      'fsp-customers.csv',
      ['Name', 'Email', 'Company', 'Phone', 'Address', 'Registered', 'Projects', 'Total Revenue'],
      filtered.map((c) => [
        c.name,
        c.email,
        c.company,
        c.phone,
        c.address,
        c.createdAt,
        c.totalProjects,
        c.totalRevenue.toFixed(2),
      ])
    );
    showToast('Exported customers CSV.');
  });

  const searchInput = root.querySelector('#cust-search-input');
  searchInput.addEventListener('input', (e) => {
    viewState.search = e.target.value;
    viewState.page = 1;
    renderCustomersView(root);
    const nextInput = root.querySelector('#cust-search-input');
    if (nextInput) {
      nextInput.focus();
      nextInput.setSelectionRange(nextInput.value.length, nextInput.value.length);
    }
  });

  root.querySelector('#cust-filter-select').addEventListener('change', (e) => {
    viewState.filter = e.target.value;
    viewState.page = 1;
    renderCustomersView(root);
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
      renderCustomersView(root);
    });
  });

  root.querySelectorAll('[data-cust-view]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = allCustomers.find((c) => c.id === btn.getAttribute('data-cust-view'));
      if (target) openCustomerDetailModal(target);
    });
  });

  root.querySelectorAll('[data-cust-edit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = allCustomers.find((c) => c.id === btn.getAttribute('data-cust-edit'));
      if (target) openCustomerFormModal(target, () => renderCustomersView(root));
    });
  });

  root.querySelectorAll('[data-cust-delete]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const target = allCustomers.find((c) => c.id === btn.getAttribute('data-cust-delete'));
      if (!target) return;
      if (target.totalProjects > 0) {
        showToast(
          `Cannot delete ${target.company}: ${target.totalProjects} linked project(s) must be removed first.`,
          'error'
        );
        return;
      }
      const ok = await confirmDialog({
        title: 'Delete Customer',
        message: `Are you sure you want to delete ${target.name} (${target.company})? This action cannot be undone.`,
        confirmText: 'Delete Customer',
        danger: true,
      });
      if (!ok) return;
      try {
        store.deleteCustomer(target.id);
        showToast(`Deleted ${target.name}.`);
        renderCustomersView(root);
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });

  bindPagination(root, paged.page, (nextPage) => {
    viewState.page = nextPage;
    renderCustomersView(root);
  });
}
