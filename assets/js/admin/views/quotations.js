/**
 * PAGE 5 – Quotation Management
 */

import { computeDocumentTotals, store } from '../store.js';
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
  status: 'all',
  sortKey: 'issueDate',
  sortDir: 'desc',
  page: 1,
};

function renderLineItemRow(item = { description: '', quantity: 1, unitPrice: 0 }) {
  return `
    <div class="admin-line-row" data-line-row>
      <input type="text" class="admin-input" data-item-desc placeholder="Item description *" value="${escapeHtml(item.description)}" required />
      <input type="number" class="admin-input tabular-nums" data-item-qty min="1" step="1" placeholder="Qty" value="${escapeHtml(item.quantity)}" required />
      <input type="number" class="admin-input tabular-nums" data-item-price min="0" step="0.01" placeholder="Price" value="${escapeHtml(item.unitPrice)}" required />
      <button type="button" class="admin-icon-btn" data-item-remove title="Remove line item" aria-label="Remove line item">&times;</button>
    </div>
  `;
}

function openQuotationFormModal(existing = null, onSaved) {
  const state = store.getState();
  const isEdit = Boolean(existing);
  const currency = state.settings.financial.currency || 'USD';

  if (state.customers.length === 0 || state.projects.length === 0) {
    showToast('Create at least one customer and project before creating a quotation.', 'error');
    return;
  }

  const today = new Date().toISOString().slice(0, 10);
  const validDefault = new Date(Date.now() + 1000 * 60 * 60 * 24 * 30).toISOString().slice(0, 10);
  const defaultTax = state.settings.financial.taxRate ?? 10;

  const selectedCustomerId = existing?.customerId || state.projects[0].customerId;
  const items = existing?.items?.length
    ? existing.items
    : [{ description: 'Design & Development Milestone', quantity: 1, unitPrice: 1500 }];

  openModal({
    title: isEdit ? `Edit Quotation ${existing.number}` : 'Create Quotation',
    subtitle: isEdit
      ? 'Revise scope, line items, taxes, or dates.'
      : 'Quotation number will be generated automatically.',
    size: 'lg',
    bodyHtml: `
      <form id="quotation-form" class="admin-form-grid admin-form-grid--2" novalidate>
        <div class="admin-field">
          <label class="admin-label" for="quo-customer">Customer *</label>
          <select id="quo-customer" name="customerId" class="admin-select admin-select-full">
            ${state.customers
              .map(
                (c) =>
                  `<option value="${escapeHtml(c.id)}" ${selectedCustomerId === c.id ? 'selected' : ''}>${escapeHtml(c.company)} (${escapeHtml(c.name)})</option>`
              )
              .join('')}
          </select>
        </div>
        <div class="admin-field">
          <label class="admin-label" for="quo-project">Project *</label>
          <select id="quo-project" name="projectId" class="admin-select admin-select-full">
            ${state.projects
              .map(
                (p) =>
                  `<option value="${escapeHtml(p.id)}" ${existing?.projectId === p.id ? 'selected' : ''}>${escapeHtml(p.name)}</option>`
              )
              .join('')}
          </select>
        </div>
        <div class="admin-field">
          <label class="admin-label" for="quo-issue">Issue Date *</label>
          <input id="quo-issue" name="issueDate" type="date" class="admin-input admin-input-full" required value="${escapeHtml(existing?.issueDate || today)}" />
        </div>
        <div class="admin-field">
          <label class="admin-label" for="quo-valid">Valid Until *</label>
          <input id="quo-valid" name="validUntil" type="date" class="admin-input admin-input-full" required value="${escapeHtml(existing?.validUntil || validDefault)}" />
        </div>

        <div class="admin-field admin-field--full">
          <div style="display:flex;align-items:center;justify-content:space-between;">
            <span class="admin-label">Line Items *</span>
            <button type="button" class="btn btn-secondary admin-btn-xs" id="quo-add-item">+ Add Item</button>
          </div>
          <div class="admin-line-items" id="quo-items-list">
            ${items.map((item) => renderLineItemRow(item)).join('')}
          </div>
        </div>

        <div class="admin-field">
          <label class="admin-label" for="quo-tax">Tax (%)</label>
          <input id="quo-tax" name="taxRate" type="number" min="0" max="100" step="0.1" class="admin-input admin-input-full" value="${escapeHtml(existing?.taxRate ?? defaultTax)}" />
        </div>
        <div class="admin-field">
          <label class="admin-label" for="quo-discount">Discount (${escapeHtml(currency)})</label>
          <input id="quo-discount" name="discount" type="number" min="0" step="0.01" class="admin-input admin-input-full" value="${escapeHtml(existing?.discount ?? 0)}" />
        </div>

        <div class="admin-field admin-field--full">
          <div class="admin-totals-box" id="quo-totals-preview"></div>
        </div>

        <div class="admin-field admin-field--full">
          <label class="admin-label" for="quo-notes">Notes &amp; Terms</label>
          <textarea id="quo-notes" name="notes" class="admin-textarea admin-textarea-full" placeholder="Payment schedule, revision policy, or scope notes...">${escapeHtml(existing?.notes || '')}</textarea>
        </div>
        <p id="quotation-form-error" class="admin-field-error admin-field--full" hidden></p>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn-secondary btn-sm" data-modal-cancel>Cancel</button>
      <button type="submit" form="quotation-form" class="btn btn-primary btn-sm">${isEdit ? 'Save Quotation' : 'Create Quotation'}</button>
    `,
    onMount({ bodyEl, footerEl }) {
      footerEl.querySelector('[data-modal-cancel]').addEventListener('click', closeModal);
      const form = bodyEl.querySelector('#quotation-form');
      const itemsList = bodyEl.querySelector('#quo-items-list');
      const totalsBox = bodyEl.querySelector('#quo-totals-preview');
      const errEl = bodyEl.querySelector('#quotation-form-error');
      const customerSelect = bodyEl.querySelector('#quo-customer');
      const projectSelect = bodyEl.querySelector('#quo-project');

      const syncProjectsForCustomer = () => {
        const cid = customerSelect.value;
        const matching = state.projects.filter((p) => p.customerId === cid);
        const list = matching.length > 0 ? matching : state.projects;
        const currentProj = projectSelect.value;
        projectSelect.innerHTML = list
          .map(
            (p) =>
              `<option value="${escapeHtml(p.id)}" ${p.id === currentProj ? 'selected' : ''}>${escapeHtml(p.name)}</option>`
          )
          .join('');
      };

      if (!isEdit) syncProjectsForCustomer();
      customerSelect.addEventListener('change', syncProjectsForCustomer);

      const collectItems = () =>
        Array.from(itemsList.querySelectorAll('[data-line-row]')).map((row) => ({
          description: row.querySelector('[data-item-desc]').value.trim(),
          quantity: Number(row.querySelector('[data-item-qty]').value || 0),
          unitPrice: Number(row.querySelector('[data-item-price]').value || 0),
        }));

      const refreshTotals = () => {
        const taxRate = Number(form.querySelector('#quo-tax').value || 0);
        const discount = Number(form.querySelector('#quo-discount').value || 0);
        const t = computeDocumentTotals(collectItems(), taxRate, discount);
        totalsBox.innerHTML = `
          <div class="admin-totals-row"><span>Subtotal</span><span class="tabular-nums">${escapeHtml(formatCurrency(t.subtotal, currency))}</span></div>
          <div class="admin-totals-row"><span>Discount</span><span class="tabular-nums">-${escapeHtml(formatCurrency(t.discount, currency))}</span></div>
          <div class="admin-totals-row"><span>Tax (${taxRate}%)</span><span class="tabular-nums">${escapeHtml(formatCurrency(t.taxAmount, currency))}</span></div>
          <div class="admin-totals-row admin-totals-row--grand"><span>Grand Total</span><span class="tabular-nums">${escapeHtml(formatCurrency(t.grandTotal, currency))}</span></div>
        `;
      };

      const bindItemRowEvents = () => {
        itemsList.querySelectorAll('[data-line-row]').forEach((row) => {
          row.querySelectorAll('input').forEach((inp) => inp.addEventListener('input', refreshTotals));
          row.querySelector('[data-item-remove]').addEventListener('click', () => {
            if (itemsList.querySelectorAll('[data-line-row]').length <= 1) {
              showToast('At least one line item is required.', 'error');
              return;
            }
            row.remove();
            refreshTotals();
          });
        });
      };

      bindItemRowEvents();
      refreshTotals();
      form.querySelector('#quo-tax').addEventListener('input', refreshTotals);
      form.querySelector('#quo-discount').addEventListener('input', refreshTotals);

      bodyEl.querySelector('#quo-add-item').addEventListener('click', () => {
        itemsList.insertAdjacentHTML('beforeend', renderLineItemRow({ description: '', quantity: 1, unitPrice: 0 }));
        bindItemRowEvents();
        refreshTotals();
      });

      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(form);
        const parsedItems = collectItems().filter((it) => it.description && it.quantity > 0);
        if (parsedItems.length === 0) {
          errEl.textContent = 'Add at least one valid line item with description and quantity > 0.';
          errEl.hidden = false;
          return;
        }

        const payload = {
          customerId: String(fd.get('customerId') || ''),
          projectId: String(fd.get('projectId') || ''),
          issueDate: String(fd.get('issueDate') || ''),
          validUntil: String(fd.get('validUntil') || ''),
          items: parsedItems,
          taxRate: Number(fd.get('taxRate') || 0),
          discount: Number(fd.get('discount') || 0),
          notes: String(fd.get('notes') || ''),
        };

        try {
          if (isEdit) {
            store.updateQuotation(existing.id, payload);
            showToast(`Updated ${existing.number}.`);
          } else {
            const created = store.addQuotation(payload);
            showToast(`Created quotation ${created.number}.`);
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

function openQuotationDetailModal(q) {
  const state = store.getState();
  const currency = state.settings.financial.currency || 'USD';
  const cust = state.customers.find((c) => c.id === q.customerId);
  const proj = state.projects.find((p) => p.id === q.projectId);
  const totals = computeDocumentTotals(q.items, q.taxRate, q.discount);
  const linkedInv = q.convertedInvoiceId
    ? state.invoices.find((i) => i.id === q.convertedInvoiceId)
    : null;

  openModal({
    title: `Quotation ${q.number}`,
    subtitle: `${cust ? cust.company : 'Customer'} · ${proj ? proj.name : 'Project'}`,
    size: 'lg',
    bodyHtml: `
      <div class="admin-detail-grid" style="margin-bottom:1.25rem;">
        <div><p class="admin-detail-label">Status</p><div style="margin-top:4px;">${statusBadge(q.status)}</div></div>
        <div><p class="admin-detail-label">Linked Invoice</p><p class="admin-detail-val tabular-nums">${linkedInv ? escapeHtml(linkedInv.number) : 'Not converted'}</p></div>
        <div><p class="admin-detail-label">Issue Date</p><p class="admin-detail-val">${formatDate(q.issueDate)}</p></div>
        <div><p class="admin-detail-label">Valid Until</p><p class="admin-detail-val">${formatDate(q.validUntil)}</p></div>
      </div>

      <div class="admin-table-wrap" style="border:1px solid var(--color-border);border-radius:var(--radius-md);">
        <table class="admin-table" style="min-width:440px;">
          <thead>
            <tr>
              <th>Description</th>
              <th class="col-right">Qty</th>
              <th class="col-right">Unit Price</th>
              <th class="col-right">Line Total</th>
            </tr>
          </thead>
          <tbody>
            ${q.items
              .map(
                (item) => `
              <tr>
                <td>${escapeHtml(item.description)}</td>
                <td class="col-right tabular-nums">${item.quantity}</td>
                <td class="col-right tabular-nums">${escapeHtml(formatCurrency(item.unitPrice, currency))}</td>
                <td class="col-right tabular-nums"><strong>${escapeHtml(formatCurrency(item.quantity * item.unitPrice, currency))}</strong></td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
      </div>

      <div class="admin-totals-box">
        <div class="admin-totals-row"><span>Subtotal</span><span class="tabular-nums">${escapeHtml(formatCurrency(totals.subtotal, currency))}</span></div>
        <div class="admin-totals-row"><span>Discount</span><span class="tabular-nums">-${escapeHtml(formatCurrency(totals.discount, currency))}</span></div>
        <div class="admin-totals-row"><span>Tax (${q.taxRate}%)</span><span class="tabular-nums">${escapeHtml(formatCurrency(totals.taxAmount, currency))}</span></div>
        <div class="admin-totals-row admin-totals-row--grand"><span>Grand Total</span><span class="tabular-nums">${escapeHtml(formatCurrency(totals.grandTotal, currency))}</span></div>
      </div>

      ${q.notes ? `<p style="margin-top:1rem;font-size:var(--text-sm);color:var(--color-text-secondary);"><strong>Notes:</strong> ${escapeHtml(q.notes)}</p>` : ''}
    `,
    footerHtml: `<button type="button" class="btn btn-primary btn-sm" data-detail-close>Close</button>`,
    onMount({ footerEl }) {
      footerEl.querySelector('[data-detail-close]').addEventListener('click', closeModal);
    },
  });
}

export function renderQuotationsView(root) {
  const state = store.getState();
  const currency = state.settings.financial.currency || 'USD';
  const customerMap = Object.fromEntries(state.customers.map((c) => [c.id, c]));
  const projectMap = Object.fromEntries(state.projects.map((p) => [p.id, p]));
  const invoiceMap = Object.fromEntries(state.invoices.map((i) => [i.id, i]));

  const qSearch = viewState.search.trim().toLowerCase();
  let filtered = state.quotations.filter((q) => {
    const cust = customerMap[q.customerId];
    const proj = projectMap[q.projectId];
    const matchesSearch =
      !qSearch ||
      q.number.toLowerCase().includes(qSearch) ||
      (cust && cust.company.toLowerCase().includes(qSearch)) ||
      (proj && proj.name.toLowerCase().includes(qSearch));
    if (!matchesSearch) return false;
    if (viewState.status !== 'all' && q.status !== viewState.status) return false;
    return true;
  });

  filtered = sortItems(filtered, viewState.sortKey, viewState.sortDir, {
    customer: (q) => customerMap[q.customerId]?.company || '',
    total: (q) => computeDocumentTotals(q.items, q.taxRate, q.discount).grandTotal,
  });

  const paged = paginateItems(filtered, viewState.page, 6);
  viewState.page = paged.page;

  const sortArrow = (key) =>
    viewState.sortKey === key ? (viewState.sortDir === 'asc' ? '↑' : '↓') : '';

  root.innerHTML = `
    <div class="admin-section-bar">
      <div class="admin-actions-row">
        <span class="admin-badge admin-badge--success tabular-nums">${state.quotations.filter((q) => q.status === 'Approved').length} Approved</span>
        <span class="admin-badge admin-badge--accent tabular-nums">${state.quotations.filter((q) => q.status === 'Sent').length} Sent</span>
        <span class="admin-badge admin-badge--neutral tabular-nums">${state.quotations.filter((q) => q.status === 'Draft').length} Draft</span>
      </div>
      <div class="admin-actions-row">
        <button type="button" class="btn btn-secondary btn-sm" id="quo-export-btn">Export CSV</button>
        <button type="button" class="btn btn-primary btn-sm" id="quo-add-btn">+ Create Quotation</button>
      </div>
    </div>

    <section class="admin-card">
      <div class="admin-toolbar">
        <div class="admin-filters">
          <input
            type="search"
            id="quo-search-input"
            class="admin-input"
            style="min-width:200px;flex:1;max-width:300px;"
            placeholder="Search quotation #, customer, project..."
            value="${escapeHtml(viewState.search)}"
            aria-label="Search quotations"
          />
          <select id="quo-status-filter" class="admin-select" aria-label="Filter by status">
            <option value="all" ${viewState.status === 'all' ? 'selected' : ''}>All Statuses</option>
            ${['Draft', 'Sent', 'Approved', 'Rejected', 'Expired']
              .map((st) => `<option value="${st}" ${viewState.status === st ? 'selected' : ''}>${st}</option>`)
              .join('')}
          </select>
        </div>
      </div>

      <div class="admin-table-wrap">
        <table class="admin-table">
          <thead>
            <tr>
              <th><button type="button" class="admin-sort-btn" data-sort="number">Quotation ${sortArrow('number')}</button></th>
              <th><button type="button" class="admin-sort-btn" data-sort="customer">Customer / Project ${sortArrow('customer')}</button></th>
              <th><button type="button" class="admin-sort-btn" data-sort="issueDate">Dates ${sortArrow('issueDate')}</button></th>
              <th class="col-right"><button type="button" class="admin-sort-btn" data-sort="total">Grand Total ${sortArrow('total')}</button></th>
              <th><button type="button" class="admin-sort-btn" data-sort="status">Status ${sortArrow('status')}</button></th>
              <th class="col-right">Workflow Actions</th>
            </tr>
          </thead>
          <tbody>
            ${
              paged.items.length === 0
                ? `<tr><td colspan="6"><div class="admin-empty"><p class="admin-empty-title">No quotations found</p><p class="admin-empty-desc">Create a new quotation or adjust filters.</p></div></td></tr>`
                : paged.items
                    .map((q) => {
                      const cust = customerMap[q.customerId];
                      const proj = projectMap[q.projectId];
                      const totals = computeDocumentTotals(q.items, q.taxRate, q.discount);
                      const inv = q.convertedInvoiceId ? invoiceMap[q.convertedInvoiceId] : null;
                      const canEdit = !q.convertedInvoiceId && (q.status === 'Draft' || q.status === 'Sent');
                      const canSend = q.status === 'Draft';
                      const canDecide = !q.convertedInvoiceId && (q.status === 'Sent' || q.status === 'Draft');
                      const canRevise = !q.convertedInvoiceId && (q.status === 'Rejected' || q.status === 'Expired');
                      const canInvoice = q.status === 'Approved' && !q.convertedInvoiceId;

                      return `
                        <tr>
                          <td>
                            <span class="admin-cell-primary tabular-nums">${escapeHtml(q.number)}</span>
                            <span class="admin-cell-sub">${q.items.length} item(s)</span>
                          </td>
                          <td>
                            <span class="admin-cell-primary">${escapeHtml(cust ? cust.company : '—')}</span>
                            <span class="admin-cell-sub">${escapeHtml(proj ? proj.name : '—')}</span>
                          </td>
                          <td class="tabular-nums">
                            <span>Issued ${formatDate(q.issueDate)}</span>
                            <span class="admin-cell-sub">Valid until ${formatDate(q.validUntil)}</span>
                          </td>
                          <td class="col-right tabular-nums"><strong>${escapeHtml(formatCurrency(totals.grandTotal, currency))}</strong></td>
                          <td>
                            ${statusBadge(q.status)}
                            ${inv ? `<span class="admin-cell-sub tabular-nums">→ ${escapeHtml(inv.number)}</span>` : ''}
                          </td>
                          <td class="col-right">
                            <div class="admin-row-actions" style="flex-wrap:wrap;justify-content:flex-end;">
                              <button type="button" class="btn btn-secondary admin-btn-xs" data-quo-view="${escapeHtml(q.id)}">View</button>
                              ${canEdit ? `<button type="button" class="btn btn-secondary admin-btn-xs" data-quo-edit="${escapeHtml(q.id)}">Edit</button>` : ''}
                              ${canSend ? `<button type="button" class="btn btn-secondary admin-btn-xs" data-quo-status="${escapeHtml(q.id)}:Sent">Send</button>` : ''}
                              ${canDecide ? `<button type="button" class="btn btn-secondary admin-btn-xs" data-quo-status="${escapeHtml(q.id)}:Approved">Approve</button>` : ''}
                              ${canDecide ? `<button type="button" class="btn admin-btn-danger admin-btn-xs" data-quo-status="${escapeHtml(q.id)}:Rejected">Reject</button>` : ''}
                              ${canRevise ? `<button type="button" class="btn btn-secondary admin-btn-xs" data-quo-status="${escapeHtml(q.id)}:Draft">Revise</button>` : ''}
                              ${canInvoice ? `<button type="button" class="btn btn-primary admin-btn-xs" data-quo-invoice="${escapeHtml(q.id)}">Generate Invoice</button>` : ''}
                              ${inv ? `<a href="#invoices" class="btn btn-secondary admin-btn-xs">Invoiced</a>` : ''}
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

  root.querySelector('#quo-add-btn').addEventListener('click', () => {
    openQuotationFormModal(null, () => renderQuotationsView(root));
  });

  root.querySelector('#quo-export-btn').addEventListener('click', () => {
    exportCsv(
      'fsp-quotations.csv',
      ['Quotation #', 'Customer', 'Project', 'Issue Date', 'Valid Until', 'Grand Total', 'Status', 'Invoice'],
      filtered.map((q) => {
        const totals = computeDocumentTotals(q.items, q.taxRate, q.discount);
        return [
          q.number,
          customerMap[q.customerId]?.company || '',
          projectMap[q.projectId]?.name || '',
          q.issueDate,
          q.validUntil,
          totals.grandTotal.toFixed(2),
          q.status,
          invoiceMap[q.convertedInvoiceId]?.number || '',
        ];
      })
    );
    showToast('Exported quotations CSV.');
  });

  const searchInput = root.querySelector('#quo-search-input');
  searchInput.addEventListener('input', (e) => {
    viewState.search = e.target.value;
    viewState.page = 1;
    renderQuotationsView(root);
    const nextInput = root.querySelector('#quo-search-input');
    if (nextInput) {
      nextInput.focus();
      nextInput.setSelectionRange(nextInput.value.length, nextInput.value.length);
    }
  });

  root.querySelector('#quo-status-filter').addEventListener('change', (e) => {
    viewState.status = e.target.value;
    viewState.page = 1;
    renderQuotationsView(root);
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
      renderQuotationsView(root);
    });
  });

  root.querySelectorAll('[data-quo-view]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = state.quotations.find((q) => q.id === btn.getAttribute('data-quo-view'));
      if (target) openQuotationDetailModal(target);
    });
  });

  root.querySelectorAll('[data-quo-edit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = state.quotations.find((q) => q.id === btn.getAttribute('data-quo-edit'));
      if (target) openQuotationFormModal(target, () => renderQuotationsView(root));
    });
  });

  root.querySelectorAll('[data-quo-status]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const [id, nextStatus] = btn.getAttribute('data-quo-status').split(':');
      try {
        const updated = store.setQuotationStatus(id, nextStatus);
        showToast(`${updated.number} marked as ${nextStatus}.`);
        renderQuotationsView(root);
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });

  root.querySelectorAll('[data-quo-invoice]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-quo-invoice');
      const target = state.quotations.find((q) => q.id === id);
      if (!target) return;
      const ok = await confirmDialog({
        title: 'Generate Invoice',
        message: `Convert approved quotation ${target.number} into a new Draft invoice? Each quotation can generate only one invoice.`,
        confirmText: 'Generate Invoice',
      });
      if (!ok) return;
      try {
        const inv = store.generateInvoiceFromQuotation(id);
        showToast(`Generated invoice ${inv.number} from ${target.number}.`);
        renderQuotationsView(root);
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });

  bindPagination(root, paged.page, (nextPage) => {
    viewState.page = nextPage;
    renderQuotationsView(root);
  });
}
