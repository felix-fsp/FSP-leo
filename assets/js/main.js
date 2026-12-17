/**
 * Main entry point for FSP static pages.
 */

import { initTheme } from './theme.js';
import { initNav } from './nav.js';
import { initForms } from './forms.js';
import { isSupabaseConfigured, supabase } from './supabaseClient.js';

document.addEventListener('DOMContentLoaded', () => {
  initTheme();
  initNav();
  initForms();
  initFaqAccordion();
  initInvoiceFilters();
  initScrollReveal();
  initLiveWorkspacePreview();
});

const HTML_ESCAPE_MAP = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => HTML_ESCAPE_MAP[ch]);
}

function formatCurrency(amount, currency = 'INR') {
  try {
    const locale = currency === 'INR' ? 'en-IN' : 'en-US';
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(Number(amount || 0));
  } catch {
    return `${currency} ${Number(amount || 0).toFixed(2)}`;
  }
}

function computeInvoiceTotal(inv) {
  const items = Array.isArray(inv.items) ? inv.items : [];
  const subtotal = items.reduce(
    (sum, item) => sum + Number(item.quantity || 0) * Number(item.unitPrice || 0),
    0
  );
  const discount = Math.max(0, Math.min(Number(inv.discount || 0), subtotal));
  const taxable = Math.max(0, subtotal - discount);
  const tax = taxable * (Math.max(0, Number(inv.tax_rate || 0)) / 100);
  return Math.round((taxable + tax + Number.EPSILON) * 100) / 100;
}

/**
 * Hydrate the homepage Billing Overview widget from live Supabase backend data.
 */
