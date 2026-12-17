/**
 * FSP Admin Dashboard Entry Point — Hash Router, Sidebar, Global Search & Theme
 */

import { initTheme } from '../theme.js';
import { store } from './store.js';
import { escapeHtml, showToast } from './ui.js';
import { renderDashboardView } from './views/dashboard.js';
import { renderCustomersView } from './views/customers.js';
import { renderProjectsView } from './views/projects.js';
import { renderTimeView } from './views/time.js';
import { renderQuotationsView } from './views/quotations.js';
import { renderInvoicesView } from './views/invoices.js';
import { renderPaymentsView } from './views/payments.js';
import { renderUsersView } from './views/users.js';
import { applyAdminAppearance, renderSettingsView } from './views/settings.js';

const SIDEBAR_STORAGE_KEY = 'fsp-admin-sidebar-collapsed';

const ROUTES = {
  dashboard: {
    title: 'Dashboard',
    subtitle: 'Platform overview & live billing metrics',
    render: renderDashboardView,
  },
  customers: {
    title: 'Customers',
    subtitle: 'Client directory, contacts, projects & revenue',
    render: renderCustomersView,
  },
  projects: {
    title: 'Projects',
    subtitle: 'Active scopes, deadlines, hourly rates & budgets',
    render: renderProjectsView,
  },
  time: {
    title: 'Time Tracking',
    subtitle: 'Billable & non-billable work session logs',
    render: renderTimeView,
  },
  quotations: {
    title: 'Quotations',
    subtitle: 'Estimates, client approvals & invoice conversion',
    render: renderQuotationsView,
  },
  invoices: {
    title: 'Invoices',
    subtitle: 'Drafts, issued invoices, overdue tracking & printing',
    render: renderInvoicesView,
  },
  payments: {
    title: 'Payments',
    subtitle: 'Full & partial settlements and balance ledger',
    render: renderPaymentsView,
  },
  users: {
    title: 'Users',
    subtitle: 'Freelancer accounts, plans & activation status',
    render: renderUsersView,
  },
  settings: {
    title: 'Settings',
    subtitle: 'Business identity, financial defaults, theme & backups',
    render: renderSettingsView,
  },
};

function getRouteFromHash() {
  const clean = window.location.hash.replace(/^#\/?/, '').trim().toLowerCase();
  return ROUTES[clean] ? clean : 'dashboard';
}

function renderCurrentRoute() {
  const routeKey = getRouteFromHash();
  const route = ROUTES[routeKey];
  const root = document.getElementById('admin-view-root');
  const titleEl = document.getElementById('admin-page-title');
  const subtitleEl = document.getElementById('admin-page-subtitle');

  if (titleEl) titleEl.textContent = route.title;
  if (subtitleEl) subtitleEl.textContent = route.subtitle;

  document.querySelectorAll('.admin-nav-link[data-route]').forEach((link) => {
    const isActive = link.getAttribute('data-route') === routeKey;
    link.classList.toggle('is-active', isActive);
    if (isActive) {
      link.setAttribute('aria-current', 'page');
    } else {
      link.removeAttribute('aria-current');
    }
  });

  if (root) {
    route.render(root);
  }
}

function initSidebar() {
  const shell = document.getElementById('admin-shell');
  const collapseBtn = document.getElementById('sidebar-collapse-btn');
  const mobileOpenBtn = document.getElementById('mobile-menu-btn');
  const mobileCloseBtn = document.getElementById('sidebar-close-btn');
  const backdrop = document.getElementById('admin-sidebar-backdrop');

  if (!shell) return;

  try {
    if (localStorage.getItem(SIDEBAR_STORAGE_KEY) === 'true') {
      shell.classList.add('is-collapsed');
      if (collapseBtn) collapseBtn.setAttribute('aria-expanded', 'false');
    }
  } catch {
    // Ignore storage issues.
  }

  if (collapseBtn) {
    collapseBtn.addEventListener('click', () => {
      const collapsed = shell.classList.toggle('is-collapsed');
      collapseBtn.setAttribute('aria-expanded', String(!collapsed));
      collapseBtn.setAttribute('aria-label', collapsed ? 'Expand sidebar' : 'Collapse sidebar');
      collapseBtn.setAttribute('title', collapsed ? 'Expand sidebar' : 'Collapse sidebar');
      try {
        localStorage.setItem(SIDEBAR_STORAGE_KEY, String(collapsed));
      } catch {
        // Ignore storage issues.
      }
    });
  }

  const closeMobileSidebar = () => {
    shell.classList.remove('is-mobile-open');
    if (backdrop) backdrop.hidden = true;
    if (mobileOpenBtn) mobileOpenBtn.setAttribute('aria-expanded', 'false');
    document.body.style.overflow = '';
  };

  const openMobileSidebar = () => {
    shell.classList.add('is-mobile-open');
    if (backdrop) backdrop.hidden = false;
    if (mobileOpenBtn) mobileOpenBtn.setAttribute('aria-expanded', 'true');
    document.body.style.overflow = 'hidden';
  };

  if (mobileOpenBtn) mobileOpenBtn.addEventListener('click', openMobileSidebar);
  if (mobileCloseBtn) mobileCloseBtn.addEventListener('click', closeMobileSidebar);
  if (backdrop) backdrop.addEventListener('click', closeMobileSidebar);

  document.querySelectorAll('.admin-nav-link').forEach((link) => {
    link.addEventListener('click', () => {
      if (shell.classList.contains('is-mobile-open')) {
        closeMobileSidebar();
      }
    });
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && shell.classList.contains('is-mobile-open')) {
      closeMobileSidebar();
    }
  });

  const desktopQuery = window.matchMedia('(min-width: 1024px)');
  desktopQuery.addEventListener('change', (e) => {
    if (e.matches && shell.classList.contains('is-mobile-open')) {
      closeMobileSidebar();
    }
  });
}

