/**
 * PAGE 1 – Dashboard Overview
 */

import { store } from '../store.js';
import {
  escapeHtml,
  formatCurrency,
  formatDate,
  formatRelativeTime,
  statusBadge,
} from '../ui.js';
import { renderInvoiceStatusDonut, renderMonthlyRevenueBarChart } from '../charts.js';

export function renderDashboardView(root) {
  const state = store.getState();
  const currency = state.settings.financial.currency || 'INR';
  const stats = store.getDashboardStats();
  const monthlySeries = store.getMonthlyRevenueSeries(6);
  const topCustomers = store
    .getCustomersEnriched()
    .sort((a, b) => b.totalRevenue - a.totalRevenue)
    .slice(0, 5);
  const recentInvoices = state.invoices.slice(0, 5);
  const recentActivities = state.activities.slice(0, 6);

  const totalProjects = state.projects.length || 1;
  const projectCounts = {
    Active: state.projects.filter((p) => p.status === 'Active').length,
    Paused: state.projects.filter((p) => p.status === 'Paused').length,
    Completed: state.projects.filter((p) => p.status === 'Completed').length,
  };

  root.innerHTML = `
    <section class="admin-section-bar">
      <div>
        <p class="admin-card-subtitle">Live snapshot derived from customers, projects, quotations, invoices, and payments.</p>
      </div>
      <div class="admin-actions-row">
        <a href="#quotations" class="btn btn-secondary btn-sm">New Quotation</a>
        <a href="#payments" class="btn btn-primary btn-sm">Record Payment</a>
      </div>
    </section>

    <section class="admin-kpi-grid admin-kpi-grid--6" aria-label="Key metrics">
      <article class="admin-kpi-card">
        <div class="admin-kpi-top">
          <span class="admin-kpi-label">Total Revenue</span>
          <span class="admin-kpi-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>
          </span>
        </div>
        <p class="admin-kpi-value">${escapeHtml(formatCurrency(stats.totalRevenue, currency))}</p>
        <p class="admin-kpi-note">${state.payments.length} recorded payment(s)</p>
      </article>

      <article class="admin-kpi-card">
        <div class="admin-kpi-top">
          <span class="admin-kpi-label">Outstanding Payments</span>
          <span class="admin-kpi-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>
          </span>
        </div>
        <p class="admin-kpi-value">${escapeHtml(formatCurrency(stats.outstandingPayments, currency))}</p>
        <p class="admin-kpi-note">${state.invoices.filter((i) => i.status === 'Overdue').length} overdue invoice(s)</p>
      </article>

      <article class="admin-kpi-card">
        <div class="admin-kpi-top">
          <span class="admin-kpi-label">Total Customers</span>
          <span class="admin-kpi-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/></svg>
          </span>
        </div>
        <p class="admin-kpi-value">${stats.totalCustomers}</p>
        <p class="admin-kpi-note">Active client accounts</p>
      </article>

      <article class="admin-kpi-card">
        <div class="admin-kpi-top">
          <span class="admin-kpi-label">Active Projects</span>
          <span class="admin-kpi-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 7a2 2 0 0 1 2-2h5l2 2h9a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7z"/></svg>
          </span>
        </div>
        <p class="admin-kpi-value">${stats.activeProjects}</p>
        <p class="admin-kpi-note">Of ${state.projects.length} total projects</p>
      </article>

      <article class="admin-kpi-card">
        <div class="admin-kpi-top">
          <span class="admin-kpi-label">Total Invoices</span>
          <span class="admin-kpi-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9h10M7 13h6"/></svg>
          </span>
        </div>
        <p class="admin-kpi-value">${stats.totalInvoices}</p>
        <p class="admin-kpi-note">${state.invoices.filter((i) => i.status === 'Paid').length} fully settled</p>
      </article>

      <article class="admin-kpi-card">
        <div class="admin-kpi-top">
          <span class="admin-kpi-label">Pending Quotations</span>
          <span class="admin-kpi-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/></svg>
          </span>
        </div>
        <p class="admin-kpi-value">${stats.pendingQuotations}</p>
        <p class="admin-kpi-note">Draft &amp; Sent estimates</p>
      </article>
    </section>

    <section class="admin-grid-2">
      <article class="admin-card">
        <div class="admin-card-header">
          <div>
            <h2 class="admin-card-title">Monthly Revenue</h2>
            <p class="admin-card-subtitle">Settled payments across the last 6 months (${escapeHtml(currency)})</p>
          </div>
          <span class="admin-badge admin-badge--accent">${escapeHtml(formatCurrency(stats.totalRevenue, currency))}</span>
        </div>
        <div class="admin-card-body">
          ${renderMonthlyRevenueBarChart(monthlySeries, currency)}
        </div>
      </article>

      <article class="admin-card">
        <div class="admin-card-header">
          <div>
            <h2 class="admin-card-title">Invoice Status Breakdown</h2>
            <p class="admin-card-subtitle">Live distribution across all invoices</p>
          </div>
          <a href="#invoices" class="form-link">View all</a>
        </div>
        <div class="admin-card-body">
          ${renderInvoiceStatusDonut(state.invoices)}
        </div>
      </article>
    </section>

    <section class="admin-grid-2">
      <article class="admin-card">
        <div class="admin-card-header">
          <div>
            <h2 class="admin-card-title">Recent Invoices</h2>
            <p class="admin-card-subtitle">Latest billing records &amp; balances</p>
          </div>
          <a href="#invoices" class="form-link">Manage invoices</a>
        </div>
        <div class="admin-table-wrap">
          <table class="admin-table" style="min-width:520px;">
            <thead>
              <tr>
                <th>Invoice</th>
                <th>Customer</th>
                <th>Due Date</th>
                <th>Status</th>
                <th class="col-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              ${
                recentInvoices.length === 0
                  ? `<tr><td colspan="5" style="text-align:center;color:var(--color-text-muted);padding:2rem;">No invoices yet.</td></tr>`
                  : recentInvoices
                      .map((inv) => {
                        const cust = state.customers.find((c) => c.id === inv.customerId);
                        return `
                          <tr>
                            <td>
                              <span class="admin-cell-primary tabular-nums">${escapeHtml(inv.number)}</span>
                              <span class="admin-cell-sub">${escapeHtml(inv.quotationNumber || 'Direct')}</span>
                            </td>
                            <td>${escapeHtml(cust ? cust.company || cust.name : 'Unknown')}</td>
                            <td class="tabular-nums">${formatDate(inv.dueDate)}</td>
                            <td>${statusBadge(inv.status)}</td>
                            <td class="col-right tabular-nums">
                              <strong>${escapeHtml(formatCurrency(inv.totalAmount, currency))}</strong>
                              <span class="admin-cell-sub">Due: ${escapeHtml(formatCurrency(inv.outstandingBalance, currency))}</span>
                            </td>
                          </tr>
                        `;
                      })
                      .join('')
              }
            </tbody>
          </table>
        </div>
      </article>

      <article class="admin-card">
        <div class="admin-card-header">
          <div>
            <h2 class="admin-card-title">Recent Activity</h2>
            <p class="admin-card-subtitle">Audit stream of workspace events</p>
          </div>
        </div>
        <div class="admin-card-body">
          <div class="admin-activity-list">
            ${
              recentActivities.length === 0
                ? `<p class="admin-empty-desc">No recent events recorded.</p>`
                : recentActivities
                    .map(
                      (act) => `
                  <div class="admin-activity-item">
                    <div class="admin-activity-main">
                      <span class="admin-activity-dot" aria-hidden="true"></span>
                      <div>
                        <p class="admin-activity-title">${escapeHtml(act.title)}</p>
                        <p class="admin-activity-detail">${escapeHtml(act.detail)}</p>
                      </div>
                    </div>
                    <span class="admin-activity-time">${escapeHtml(formatRelativeTime(act.timestamp))}</span>
                  </div>
                `
                    )
                    .join('')
            }
          </div>
        </div>
      </article>
    </section>

    <section class="admin-grid-2 admin-grid-2--equal">
      <article class="admin-card">
        <div class="admin-card-header">
          <div>
            <h2 class="admin-card-title">Top Customers</h2>
            <p class="admin-card-subtitle">Ranked by settled revenue</p>
          </div>
          <a href="#customers" class="form-link">All customers</a>
        </div>
        <div class="admin-table-wrap">
          <table class="admin-table" style="min-width:420px;">
            <thead>
              <tr>
                <th>Customer</th>
                <th>Projects</th>
                <th class="col-right">Total Revenue</th>
              </tr>
            </thead>
            <tbody>
              ${
                topCustomers.length === 0
                  ? `<tr><td colspan="3" style="text-align:center;color:var(--color-text-muted);padding:2rem;">No customers yet.</td></tr>`
                  : topCustomers
                      .map(
                        (c) => `
                  <tr>
                    <td>
                      <span class="admin-cell-primary">${escapeHtml(c.company || c.name)}</span>
                      <span class="admin-cell-sub">${escapeHtml(c.name)}</span>
                    </td>
                    <td class="tabular-nums">${c.totalProjects}</td>
                    <td class="col-right tabular-nums"><strong>${escapeHtml(formatCurrency(c.totalRevenue, currency))}</strong></td>
                  </tr>
                `
                      )
                      .join('')
              }
            </tbody>
          </table>
        </div>
      </article>

      <article class="admin-card">
        <div class="admin-card-header">
          <div>
            <h2 class="admin-card-title">Project Status Overview</h2>
            <p class="admin-card-subtitle">${state.projects.length} total tracked projects</p>
          </div>
          <a href="#projects" class="form-link">All projects</a>
        </div>
        <div class="admin-card-body">
          <div class="admin-progress-list">
            <div>
              <div class="admin-progress-head">
                <span>Active</span>
                <strong class="tabular-nums">${projectCounts.Active} (${Math.round((projectCounts.Active / totalProjects) * 100)}%)</strong>
              </div>
              <div class="admin-progress-track">
                <div class="admin-progress-fill" style="width:${(projectCounts.Active / totalProjects) * 100}%;background-color:#10b981;"></div>
              </div>
            </div>
            <div>
              <div class="admin-progress-head">
                <span>Paused</span>
                <strong class="tabular-nums">${projectCounts.Paused} (${Math.round((projectCounts.Paused / totalProjects) * 100)}%)</strong>
              </div>
              <div class="admin-progress-track">
                <div class="admin-progress-fill" style="width:${(projectCounts.Paused / totalProjects) * 100}%;background-color:#f59e0b;"></div>
              </div>
            </div>
            <div>
              <div class="admin-progress-head">
                <span>Completed</span>
                <strong class="tabular-nums">${projectCounts.Completed} (${Math.round((projectCounts.Completed / totalProjects) * 100)}%)</strong>
              </div>
              <div class="admin-progress-track">
                <div class="admin-progress-fill" style="width:${(projectCounts.Completed / totalProjects) * 100}%;background-color:var(--color-accent);"></div>
              </div>
            </div>
          </div>
        </div>
      </article>
    </section>
  `;
}
