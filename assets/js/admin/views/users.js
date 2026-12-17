/**
 * PAGE 8 – Freelancer Users Management
 */

import { store } from '../store.js';
import {
  bindPagination,
  closeModal,
  confirmDialog,
  escapeHtml,
  exportCsv,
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
  status: 'all',
  plan: 'all',
  sortKey: 'joinedDate',
  sortDir: 'desc',
  page: 1,
};

function openUserDetailModal(user) {
  openModal({
    title: user.name,
    subtitle: user.email,
    bodyHtml: `
      <div class="admin-detail-grid">
        <div><p class="admin-detail-label">Account Status</p><div style="margin-top:4px;">${statusBadge(user.status)}</div></div>
        <div><p class="admin-detail-label">Subscription Plan</p><p class="admin-detail-val">${escapeHtml(user.plan)}</p></div>
        <div><p class="admin-detail-label">Role / Specialty</p><p class="admin-detail-val">${escapeHtml(user.role || 'Freelancer')}</p></div>
        <div><p class="admin-detail-label">Joined Date</p><p class="admin-detail-val">${formatDate(user.joinedDate)}</p></div>
      </div>
    `,
    footerHtml: `<button type="button" class="btn btn-primary btn-sm" data-detail-close>Close</button>`,
    onMount({ footerEl }) {
      footerEl.querySelector('[data-detail-close]').addEventListener('click', closeModal);
    },
  });
}