async function initLiveWorkspacePreview() {
  const collectedEl = document.querySelector('[data-preview-collected]');
  if (!collectedEl || !isSupabaseConfigured || !supabase) return;

  const collectedNoteEl = document.querySelector('[data-preview-collected-note]');
  const awaitingEl = document.querySelector('[data-preview-awaiting]');
  const awaitingNoteEl = document.querySelector('[data-preview-awaiting-note]');
  const hoursEl = document.querySelector('[data-preview-hours]');
  const hoursNoteEl = document.querySelector('[data-preview-hours-note]');
  const currencyEl = document.querySelector('[data-preview-currency]');
  const periodEl = document.querySelector('[data-preview-period]');
  const barsWrap = document.querySelector('[data-preview-bars]');
  const labelsWrap = document.querySelector('[data-preview-bar-labels]');
  const tbody = document.querySelector('[data-preview-invoices-body]');

  try {
    const [custRes, projRes, timeRes, invRes, payRes, setRes] = await Promise.all([
      supabase.from('customers').select('id, company, name'),
      supabase.from('projects').select('id, name, status'),
      supabase.from('time_entries').select('hours, billable'),
      supabase.from('invoices').select('*').order('issue_date', { ascending: false }),
      supabase.from('payments').select('invoice_id, amount, payment_date'),
      supabase.from('workspace_settings').select('financial').eq('id', 'default').maybeSingle(),
    ]);

    const currency = setRes.data?.financial?.currency || 'INR';
    if (currencyEl) currencyEl.textContent = currency;

    const customers = custRes.data || [];
    const projects = projRes.data || [];
    const timeEntries = timeRes.data || [];
    const invoices = invRes.data || [];
    const payments = payRes.data || [];

    const customerMap = Object.fromEntries(customers.map((c) => [c.id, c]));
    const projectMap = Object.fromEntries(projects.map((p) => [p.id, p]));

    const paidByInvoice = {};
    payments.forEach((p) => {
      paidByInvoice[p.invoice_id] = (paidByInvoice[p.invoice_id] || 0) + Number(p.amount || 0);
    });

    const today = new Date().toISOString().slice(0, 10);
    const enrichedInvoices = invoices.map((inv) => {
      const total = computeInvoiceTotal(inv);
      const paid = paidByInvoice[inv.id] || 0;
      const balance = Math.max(0, total - paid);
      let status = inv.status || 'Draft';
      if (inv.status === 'Draft' && paid === 0) {
        status = 'Draft';
      } else if (balance <= 0.009) {
        status = 'Paid';
      } else if (inv.due_date && inv.due_date < today) {
        status = 'Overdue';
      } else if (paid > 0) {
        status = 'Partially Paid';
      } else {
        status = 'Sent';
      }
      return { ...inv, total, balance, computedStatus: status };
    });

    const totalRevenue = payments.reduce((sum, p) => sum + Number(p.amount || 0), 0);
    const paidCount = enrichedInvoices.filter((i) => i.computedStatus === 'Paid').length;
    const awaitingTotal = enrichedInvoices
      .filter((i) => i.computedStatus !== 'Draft')
      .reduce((sum, i) => sum + i.balance, 0);
    const sentCount = enrichedInvoices.filter(
      (i) => i.computedStatus === 'Sent' || i.computedStatus === 'Partially Paid'
    ).length;
    const overdueCount = enrichedInvoices.filter((i) => i.computedStatus === 'Overdue').length;

    const billableHours = timeEntries
      .filter((t) => t.billable)
      .reduce((sum, t) => sum + Number(t.hours || 0), 0);
    const activeProjects = projects.filter((p) => p.status === 'Active').length;

    collectedEl.textContent = formatCurrency(totalRevenue, currency);
    if (collectedNoteEl) {
      collectedNoteEl.textContent = `${paidCount} paid invoice${paidCount === 1 ? '' : 's'} settled`;
    }
    if (awaitingEl) awaitingEl.textContent = formatCurrency(awaitingTotal, currency);
    if (awaitingNoteEl) {
      awaitingNoteEl.textContent = `${sentCount} sent, ${overdueCount} overdue`;
    }
    if (hoursEl) hoursEl.textContent = `${billableHours.toFixed(1)} hrs`;
    if (hoursNoteEl) {
      hoursNoteEl.textContent = `Across ${activeProjects} active project${activeProjects === 1 ? '' : 's'}`;
    }

    // Monthly payments bars (last 6 months)
    const now = new Date();
    const buckets = [];
    for (let i = 5; i >= 0; i -= 1) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      buckets.push({
        key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
        label: d.toLocaleDateString('en-US', { month: 'short' }),
        amount: 0,
      });
    }
    payments.forEach((p) => {
      const key = String(p.payment_date || '').slice(0, 7);
      const b = buckets.find((x) => x.key === key);
      if (b) b.amount += Number(p.amount || 0);
    });

    if (periodEl && buckets.length >= 6) {
      periodEl.textContent = `${buckets[0].label} – ${buckets[5].label} · Live Workspace`;
    }

    const maxAmount = Math.max(1, ...buckets.map((b) => b.amount));
    if (barsWrap) {
      const fills = barsWrap.querySelectorAll('.bar-fill');
      buckets.forEach((b, idx) => {
        if (fills[idx]) {
          const pct = b.amount > 0 ? Math.max(8, Math.round((b.amount / maxAmount) * 100)) : 0;
          fills[idx].style.setProperty('--bar-height', `${pct}%`);
        }
      });
    }
    if (labelsWrap) {
      const spans = labelsWrap.querySelectorAll('span');
      buckets.forEach((b, idx) => {
        if (spans[idx]) spans[idx].textContent = b.label;
      });
    }

    if (tbody) {
      const topInvoices = enrichedInvoices.slice(0, 4);
      if (topInvoices.length === 0) {
        tbody.innerHTML = `
          <tr data-preview-empty>
            <td colspan="4" style="text-align:center;color:var(--color-text-muted);padding:1.5rem;">
              No invoices recorded yet.
            </td>
          </tr>
        `;
      } else {
        tbody.innerHTML = topInvoices
          .map((inv) => {
            const cust = customerMap[inv.customer_id];
            const proj = projectMap[inv.project_id];
            const filterKey =
              inv.computedStatus === 'Paid'
                ? 'paid'
                : inv.computedStatus === 'Overdue'
                  ? 'overdue'
                  : 'sent';
            const badgeClass =
              filterKey === 'paid'
                ? 'status-badge--paid'
                : filterKey === 'overdue'
                  ? 'status-badge--overdue'
                  : 'status-badge--sent';
            const dateLabel = inv.issue_date
              ? new Date(`${inv.issue_date}T00:00:00`).toLocaleDateString('en-US', {
                  month: 'short',
                  day: 'numeric',
                })
              : '';
            return `
              <tr data-invoice-status="${filterKey}">
                <td>
                  <span class="invoice-client">${escapeHtml(cust ? cust.company : 'Client')}</span>
                  <span class="invoice-id tabular-nums">${escapeHtml(inv.number)}${dateLabel ? ` · ${escapeHtml(dateLabel)}` : ''}</span>
                </td>
                <td>${escapeHtml(proj ? proj.name : 'Project')}</td>
                <td>
                  <span class="status-badge ${badgeClass}">
                    <span>${escapeHtml(inv.computedStatus)}</span>
                  </span>
                </td>
                <td class="col-amount tabular-nums">${escapeHtml(formatCurrency(inv.total, currency))}</td>
              </tr>
            `;
          })
          .join('');
      }
    }
  } catch {
    // Keep clean zero state if unreachable.
  }
}

