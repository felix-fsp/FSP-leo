/**
 * PAGE 6 – Invoice Management
 */

import { computeDocumentTotals, store } from '../store.js';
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
  status: 'all',
  sortKey: 'issueDate',
  sortDir: 'desc',
  page: 1,
};

function openGenerateFromQuoteModal(onGenerated) {
  const state = store.getState();
  const currency = state.settings.financial.currency || 'INR';
  const customerMap = Object.fromEntries(state.customers.map((c) => [c.id, c]));
  const projectMap = Object.fromEntries(state.projects.map((p) => [p.id, p]));

  const eligible = state.quotations.filter((q) => q.status === 'Approved' && !q.convertedInvoiceId);

  if (eligible.length === 0) {
    openModal({
      title: 'Create Invoice from Approved Quotation',
      bodyHtml: `
        <div class="admin-empty" style="padding:1.5rem 0.5rem;">
          <p class="admin-empty-title">No eligible approved quotations</p>
          <p class="admin-empty-desc">
            By FSP business rules, invoices can only be generated from Approved quotations that have not already been invoiced.
          </p>
        </div>
      `,
      footerHtml: `
        <button type="button" class="btn btn-secondary btn-sm" data-modal-close>Close</button>
        <a href="#quotations" class="btn btn-primary btn-sm" data-go-quotes>Go to Quotations</a>
      `,
      onMount({ footerEl }) {
        footerEl.querySelector('[data-modal-close]').addEventListener('click', closeModal);
        footerEl.querySelector('[data-go-quotes]').addEventListener('click', closeModal);
      },
    });
    return;
  }

  openModal({
    title: 'Create Invoice from Approved Quotation',
    subtitle: 'Select an approved, uninvoiced quotation to convert into an invoice.',
    bodyHtml: `
      <form id="inv-from-quote-form" class="admin-form-grid">
        <div class="admin-field">
          <label class="admin-label" for="approved-quote-select">Approved Quotation *</label>
          <select id="approved-quote-select" name="quotationId" class="admin-select admin-select-full">
            ${eligible
              .map((q) => {
                const cust = customerMap[q.customerId];
                const proj = projectMap[q.projectId];
                const t = computeDocumentTotals(q.items, q.taxRate, q.discount);
                return `<option value="${escapeHtml(q.id)}">${escapeHtml(q.number)} — ${escapeHtml(cust ? cust.company || cust.name : '')} (${escapeHtml(proj ? proj.name : '')}) · ${escapeHtml(formatCurrency(t.grandTotal, currency))}</option>`;
              })
              .join('')}
          </select>
        </div>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn-secondary btn-sm" data-modal-cancel>Cancel</button>
      <button type="submit" form="inv-from-quote-form" class="btn btn-primary btn-sm">Generate Draft Invoice</button>
    `,
    onMount({ bodyEl, footerEl }) {
      footerEl.querySelector('[data-modal-cancel]').addEventListener('click', closeModal);
      bodyEl.querySelector('#inv-from-quote-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const qId = bodyEl.querySelector('#approved-quote-select').value;
        try {
          const created = store.generateInvoiceFromQuotation(qId);
          showToast(`Created invoice ${created.number}.`);
          closeModal();
          onGenerated();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    },
  });
}

function openEditDraftInvoiceModal(inv, onSaved) {
  const state = store.getState();
  const currency = state.settings.financial.currency || 'INR';

  const rowHtml = (item) => `
    <div class="admin-line-row" data-line-row>
      <input type="text" class="admin-input" data-item-desc value="${escapeHtml(item.description)}" required />
      <input type="number" class="admin-input tabular-nums" data-item-qty min="1" step="1" value="${escapeHtml(item.quantity)}" required />
      <input type="number" class="admin-input tabular-nums" data-item-price min="0" step="0.01" value="${escapeHtml(item.unitPrice)}" required />
      <button type="button" class="admin-icon-btn" data-item-remove aria-label="Remove line item">&times;</button>
    </div>
  `;

  openModal({
    title: `Edit Draft Invoice ${inv.number}`,
    subtitle: `Quotation Reference: ${inv.quotationNumber || '—'}`,
    size: 'lg',
    bodyHtml: `
      <form id="inv-edit-form" class="admin-form-grid admin-form-grid--2" novalidate>
        <div class="admin-field">
          <label class="admin-label" for="inv-issue">Invoice Date</label>
          <input id="inv-issue" name="issueDate" type="date" class="admin-input admin-input-full" value="${escapeHtml(inv.issueDate)}" />
        </div>
        <div class="admin-field">
          <label class="admin-label" for="inv-due">Due Date</label>
          <input id="inv-due" name="dueDate" type="date" class="admin-input admin-input-full" value="${escapeHtml(inv.dueDate)}" />
        </div>

        <div class="admin-field admin-field--full">
          <div style="display:flex;align-items:center;justify-content:space-between;">
            <span class="admin-label">Items *</span>
            <button type="button" class="btn btn-secondary admin-btn-xs" id="inv-add-item">+ Add Item</button>
          </div>
          <div class="admin-line-items" id="inv-items-list">
            ${inv.items.map(rowHtml).join('')}
          </div>
        </div>

        <div class="admin-field">
          <label class="admin-label" for="inv-tax">Tax (%)</label>
          <input id="inv-tax" name="taxRate" type="number" min="0" max="100" step="0.1" class="admin-input admin-input-full" value="${escapeHtml(inv.taxRate)}" />
        </div>
        <div class="admin-field">
          <label class="admin-label" for="inv-discount">Discount (${escapeHtml(currency)})</label>
          <input id="inv-discount" name="discount" type="number" min="0" step="0.01" class="admin-input admin-input-full" value="${escapeHtml(inv.discount)}" />
        </div>

        <div class="admin-field admin-field--full">
          <div class="admin-totals-box" id="inv-totals-preview"></div>
        </div>

        <div class="admin-field admin-field--full">
          <label class="admin-label" for="inv-notes">Payment Notes</label>
          <textarea id="inv-notes" name="notes" class="admin-textarea admin-textarea-full">${escapeHtml(inv.notes || '')}</textarea>
        </div>

        <div class="admin-field admin-field--full">
          <label style="display:inline-flex;align-items:center;gap:0.5rem;font-size:var(--text-sm);cursor:pointer;">
            <input type="checkbox" name="sendNow" />
            <span>Mark invoice as Sent immediately on save</span>
          </label>
        </div>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn-secondary btn-sm" data-modal-cancel>Cancel</button>
      <button type="submit" form="inv-edit-form" class="btn btn-primary btn-sm">Save Invoice</button>
    `,
    onMount({ bodyEl, footerEl }) {
      footerEl.querySelector('[data-modal-cancel]').addEventListener('click', closeModal);
      const form = bodyEl.querySelector('#inv-edit-form');
      const list = bodyEl.querySelector('#inv-items-list');
      const preview = bodyEl.querySelector('#inv-totals-preview');

      const collect = () =>
        Array.from(list.querySelectorAll('[data-line-row]')).map((r) => ({
          description: r.querySelector('[data-item-desc]').value.trim(),
          quantity: Number(r.querySelector('[data-item-qty]').value || 0),
          unitPrice: Number(r.querySelector('[data-item-price]').value || 0),
        }));

      const refresh = () => {
        const taxRate = Number(form.querySelector('#inv-tax').value || 0);
        const discount = Number(form.querySelector('#inv-discount').value || 0);
        const t = computeDocumentTotals(collect(), taxRate, discount);
        preview.innerHTML = `
          <div class="admin-totals-row"><span>Subtotal</span><span class="tabular-nums">${escapeHtml(formatCurrency(t.subtotal, currency))}</span></div>
          <div class="admin-totals-row"><span>Discount</span><span class="tabular-nums">-${escapeHtml(formatCurrency(t.discount, currency))}</span></div>
          <div class="admin-totals-row"><span>Tax (${taxRate}%)</span><span class="tabular-nums">${escapeHtml(formatCurrency(t.taxAmount, currency))}</span></div>
          <div class="admin-totals-row admin-totals-row--grand"><span>Total Amount</span><span class="tabular-nums">${escapeHtml(formatCurrency(t.grandTotal, currency))}</span></div>
        `;
      };

      const bindRows = () => {
        list.querySelectorAll('[data-line-row]').forEach((row) => {
          row.querySelectorAll('input').forEach((inp) => inp.addEventListener('input', refresh));
          row.querySelector('[data-item-remove]').addEventListener('click', () => {
            if (list.querySelectorAll('[data-line-row]').length <= 1) {
              showToast('Invoice must contain at least one item.', 'error');
              return;
            }
            row.remove();
            refresh();
          });
        });
      };

      bindRows();
      refresh();
      form.querySelector('#inv-tax').addEventListener('input', refresh);
      form.querySelector('#inv-discount').addEventListener('input', refresh);

      bodyEl.querySelector('#inv-add-item').addEventListener('click', () => {
        list.insertAdjacentHTML('beforeend', rowHtml({ description: '', quantity: 1, unitPrice: 0 }));
        bindRows();
        refresh();
      });

      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(form);
        const items = collect().filter((i) => i.description && i.quantity > 0);
        if (items.length === 0) {
          showToast('Add at least one valid line item.', 'error');
          return;
        }
        try {
          store.updateDraftInvoice(inv.id, {
            issueDate: String(fd.get('issueDate') || ''),
            dueDate: String(fd.get('dueDate') || ''),
            items,
            taxRate: Number(fd.get('taxRate') || 0),
            discount: Number(fd.get('discount') || 0),
            notes: String(fd.get('notes') || ''),
            sendNow: form.querySelector('input[name="sendNow"]').checked,
          });
          showToast(`Saved invoice ${inv.number}.`);
          closeModal();
          onSaved();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    },
  });
}

function openInvoiceDetailModal(inv) {
  const state = store.getState();
  const currency = state.settings.financial.currency || 'INR';
  const biz = state.settings.business;
  const cust = state.customers.find((c) => c.id === inv.customerId);
  const proj = state.projects.find((p) => p.id === inv.projectId);

  openModal({
    title: `Invoice ${inv.number}`,
    subtitle: `${cust ? cust.company || cust.name : ''} · ${proj ? proj.name : ''}`,
    size: 'lg',
    bodyHtml: `
      <div class="admin-print-sheet" id="invoice-print-sheet">
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;gap:1rem;padding-bottom:1rem;border-bottom:1px solid var(--color-border);">
          <div>
            <p style="font-size:var(--text-lg);font-weight:700;">${escapeHtml(biz.name)}</p>
            <p class="admin-cell-sub">${escapeHtml(biz.email)} · ${escapeHtml(biz.phone)}</p>
            <p class="admin-cell-sub">${escapeHtml(biz.address)}</p>
          </div>
          <div style="text-align:right;">
            <p class="tabular-nums" style="font-size:var(--text-xl);font-weight:700;">${escapeHtml(inv.number)}</p>
            <div style="margin-top:4px;">${statusBadge(inv.status)}</div>
          </div>
        </div>

        <div class="admin-detail-grid" style="margin-block:1rem;">
          <div>
            <p class="admin-detail-label">Billed To</p>
            <p class="admin-detail-val">${escapeHtml(cust ? cust.company : '—')}</p>
            <p class="admin-cell-sub">${escapeHtml(cust ? cust.name : '')} · ${escapeHtml(cust ? cust.email : '')}</p>
            <p class="admin-cell-sub">${escapeHtml(cust ? cust.address : '')}</p>
          </div>
          <div>
            <p class="admin-detail-label">Invoice Metadata</p>
            <p class="admin-detail-val tabular-nums">Issued: ${formatDate(inv.issueDate)} · Due: ${formatDate(inv.dueDate)}</p>
            <p class="admin-cell-sub">Project: ${escapeHtml(proj ? proj.name : '—')}</p>
            <p class="admin-cell-sub">Quotation Ref: ${escapeHtml(inv.quotationNumber || '—')}</p>
          </div>
        </div>

        <div class="admin-table-wrap" style="border:1px solid var(--color-border);border-radius:var(--radius-md);background:var(--color-surface);">
          <table class="admin-table" style="min-width:440px;">
            <thead>
              <tr>
                <th>Item</th>
                <th class="col-right">Qty</th>
                <th class="col-right">Unit Price</th>
                <th class="col-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              ${inv.items
                .map(
                  (it) => `
                <tr>
                  <td>${escapeHtml(it.description)}</td>
                  <td class="col-right tabular-nums">${it.quantity}</td>
                  <td class="col-right tabular-nums">${escapeHtml(formatCurrency(it.unitPrice, currency))}</td>
                  <td class="col-right tabular-nums"><strong>${escapeHtml(formatCurrency(it.quantity * it.unitPrice, currency))}</strong></td>
                </tr>
              `
                )
                .join('')}
            </tbody>
          </table>
        </div>

        <div class="admin-totals-box">
          <div class="admin-totals-row"><span>Subtotal</span><span class="tabular-nums">${escapeHtml(formatCurrency(inv.subtotal, currency))}</span></div>
          <div class="admin-totals-row"><span>Discount</span><span class="tabular-nums">-${escapeHtml(formatCurrency(inv.discount, currency))}</span></div>
          <div class="admin-totals-row"><span>Tax (${inv.taxRate}%)</span><span class="tabular-nums">${escapeHtml(formatCurrency(inv.taxAmount, currency))}</span></div>
          <div class="admin-totals-row"><span>Amount Paid</span><span class="tabular-nums">${escapeHtml(formatCurrency(inv.amountPaid, currency))}</span></div>
          <div class="admin-totals-row admin-totals-row--grand"><span>Outstanding Balance</span><span class="tabular-nums">${escapeHtml(formatCurrency(inv.outstandingBalance, currency))}</span></div>
        </div>

        ${inv.notes ? `<p style="margin-top:1rem;font-size:var(--text-xs);color:var(--color-text-secondary);"><strong>Notes:</strong> ${escapeHtml(inv.notes)}</p>` : ''}
      </div>
    `,
    footerHtml: `
      <button type="button" class="btn btn-secondary btn-sm" id="inv-download-btn">Download Invoice</button>
      <button type="button" class="btn btn-secondary btn-sm" id="inv-print-btn">Print Invoice</button>
      <button type="button" class="btn btn-primary btn-sm" data-detail-close>Close</button>
    `,
    onMount({ footerEl }) {
      footerEl.querySelector('[data-detail-close]').addEventListener('click', closeModal);
      footerEl.querySelector('#inv-print-btn').addEventListener('click', () => window.print());
      footerEl.querySelector('#inv-download-btn').addEventListener('click', () => {
        exportCsv(
          `${inv.number}.csv`,
          ['Invoice #', 'Customer', 'Project', 'Quotation Ref', 'Issue Date', 'Due Date', 'Item', 'Qty', 'Unit Price', 'Total', 'Paid', 'Balance', 'Status'],
          inv.items.map((it) => [
            inv.number,
            cust?.company || '',
            proj?.name || '',
            inv.quotationNumber || '',
            inv.issueDate,
            inv.dueDate,
            it.description,
            it.quantity,
            it.unitPrice,
            inv.totalAmount.toFixed(2),
            inv.amountPaid.toFixed(2),
            inv.outstandingBalance.toFixed(2),
            inv.status,
          ])
        );
        showToast(`Downloaded ${inv.number}.csv.`);
      });
    },
  });
}

export function renderInvoicesView(root) {
  const state = store.getState();
  const currency = state.settings.financial.currency || 'INR';
  const customerMap = Object.fromEntries(state.customers.map((c) => [c.id, c]));
  const projectMap = Object.fromEntries(state.projects.map((p) => [p.id, p]));

  const qSearch = viewState.search.trim().toLowerCase();
  let filtered = state.invoices.filter((inv) => {
    const cust = customerMap[inv.customerId];
    const proj = projectMap[inv.projectId];
    const matchesSearch =
      !qSearch ||
      inv.number.toLowerCase().includes(qSearch) ||
      String(inv.quotationNumber || '').toLowerCase().includes(qSearch) ||
      (cust && cust.company.toLowerCase().includes(qSearch)) ||
      (proj && proj.name.toLowerCase().includes(qSearch));
    if (!matchesSearch) return false;
    if (viewState.status !== 'all' && inv.status !== viewState.status) return false;
    return true;
  });

  filtered = sortItems(filtered, viewState.sortKey, viewState.sortDir, {
    customer: (i) => customerMap[i.customerId]?.company || '',
  });

  const paged = paginateItems(filtered, viewState.page, 6);
  viewState.page = paged.page;

  const sortArrow = (key) =>
    viewState.sortKey === key ? (viewState.sortDir === 'asc' ? '↑' : '↓') : '';

  root.innerHTML = `
    <div class="admin-section-bar">
      <div class="admin-actions-row">
        <span class="admin-badge admin-badge--success tabular-nums">${state.invoices.filter((i) => i.status === 'Paid').length} Paid</span>
        <span class="admin-badge admin-badge--danger tabular-nums">${state.invoices.filter((i) => i.status === 'Overdue').length} Overdue</span>
        <span class="admin-badge admin-badge--warning tabular-nums">${state.invoices.filter((i) => i.status === 'Partially Paid').length} Partial</span>
      </div>
      <div class="admin-actions-row">
        <button type="button" class="btn btn-secondary btn-sm" id="inv-export-btn">Export CSV</button>
        <button type="button" class="btn btn-primary btn-sm" id="inv-create-btn">+ Create from Approved Quote</button>
      </div>
    </div>

    <section class="admin-card">
      <div class="admin-toolbar">
        <div class="admin-filters">
          <input
            type="search"
            id="inv-search-input"
            class="admin-input"
            style="min-width:200px;flex:1;max-width:300px;"
            placeholder="Search invoice #, quote #, customer..."
            value="${escapeHtml(viewState.search)}"
            aria-label="Search invoices"
          />
          <select id="inv-status-filter" class="admin-select" aria-label="Filter by invoice status">
            <option value="all" ${viewState.status === 'all' ? 'selected' : ''}>All Statuses</option>
            ${['Draft', 'Sent', 'Partially Paid', 'Paid', 'Overdue']
              .map((st) => `<option value="${st}" ${viewState.status === st ? 'selected' : ''}>${st}</option>`)
              .join('')}
          </select>
        </div>
      </div>

      <div class="admin-table-wrap">
        <table class="admin-table">
          <thead>
            <tr>
              <th><button type="button" class="admin-sort-btn" data-sort="number">Invoice # ${sortArrow('number')}</button></th>
              <th><button type="button" class="admin-sort-btn" data-sort="customer">Customer / Project ${sortArrow('customer')}</button></th>
              <th><button type="button" class="admin-sort-btn" data-sort="dueDate">Dates ${sortArrow('dueDate')}</button></th>
              <th class="col-right"><button type="button" class="admin-sort-btn" data-sort="totalAmount">Total ${sortArrow('totalAmount')}</button></th>
              <th class="col-right">Paid / Balance</th>
              <th><button type="button" class="admin-sort-btn" data-sort="status">Status ${sortArrow('status')}</button></th>
              <th class="col-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            ${
              paged.items.length === 0
                ? `<tr><td colspan="7"><div class="admin-empty"><p class="admin-empty-title">No invoices found</p><p class="admin-empty-desc">Generate an invoice from an approved quotation or clear filters.</p></div></td></tr>`
                : paged.items
                    .map((inv) => {
                      const cust = customerMap[inv.customerId];
                      const proj = projectMap[inv.projectId];
                      return `
                        <tr>
                          <td>
                            <span class="admin-cell-primary tabular-nums">${escapeHtml(inv.number)}</span>
                            <span class="admin-cell-sub">Ref: ${escapeHtml(inv.quotationNumber || '—')}</span>
                          </td>
                          <td>
                            <span class="admin-cell-primary">${escapeHtml(cust ? cust.company || cust.name : '—')}</span>
                            <span class="admin-cell-sub">${escapeHtml(proj ? proj.name : '—')}</span>
                          </td>
                          <td class="tabular-nums">
                            <span>Issued ${formatDate(inv.issueDate)}</span>
                            <span class="admin-cell-sub">Due ${formatDate(inv.dueDate)}</span>
                          </td>
                          <td class="col-right tabular-nums"><strong>${escapeHtml(formatCurrency(inv.totalAmount, currency))}</strong></td>
                          <td class="col-right tabular-nums">
                            <span>Paid: ${escapeHtml(formatCurrency(inv.amountPaid, currency))}</span>
                            <span class="admin-cell-sub">Bal: ${escapeHtml(formatCurrency(inv.outstandingBalance, currency))}</span>
                          </td>
                          <td>${statusBadge(inv.status)}</td>
                          <td class="col-right">
                            <div class="admin-row-actions" style="flex-wrap:wrap;justify-content:flex-end;">
                              <button type="button" class="btn btn-secondary admin-btn-xs" data-inv-view="${escapeHtml(inv.id)}">View / Print</button>
                              ${inv.status === 'Draft' ? `<button type="button" class="btn btn-secondary admin-btn-xs" data-inv-edit="${escapeHtml(inv.id)}">Edit Draft</button>` : ''}
                              ${inv.status === 'Draft' ? `<button type="button" class="btn btn-primary admin-btn-xs" data-inv-send="${escapeHtml(inv.id)}">Send</button>` : ''}
                              ${inv.status !== 'Draft' && inv.status !== 'Paid' ? `<button type="button" class="btn btn-secondary admin-btn-xs" data-inv-remind="${escapeHtml(inv.id)}">Remind</button>` : ''}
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

  root.querySelector('#inv-create-btn').addEventListener('click', () => {
    openGenerateFromQuoteModal(() => renderInvoicesView(root));
  });

  root.querySelector('#inv-export-btn').addEventListener('click', () => {
    exportCsv(
      'fsp-invoices.csv',
      ['Invoice #', 'Customer', 'Project', 'Quotation Ref', 'Issue Date', 'Due Date', 'Total', 'Paid', 'Balance', 'Status'],
      filtered.map((inv) => [
        inv.number,
        customerMap[inv.customerId]?.company || '',
        projectMap[inv.projectId]?.name || '',
        inv.quotationNumber || '',
        inv.issueDate,
        inv.dueDate,
        inv.totalAmount.toFixed(2),
        inv.amountPaid.toFixed(2),
        inv.outstandingBalance.toFixed(2),
        inv.status,
      ])
    );
    showToast('Exported invoices CSV.');
  });

  const searchInput = root.querySelector('#inv-search-input');
  searchInput.addEventListener('input', (e) => {
    viewState.search = e.target.value;
    viewState.page = 1;
    renderInvoicesView(root);
    const nextInput = root.querySelector('#inv-search-input');
    if (nextInput) {
      nextInput.focus();
      nextInput.setSelectionRange(nextInput.value.length, nextInput.value.length);
    }
  });

  root.querySelector('#inv-status-filter').addEventListener('change', (e) => {
    viewState.status = e.target.value;
    viewState.page = 1;
    renderInvoicesView(root);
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
      renderInvoicesView(root);
    });
  });

  root.querySelectorAll('[data-inv-view]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const inv = state.invoices.find((i) => i.id === btn.getAttribute('data-inv-view'));
      if (inv) openInvoiceDetailModal(inv);
    });
  });

  root.querySelectorAll('[data-inv-edit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const inv = state.invoices.find((i) => i.id === btn.getAttribute('data-inv-edit'));
      if (inv) openEditDraftInvoiceModal(inv, () => renderInvoicesView(root));
    });
  });

  root.querySelectorAll('[data-inv-send]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-inv-send');
      store.sendInvoice(id);
      showToast('Invoice marked as Sent.');
      renderInvoicesView(root);
    });
  });

  root.querySelectorAll('[data-inv-remind]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-inv-remind');
      store.sendInvoiceReminder(id);
      showToast('Payment reminder logged.', 'info');
    });
  });

  bindPagination(root, paged.page, (nextPage) => {
    viewState.page = nextPage;
    renderInvoicesView(root);
  });
}