function initGlobalSearch() {
  const input = document.getElementById('global-search-input');
  const resultsBox = document.getElementById('global-search-results');
  const wrap = document.getElementById('global-search-wrap');
  if (!input || !resultsBox || !wrap) return;

  const buildSearchMatches = (query) => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const state = store.getState();
    const matches = [];

    state.customers.forEach((c) => {
      if (
        c.name.toLowerCase().includes(q) ||
        c.company.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q)
      ) {
        matches.push({ title: c.company, sub: `Customer · ${c.name}`, route: 'customers' });
      }
    });

    state.projects.forEach((p) => {
      if (p.name.toLowerCase().includes(q)) {
        matches.push({ title: p.name, sub: `Project · ${p.status}`, route: 'projects' });
      }
    });

    state.quotations.forEach((quo) => {
      if (quo.number.toLowerCase().includes(q)) {
        matches.push({ title: quo.number, sub: `Quotation · ${quo.status}`, route: 'quotations' });
      }
    });

    state.invoices.forEach((inv) => {
      if (inv.number.toLowerCase().includes(q)) {
        matches.push({ title: inv.number, sub: `Invoice · ${inv.status}`, route: 'invoices' });
      }
    });

    state.payments.forEach((pay) => {
      if (pay.reference.toLowerCase().includes(q)) {
        matches.push({ title: pay.reference, sub: `Payment · ${pay.method}`, route: 'payments' });
      }
    });

    state.users.forEach((u) => {
      if (u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q)) {
        matches.push({ title: u.name, sub: `User · ${u.plan} (${u.status})`, route: 'users' });
      }
    });

    return matches.slice(0, 8);
  };

  const renderResults = () => {
    const q = input.value;
    if (!q.trim()) {
      resultsBox.hidden = true;
      resultsBox.innerHTML = '';
      return;
    }

    const matches = buildSearchMatches(q);
    if (matches.length === 0) {
      resultsBox.innerHTML = `<div class="admin-search-empty">No matching records for "${escapeHtml(q)}"</div>`;
      resultsBox.hidden = false;
      return;
    }

    resultsBox.innerHTML = matches
      .map(
        (m) => `
          <button type="button" class="admin-search-item" data-search-route="${escapeHtml(m.route)}">
            <div>
              <span class="admin-search-item-title">${escapeHtml(m.title)}</span>
              <span class="admin-search-item-sub">${escapeHtml(m.sub)}</span>
            </div>
            <span class="admin-badge admin-badge--neutral" style="text-transform:capitalize;">${escapeHtml(m.route)}</span>
          </button>
        `
      )
      .join('');

    resultsBox.hidden = false;

    resultsBox.querySelectorAll('[data-search-route]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const targetRoute = btn.getAttribute('data-search-route');
        resultsBox.hidden = true;
        input.value = '';
        if (window.location.hash !== `#${targetRoute}`) {
          window.location.hash = `#${targetRoute}`;
        } else {
          renderCurrentRoute();
        }
      });
    });
  };

  input.addEventListener('input', renderResults);
  input.addEventListener('focus', () => {
    if (input.value.trim()) renderResults();
  });

  document.addEventListener('click', (e) => {
    if (!wrap.contains(e.target)) {
      resultsBox.hidden = true;
    }
  });

  document.addEventListener('keydown', (e) => {
    if (
      e.key === '/' &&
      document.activeElement &&
      !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)
    ) {
      e.preventDefault();
      input.focus();
    } else if (e.key === 'Escape' && !resultsBox.hidden) {
      resultsBox.hidden = true;
      input.blur();
    }
  });
}

function updateConnectionIndicator() {
  const dot = document.getElementById('admin-db-status-dot');
  const text = document.getElementById('admin-db-status-text');
  if (!text) return;

  if (store.connectionStatus === 'connected') {
    text.textContent = 'Supabase Connected';
    if (dot) dot.style.backgroundColor = '#10b981';
  } else if (store.connectionStatus === 'offline') {
    text.textContent = 'Offline Cache Mode';
    if (dot) dot.style.backgroundColor = '#f59e0b';
  } else {
    text.textContent = 'Local Workspace';
    if (dot) dot.style.backgroundColor = '#6366f1';
  }
}

document.addEventListener('DOMContentLoaded', async () => {
  initTheme();
  store.setSyncErrorHandler((message) => {
    showToast(`Supabase sync error: ${message}`, 'error');
  });

  const state = store.getState();
  applyAdminAppearance(
    document.documentElement.getAttribute('data-theme') || state.settings.appearance.theme,
    state.settings.appearance.accentColor
  );

  // Keep Settings appearance in sync when header theme toggle is clicked
  document.querySelectorAll('[data-theme-toggle]').forEach((btn) => {
    btn.addEventListener('click', () => {
      window.setTimeout(() => {
        const activeTheme = document.documentElement.getAttribute('data-theme') || 'dark';
        store.updateSettings({ appearance: { theme: activeTheme } });
        if (getRouteFromHash() === 'settings') {
          renderCurrentRoute();
        }
      }, 0);
    });
  });

  initSidebar();
  initGlobalSearch();

  if (!window.location.hash) {
    window.history.replaceState(null, '', '#dashboard');
  }

  renderCurrentRoute();
  window.addEventListener('hashchange', renderCurrentRoute);

  await store.init();
  updateConnectionIndicator();
  const syncedState = store.getState();
  applyAdminAppearance(
    document.documentElement.getAttribute('data-theme') || syncedState.settings.appearance.theme,
    syncedState.settings.appearance.accentColor
  );
  renderCurrentRoute();
});