export function renderUsersView(root) {
  const state = store.getState();

  const q = viewState.search.trim().toLowerCase();
  let filtered = state.users.filter((u) => {
    const matchesSearch =
      !q ||
      u.name.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      (u.role && u.role.toLowerCase().includes(q));
    if (!matchesSearch) return false;
    if (viewState.status !== 'all' && u.status !== viewState.status) return false;
    if (viewState.plan !== 'all' && u.plan !== viewState.plan) return false;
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
        <span class="admin-badge admin-badge--success tabular-nums">${state.users.filter((u) => u.status === 'Active').length} Active</span>
        <span class="admin-badge admin-badge--danger tabular-nums">${state.users.filter((u) => u.status === 'Suspended').length} Suspended</span>
      </div>
      <div class="admin-actions-row">
        <button type="button" class="btn btn-secondary btn-sm" id="usr-export-btn">Export CSV</button>
      </div>
    </div>

    <section class="admin-card">
      <div class="admin-toolbar">
        <div class="admin-filters">
          <input
            type="search"
            id="usr-search-input"
            class="admin-input"
            style="min-width:200px;flex:1;max-width:300px;"
            placeholder="Search user name or email..."
            value="${escapeHtml(viewState.search)}"
            aria-label="Search users"
          />
          <select id="usr-plan-filter" class="admin-select" aria-label="Filter by plan">
            <option value="all" ${viewState.plan === 'all' ? 'selected' : ''}>All Plans</option>
            <option value="Starter" ${viewState.plan === 'Starter' ? 'selected' : ''}>Starter</option>
            <option value="Pro" ${viewState.plan === 'Pro' ? 'selected' : ''}>Pro</option>
            <option value="Studio" ${viewState.plan === 'Studio' ? 'selected' : ''}>Studio</option>
          </select>
          <select id="usr-status-filter" class="admin-select" aria-label="Filter by account status">
            <option value="all" ${viewState.status === 'all' ? 'selected' : ''}>All Statuses</option>
            <option value="Active" ${viewState.status === 'Active' ? 'selected' : ''}>Active</option>
            <option value="Suspended" ${viewState.status === 'Suspended' ? 'selected' : ''}>Suspended</option>
          </select>
        </div>
      </div>

      <div class="admin-table-wrap">
        <table class="admin-table">
          <thead>
            <tr>
              <th><button type="button" class="admin-sort-btn" data-sort="name">User ${sortArrow('name')}</button></th>
              <th>Email</th>
              <th><button type="button" class="admin-sort-btn" data-sort="plan">Subscription Plan ${sortArrow('plan')}</button></th>
              <th><button type="button" class="admin-sort-btn" data-sort="joinedDate">Joined Date ${sortArrow('joinedDate')}</button></th>
              <th><button type="button" class="admin-sort-btn" data-sort="status">Account Status ${sortArrow('status')}</button></th>
              <th class="col-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            ${
              paged.items.length === 0
                ? `<tr><td colspan="6"><div class="admin-empty"><p class="admin-empty-title">No matching users</p><p class="admin-empty-desc">Try adjusting your search or filter criteria.</p></div></td></tr>`
                : paged.items
                    .map(
                      (u) => `
                  <tr>
                    <td>
                      <span class="admin-cell-primary">${escapeHtml(u.name)}</span>
                      <span class="admin-cell-sub">${escapeHtml(u.role || 'Freelancer')}</span>
                    </td>
                    <td>${escapeHtml(u.email)}</td>
                    <td><span class="admin-badge admin-badge--accent">${escapeHtml(u.plan)}</span></td>
                    <td class="tabular-nums">${formatDate(u.joinedDate)}</td>
                    <td>${statusBadge(u.status)}</td>
                    <td class="col-right">
                      <div class="admin-row-actions">
                        <button type="button" class="btn btn-secondary admin-btn-xs" data-usr-view="${escapeHtml(u.id)}">View</button>
                        ${
                          u.status === 'Active'
                            ? `<button type="button" class="btn admin-btn-danger admin-btn-xs" data-usr-toggle="${escapeHtml(u.id)}">Suspend</button>`
                            : `<button type="button" class="btn btn-primary admin-btn-xs" data-usr-toggle="${escapeHtml(u.id)}">Activate</button>`
                        }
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

  root.querySelector('#usr-export-btn').addEventListener('click', () => {
    exportCsv(
      'fsp-users.csv',
      ['Name', 'Email', 'Role', 'Plan', 'Joined Date', 'Status'],
      filtered.map((u) => [u.name, u.email, u.role || '', u.plan, u.joinedDate, u.status])
    );
    showToast('Exported users CSV.');
  });

  const searchInput = root.querySelector('#usr-search-input');
  searchInput.addEventListener('input', (e) => {
    viewState.search = e.target.value;
    viewState.page = 1;
    renderUsersView(root);
    const nextInput = root.querySelector('#usr-search-input');
    if (nextInput) {
      nextInput.focus();
      nextInput.setSelectionRange(nextInput.value.length, nextInput.value.length);
    }
  });

  root.querySelector('#usr-plan-filter').addEventListener('change', (e) => {
    viewState.plan = e.target.value;
    viewState.page = 1;
    renderUsersView(root);
  });

  root.querySelector('#usr-status-filter').addEventListener('change', (e) => {
    viewState.status = e.target.value;
    viewState.page = 1;
    renderUsersView(root);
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
      renderUsersView(root);
    });
  });

  root.querySelectorAll('[data-usr-view]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const user = state.users.find((u) => u.id === btn.getAttribute('data-usr-view'));
      if (user) openUserDetailModal(user);
    });
  });

  root.querySelectorAll('[data-usr-toggle]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-usr-toggle');
      const target = state.users.find((u) => u.id === id);
      if (!target) return;
      const nextAction = target.status === 'Active' ? 'Suspend' : 'Activate';
      const ok = await confirmDialog({
        title: `${nextAction} Account`,
        message: `${nextAction} freelancer account for ${target.name} (${target.email})?`,
        confirmText: `${nextAction} Account`,
        danger: nextAction === 'Suspend',
      });
      if (!ok) return;
      const updated = store.toggleUserStatus(id);
      showToast(`${updated.name} is now ${updated.status}.`);
      renderUsersView(root);
    });
  });

  bindPagination(root, paged.page, (nextPage) => {
    viewState.page = nextPage;
    renderUsersView(root);
  });
}
