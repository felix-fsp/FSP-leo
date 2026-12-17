/**
 * Pure HTML/SVG Chart Renderers for FSP Admin Dashboard
 */

import { escapeHtml, formatCurrency } from './ui.js';

function getCurrencySymbol(currency = 'INR') {
  try {
    const parts = new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', {
      style: 'currency',
      currency,
    }).formatToParts(0);
    return parts.find((p) => p.type === 'currency')?.value || currency;
  } catch {
    return currency;
  }
}

export function renderMonthlyRevenueBarChart(series, currency = 'INR') {
  const maxAmount = Math.max(1, ...series.map((s) => Number(s.amount || 0)));
  const symbol = getCurrencySymbol(currency);

  const columnsHtml = series
    .map((item) => {
      const pct = item.amount > 0 ? Math.max(8, Math.round((item.amount / maxAmount) * 100)) : 4;
      const shortVal =
        item.amount >= 1000
          ? `${symbol}${(item.amount / 1000).toFixed(1)}k`
          : item.amount > 0
            ? `${symbol}${Math.round(item.amount)}`
            : `${symbol}0`;
      return `
        <div class="admin-bar-col" title="${escapeHtml(item.label)}: ${escapeHtml(formatCurrency(item.amount, currency))}">
          <span class="admin-bar-value tabular-nums">${escapeHtml(shortVal)}</span>
          <div class="admin-bar-track">
            <div class="admin-bar-fill" style="--bar-h: ${pct}%;"></div>
          </div>
        </div>
      `;
    })
    .join('');

  const labelsHtml = series
    .map((item) => `<span>${escapeHtml(item.label)}</span>`)
    .join('');

  return `
    <div class="admin-bar-chart" role="img" aria-label="Monthly revenue bar chart">
      ${columnsHtml}
    </div>
    <div class="admin-bar-labels tabular-nums" aria-hidden="true">
      ${labelsHtml}
    </div>
  `;
}

export function renderInvoiceStatusDonut(invoices) {
  const segmentsConfig = [
    { key: 'Paid', label: 'Paid', color: '#10b981' },
    { key: 'Partially Paid', label: 'Partially Paid', color: '#f59e0b' },
    { key: 'Sent', label: 'Sent', color: '#6366f1' },
    { key: 'Overdue', label: 'Overdue', color: '#ef4444' },
    { key: 'Draft', label: 'Draft', color: '#64748b' },
  ];

  const total = invoices.length;
  const counts = segmentsConfig.map((seg) => ({
    ...seg,
    count: invoices.filter((inv) => inv.status === seg.key).length,
  }));

  const radius = 64;
  const circumference = 2 * Math.PI * radius;
  let accumulatedOffset = 0;

  const circlesHtml =
    total === 0
      ? `<circle cx="90" cy="90" r="${radius}" fill="none" stroke="var(--color-surface-muted)" stroke-width="20" />`
      : counts
          .filter((c) => c.count > 0)
          .map((seg) => {
            const dash = (seg.count / total) * circumference;
            const gap = circumference - dash;
            const offset = -accumulatedOffset;
            accumulatedOffset += dash;
            return `
              <circle
                cx="90"
                cy="90"
                r="${radius}"
                fill="none"
                stroke="${seg.color}"
                stroke-width="20"
                stroke-dasharray="${dash.toFixed(2)} ${gap.toFixed(2)}"
                stroke-dashoffset="${offset.toFixed(2)}"
                transform="rotate(-90 90 90)"
              />
            `;
          })
          .join('');

  const legendHtml = counts
    .map((seg) => {
      const pct = total > 0 ? Math.round((seg.count / total) * 100) : 0;
      return `
        <div class="admin-legend-row">
          <div class="admin-legend-left">
            <span class="admin-legend-swatch" style="background-color:${seg.color};"></span>
            <span>${escapeHtml(seg.label)}</span>
          </div>
          <span class="admin-legend-val">${seg.count} <span style="color:var(--color-text-muted);font-weight:400;">(${pct}%)</span></span>
        </div>
      `;
    })
    .join('');

  return `
    <div class="admin-donut-wrap">
      <div class="admin-donut-svg-box">
        <svg viewBox="0 0 180 180" width="180" height="180" role="img" aria-label="Invoice status breakdown">
          <circle cx="90" cy="90" r="${radius}" fill="none" stroke="var(--color-surface-muted)" stroke-width="20" />
          ${circlesHtml}
        </svg>
        <div class="admin-donut-center">
          <span class="admin-donut-total">${total}</span>
          <span class="admin-donut-sub">Invoices</span>
        </div>
      </div>
      <div class="admin-donut-legend">
        ${legendHtml}
      </div>
    </div>
  `;
}
