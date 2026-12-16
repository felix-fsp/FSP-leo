/**
 * PAGE 7 – Payment Management
 */

import { store } from '../store.js';
import {
  bindPagination,
  closeModal,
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
  invoiceId: 'all',
  sortKey: 'date',
  sortDir: 'desc',
  page: 1,
};

function openRecordPaymentModal(preselectedInvoiceId = '', onSaved) {
  const state = store.getState();
  const currency = state.settings.financial.currency || 'USD';
  const customerMap = Object.fromEntries(state.customers.map((c) => [c.id, c]));
  const unpaidInvoices = state.invoices.filter((i) => i.outstandingBalance > 0.009);

  if (unpaidInvoices.length === 0) {
    showToast('All invoices are already fully paid.', 'info');
    return;
  }

  const today = new Date().toISOString().slice(0, 10);
  const initialInv =
    unpaidInvoices.find((i) => i.id === preselectedInvoiceId) || unpaidInvoices[0];

  openModal({
    title: 'Record Payment',
    subtitle: 'Record a full or partial payment against an outstanding invoice.',
    bodyHtml: `
      <form id="payment-form" class="admin-form-grid admin-form-grid--2" novalidate>
        <div class="admin-field admin-field--full">
          <label class="admin-label" for="pay-invoice">Invoice *</label>
          <select id="pay-invoice" name="invoiceId" class="admin-select admin-select-full">
            ${unpaidInvoices
              .map((inv) => {
                const cust = customerMap[inv.customerId];
                return `<option value="${escapeHtml(inv.id)}" ${inv.id === initialInv.id ? 'selected' : ''}>${escapeHtml(inv.number)} — ${escapeHtml(cust ? cust.company : '')} (Bal: ${escapeHtml(formatCurrency(inv.outstandingBalance, currency))})</option>`;
              })
              .join('')}
          </select>
        </div>

        <div class="admin-field">
          <div style="display:flex;align-items:center;justify-content:space-between;">
            <label class="admin-label" for="pay-amount">Payment Amount *</label>
            <button type="button" class="form-link" style="border:0;background:transparent;padding:0;cursor:pointer;font-size:var(--text-xs);" id="pay-full-btn">Full Balance</button>
          </div>
          <input id="pay-amount" name="amount" type="number" min="0.01" step="0.01" class="admin-input admin-input-full tabular-nums" required value="${initialInv.outstandingBalance.toFixed(2)}" />
          <span class="admin-cell-sub" id="pay-balance-hint">Max allowed: ${escapeHtml(formatCurrency(initialInv.outstandingBalance, currency))}</span>
        </div>

        <div class="admin-field">
          <label class="admin-label" for="pay-date">Payment Date *</label>
          <input id="pay-date" name="date" type="date" class="admin-input admin-input-full" required value="${today}" />
        </div>

        <div class="admin-field">
          <label class="admin-label" for="pay-method">Payment Method *</label>
          <select id="pay-method" name="method" class="admin-select admin-select-full">
            <option value="Bank Transfer">Bank Transfer</option>
            <option value="Stripe">Stripe</option>
            <option value="Credit Card">Credit Card</option>
            <option value="Wire Transfer">Wire Transfer</option>
            <option value="PayPal">PayPal</option>
            <option value="UPI">UPI</option>
          </select>
        </div>

        <div class="admin-field">
          <label class="admin-label" for="pay-ref">Transaction Reference *</label>
          <input id="pay-ref" name="reference" type="text" class="admin-input admin-input-full" required placeholder="e.g. TXN-902184" value="TXN-${Date.now().toString().slice(-6)}" />
        </div>

        <div class="admin-field admin-field--full">
          <label class="admin-label" for="pay-notes">Notes</label>
          <input id="pay-notes" name="notes" type="text" class="admin-input admin-input-full" placeholder="Optional settlement note..." />
        </div>
        <p id="payment-form-error" class="admin-field-error admin-field--full" hidden></p>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn-secondary btn-sm" data-modal-cancel>Cancel</button>
      <button type="submit" form="payment-form" class="btn btn-primary btn-sm">Record Payment</button>
    `,
    onMount({ bodyEl, footerEl }) {
      footerEl.querySelector('[data-modal-cancel]').addEventListener('click', closeModal);
      const form = bodyEl.querySelector('#payment-form');
      const invSelect = bodyEl.querySelector('#pay-invoice');
      const amountInput = bodyEl.querySelector('#pay-amount');
      const hintEl = bodyEl.querySelector('#pay-balance-hint');
      const errEl = bodyEl.querySelector('#payment-form-error');

      const getSelectedInv = () => unpaidInvoices.find((i) => i.id === invSelect.value);

      const syncHint = (fillFull = false) => {
        const inv = getSelectedInv();
        if (!inv) return;
        hintEl.textContent = `Max allowed: ${formatCurrency(inv.outstandingBalance, currency)}`;
        amountInput.max = String(inv.outstandingBalance);
        if (fillFull) {
          amountInput.value = inv.outstandingBalance.toFixed(2);
        }
      };

      invSelect.addEventListener('change', () => syncHint(true));
      bodyEl.querySelector('#pay-full-btn').addEventListener('click', () => syncHint(true));

      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(form);
        const inv = getSelectedInv();
        const amount = Number(fd.get('amount'));

        if (!inv) {
          errEl.textContent = 'Select a valid invoice.';
          errEl.hidden = false;
          return;
        }
        if (!amount || amount <= 0) {
          errEl.textContent = 'Payment amount must be greater than zero.';
          errEl.hidden = false;
          return;
        }
        if (amount > inv.outstandingBalance + 0.001) {
          errEl.textContent = `Payment cannot exceed the outstanding balance of ${formatCurrency(inv.outstandingBalance, currency)}.`;
          errEl.hidden = false;
          return;
        }

        try {
          store.recordPayment({
            invoiceId: inv.id,
            date: String(fd.get('date') || today),
            amount,
            method: String(fd.get('method') || 'Bank Transfer'),
            reference: String(fd.get('reference') || ''),
            notes: String(fd.get('notes') || ''),
          });
          showToast(`Recorded ${formatCurrency(amount, currency)} for ${inv.number}.`);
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

export function renderPaymentsView(root) {
  const state = store.getState();
  const currency = state.settings.financial.currency || 'USD';
  const invoiceMap = Object.fromEntries(state.invoices.map((i) => [i.id, i]));
  const customerMap = Object.fromEntries(state.customers.map((c) => [c.id, c]));

  const unpaidInvoices = state.invoices.filter((i) => i.outstandingBalance > 0.009);
  const totalOutstanding = unpaidInvoices.reduce((s, i) => s + i.outstandingBalance, 0);

  const qSearch = viewState.search.trim().toLowerCase();
  let filtered = state.payments.filter((p) => {
    const inv = invoiceMap[p.invoiceId];
    const cust = customerMap[p.customerId];
    const matchesSearch =
      !qSearch ||
      p.reference.toLowerCase().includes(qSearch) ||
      p.method.toLowerCase().includes(qSearch) ||
      (inv && inv.number.toLowerCase().includes(qSearch)) ||
      (cust && cust.company.toLowerCase().includes(qSearch));
    if (!matchesSearch) return false;
    if (viewState.invoiceId !== 'all' && p.invoiceId !== viewState.invoiceId) return false;
    return true;
  });

  filtered = sortItems(filtered, viewState.sortKey, viewState.sortDir, {
    invoice: (p) => invoiceMap[p.invoiceId]?.number || '',
    customer: (p) => customerMap[p.customerId]?.company || '',
  });

  const paged = paginateItems(filtered, viewState.page, 6);
  viewState.page = paged.page;

  const sortArrow = (key) =>
    viewState.sortKey === key ? (viewState.sortDir === 'asc' ? '↑' : '↓') : '';

  root.innerHTML = `
    <div class="admin-section-bar">
      <div class="admin-actions-row">
        <span class="admin-badge admin-badge--warning tabular-nums">Outstanding Total: ${escapeHtml(formatCurrency(totalOutstanding, currency))}</span>
      </div>
      <div class="admin-actions-row">
        <button type="button" class="btn btn-secondary btn-sm" id="pay-export-btn">Export CSV</button>
        <button type="button" class="btn btn-primary btn-sm" id="pay-record-btn">+ Record Payment</button>
      </div>
    </div>

    <section class="admin-card">
      <div class="admin-card-header">
        <div>
          <h2 class="admin-card-title">Outstanding Invoice Balances</h2>
          <p class="admin-card-subtitle">${unpaidInvoices.length} invoice(s) awaiting full or partial settlement</p>
        </div>
      </div>
      <div class="admin-table-wrap">
        <table class="admin-table" style="min-width:560px;">
          <thead>
            <tr>
              <th>Invoice #</th>
              <th>Customer</th>
              <th>Due Date</th>
              <th>Status</th>
              <th class="col-right">Outstanding Balance</th>
              <th class="col-right">Action</th>
            </tr>
          </thead>
          <tbody>
            ${
              unpaidInvoices.length === 0
                ? `<tr><td colspan="6" style="text-align:center;color:var(--color-text-muted);padding:1.5rem;">All invoices are settled.</td></tr>`
                : unpaidInvoices
                    .map((inv) => {
                      const cust = customerMap[inv.customerId];
                      return `
                        <tr>
                          <td class="admin-cell-primary tabular-nums">${escapeHtml(inv.number)}</td>
                          <td>${escapeHtml(cust ? cust.company : '—')}</td>
                          <td class="tabular-nums">${formatDate(inv.dueDate)}</td>
                          <td>${statusBadge(inv.status)}</td>
                          <td class="col-right tabular-nums"><strong>${escapeHtml(formatCurrency(inv.outstandingBalance, currency))}</strong></td>
                          <td class="col-right">
                            <button type="button" class="btn btn-primary admin-btn-xs" data-pay-invoice="${escapeHtml(inv.id)}">Record Payment</button>
                          </td>
                        </tr>
                      `;
                    })
                    .join('')
            }
          </tbody>
        </table>
      </div>
    </section>

    <section class="admin-card">
      <div class="admin-toolbar">
        <div class="admin-filters">
          <input
            type="search"
            id="pay-search-input"
            class="admin-input"
            style="min-width:200px;flex:1;max-width:300px;"
            placeholder="Search reference, invoice #, customer..."
            value="${escapeHtml(viewState.search)}"
            aria-label="Search payments"
          />
          <select id="pay-invoice-filter" class="admin-select" aria-label="Filter by invoice">
            <option value="all">All Invoices</option>
            ${state.invoices
              .map(
                (i) =>
                  `<option value="${escapeHtml(i.id)}" ${viewState.invoiceId === i.id ? 'selected' : ''}>${escapeHtml(i.number)}</option>`
              )
              .join('')}
          </select>
        </div>
      </div>

      <div class="admin-table-wrap">
        <table class="admin-table">
          <thead>
            <tr>
              <th><button type="button" class="admin-sort-btn" data-sort="date">Payment Date ${sortArrow('date')}</button></th>
              <th><button type="button" class="admin-sort-btn" data-sort="invoice">Invoice # ${sortArrow('invoice')}</button></th>
              <th><button type="button" class="admin-sort-btn" data-sort="customer">Customer ${sortArrow('customer')}</button></th>
              <th>Method</th>
              <th>Transaction Reference</th>
              <th class="col-right"><button type="button" class="admin-sort-btn" data-sort="amount">Amount ${sortArrow('amount')}</button></th>
            </tr>
          </thead>
          <tbody>
            ${
              paged.items.length === 0
                ? `<tr><td colspan="6"><div class="admin-empty"><p class="admin-empty-title">No payment records found</p><p class="admin-empty-desc">Record a payment or adjust your filters.</p></div></td></tr>`
                : paged.items
                    .map((p) => {
                      const inv = invoiceMap[p.invoiceId];
                      const cust = customerMap[p.customerId];
                      return `
                        <tr>
                          <td class="tabular-nums">${formatDate(p.date)}</td>
                          <td class="admin-cell-primary tabular-nums">${escapeHtml(inv ? inv.number : '—')}</td>
                          <td>${escapeHtml(cust ? cust.company : '—')}</td>
                          <td><span class="admin-badge admin-badge--neutral">${escapeHtml(p.method)}</span></td>
                          <td class="tabular-nums">${escapeHtml(p.reference)}</td>
                          <td class="col-right tabular-nums"><strong>${escapeHtml(formatCurrency(p.amount, currency))}</strong></td>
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

  root.querySelector('#pay-record-btn').addEventListener('click', () => {
    openRecordPaymentModal('', () => renderPaymentsView(root));
  });

  root.querySelectorAll('[data-pay-invoice]').forEach((btn) => {
    btn.addEventListener('click', () => {
      openRecordPaymentModal(btn.getAttribute('data-pay-invoice'), () => renderPaymentsView(root));
    });
  });

  root.querySelector('#pay-export-btn').addEventListener('click', () => {
    exportCsv(
      'fsp-payments.csv',
      ['Date', 'Invoice #', 'Customer', 'Method', 'Reference', 'Amount'],
      filtered.map((p) => [
        p.date,
        invoiceMap[p.invoiceId]?.number || '',
        customerMap[p.customerId]?.company || '',
        p.method,
        p.reference,
        p.amount.toFixed(2),
      ])
    );
    showToast('Exported payments CSV.');
  });

  const searchInput = root.querySelector('#pay-search-input');
  searchInput.addEventListener('input', (e) => {
    viewState.search = e.target.value;
    viewState.page = 1;
    renderPaymentsView(root);
    const nextInput = root.querySelector('#pay-search-input');
    if (nextInput) {
      nextInput.focus();
      nextInput.setSelectionRange(nextInput.value.length, nextInput.value.length);
    }
  });

  root.querySelector('#pay-invoice-filter').addEventListener('change', (e) => {
    viewState.invoiceId = e.target.value;
    viewState.page = 1;
    renderPaymentsView(root);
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
      renderPaymentsView(root);
    });
  });

  bindPagination(root, paged.page, (nextPage) => {
    viewState.page = nextPage;
    renderPaymentsView(root);
  });
}