/**
 * Accessible FAQ accordion with keyboard arrow navigation.
 */
function initFaqAccordion() {
  const groups = document.querySelectorAll('[data-faq-group]');

  groups.forEach((group) => {
    const triggers = Array.from(group.querySelectorAll('.faq-trigger'));

    triggers.forEach((trigger, index) => {
      trigger.addEventListener('click', () => {
        const isExpanded = trigger.getAttribute('aria-expanded') === 'true';
        const panelId = trigger.getAttribute('aria-controls');
        const panel = panelId ? document.getElementById(panelId) : null;
        if (!panel) return;

        trigger.setAttribute('aria-expanded', String(!isExpanded));
        panel.hidden = isExpanded;
      });

      trigger.addEventListener('keydown', (event) => {
        let nextIndex = null;

        if (event.key === 'ArrowDown') {
          nextIndex = (index + 1) % triggers.length;
        } else if (event.key === 'ArrowUp') {
          nextIndex = (index - 1 + triggers.length) % triggers.length;
        } else if (event.key === 'Home') {
          nextIndex = 0;
        } else if (event.key === 'End') {
          nextIndex = triggers.length - 1;
        }

        if (nextIndex !== null) {
          event.preventDefault();
          triggers[nextIndex].focus();
        }
      });
    });
  });
}

/**
 * Filter rows in the hero dashboard invoice preview table.
 */
function initInvoiceFilters() {
  const filterTabs = Array.from(document.querySelectorAll('[data-invoice-filter]'));
  if (filterTabs.length === 0) {
    return;
  }

  filterTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      const selected = tab.getAttribute('data-invoice-filter');
      const rows = Array.from(document.querySelectorAll('[data-invoice-status]'));

      filterTabs.forEach((btn) => {
        const active = btn === tab;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-selected', String(active));
      });

      rows.forEach((row) => {
        const status = row.getAttribute('data-invoice-status');
        const shouldShow = selected === 'all' || status === selected;
        row.hidden = !shouldShow;
      });
    });
  });
}

/**
 * Subtle fade-up reveal on scroll; respects prefers-reduced-motion.
 */
function initScrollReveal() {
  const elements = Array.from(document.querySelectorAll('.reveal'));
  if (elements.length === 0) {
    return;
  }

  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (prefersReduced || !('IntersectionObserver' in window)) {
    elements.forEach((el) => el.classList.add('is-visible'));
    return;
  }

  const observer = new IntersectionObserver(
    (entries, obs) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          obs.unobserve(entry.target);
        }
      });
    },
    {
      threshold: 0.08,
      rootMargin: '0px 0px -32px 0px',
    }
  );

  elements.forEach((el) => {
    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight * 0.92) {
      el.classList.add('is-visible');
    } else {
      observer.observe(el);
    }
  });
}
