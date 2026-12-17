/**
 * Shared UI helpers for FSP Admin: HTML escaping, formatting, modals,
 * confirmations, toast notifications, sorting, pagination, and CSV export.
 */

const ENTITY_MAP = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export function escapeHtml(value) {
  if (value === null || value === undefined) return '';
  return String(value).replace(/[&<>"']/g, (ch) => ENTITY_MAP[ch]);
}

export function formatCurrency(amount, currency = 'INR') {
  const num = Number(amount || 0);
  try {
    const locale = currency === 'INR' ? 'en-IN' : 'en-US';
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(num);
  } catch {
    return `${currency} ${num.toFixed(2)}`;
  }
}

export function formatDate(iso) {
  if (!iso) return '—';
  const d = new Date(`${String(iso).slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return escapeHtml(iso);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function formatRelativeTime(iso) {
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return '';
  const diffMins = Math.max(0, Math.round((Date.now() - ts) / 60000));
  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  const diffHours = Math.round(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.round(diffHours / 24);
  return `${diffDays}d ago`;
}

export function statusBadge(status) {
  const map = {
    Active: 'success',
    Completed: 'accent',
    Paused: 'warning',
    Paid: 'success',
    Approved: 'success',
    Sent: 'accent',
    'Partially Paid': 'warning',
    Draft: 'neutral',
    Overdue: 'danger',
    Rejected: 'danger',
    Expired: 'neutral',
    Suspended: 'danger',
    Billable: 'success',
    'Non-billable': 'neutral',
  };
  const tone = map[status] || 'neutral';
  return `<span class="admin-badge admin-badge--${tone}">${escapeHtml(status)}</span>`;
}

export function showToast(message, type = 'success') {
  const stack = document.getElementById('admin-toast-stack');
  if (!stack) return;

  const toast = document.createElement('div');
  toast.className = `admin-toast admin-toast--${type}`;
  toast.setAttribute('role', 'status');
  toast.innerHTML = `
    <div style="display:flex;align-items:flex-start;gap:0.625rem;">
      <span class="admin-toast-dot" aria-hidden="true"></span>
      <span>${escapeHtml(message)}</span>
    </div>
    <button type="button" class="admin-icon-btn" style="width:24px;height:24px;border:0;" aria-label="Dismiss notification">&times;</button>
  `;

  const remove = () => {
    if (toast.parentNode) toast.parentNode.removeChild(toast);
  };

  toast.querySelector('button').addEventListener('click', remove);
  stack.appendChild(toast);
  window.setTimeout(remove, 4200);
}

let activeModalCleanup = null;
let lastFocusedBeforeModal = null;

export function closeModal() {
  const modal = document.getElementById('admin-modal');
  const backdrop = document.getElementById('admin-modal-backdrop');
  if (!modal || !backdrop) return;

  modal.hidden = true;
  backdrop.hidden = true;
  modal.classList.remove('admin-modal--lg');
  document.body.style.overflow = '';

  if (typeof activeModalCleanup === 'function') {
    activeModalCleanup();
    activeModalCleanup = null;
  }

  if (lastFocusedBeforeModal && typeof lastFocusedBeforeModal.focus === 'function') {
    lastFocusedBeforeModal.focus();
    lastFocusedBeforeModal = null;
  }
}

export function openModal({ title, subtitle = '', bodyHtml, footerHtml = '', size = 'md', onMount }) {
  const modal = document.getElementById('admin-modal');
  const backdrop = document.getElementById('admin-modal-backdrop');
  const titleEl = document.getElementById('admin-modal-title');
  const subtitleEl = document.getElementById('admin-modal-subtitle');
  const bodyEl = document.getElementById('admin-modal-body');
  const footerEl = document.getElementById('admin-modal-footer');
  const closeBtn = document.getElementById('admin-modal-close');

  if (!modal || !backdrop || !titleEl || !bodyEl || !footerEl) return;

  if (typeof activeModalCleanup === 'function') {
    activeModalCleanup();
  }

  lastFocusedBeforeModal = document.activeElement;
  titleEl.textContent = title;
  if (subtitle) {
    subtitleEl.textContent = subtitle;
    subtitleEl.hidden = false;
  } else {
    subtitleEl.textContent = '';
    subtitleEl.hidden = true;
  }

  bodyEl.innerHTML = bodyHtml;
  if (footerHtml) {
    footerEl.innerHTML = footerHtml;
    footerEl.hidden = false;
  } else {
    footerEl.innerHTML = '';
    footerEl.hidden = true;
  }

  modal.classList.toggle('admin-modal--lg', size === 'lg');
  modal.hidden = false;
  backdrop.hidden = false;
  document.body.style.overflow = 'hidden';

  const onKeyDown = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      closeModal();
    }
  };
  const onBackdropClick = () => closeModal();
  const onCloseClick = () => closeModal();

  document.addEventListener('keydown', onKeyDown);
  backdrop.addEventListener('click', onBackdropClick);
  closeBtn.addEventListener('click', onCloseClick);

  activeModalCleanup = () => {
    document.removeEventListener('keydown', onKeyDown);
    backdrop.removeEventListener('click', onBackdropClick);
    closeBtn.removeEventListener('click', onCloseClick);
  };

  if (typeof onMount === 'function') {
    onMount({ modal, bodyEl, footerEl, close: closeModal });
  }

  const firstInput = bodyEl.querySelector('input, select, textarea, button');
  if (firstInput) {
    firstInput.focus();
  } else {
    closeBtn.focus();
  }
}

export function confirmDialog({
  title,
  message,
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  danger = false,
}) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (val) => {
      if (settled) return;
      settled = true;
      closeModal();
      resolve(val);
    };

    openModal({
      title,
      bodyHtml: `<p style="font-size:var(--text-sm);color:var(--color-text-secondary);line-height:1.6;">${escapeHtml(message)}</p>`,
      footerHtml: `
        <button type="button" class="btn btn-secondary btn-sm" data-confirm-cancel>${escapeHtml(cancelText)}</button>
        <button type="button" class="btn ${danger ? 'admin-btn-danger' : 'btn-primary'} btn-sm" data-confirm-ok>${escapeHtml(confirmText)}</button>
      `,
      onMount({ footerEl }) {
        footerEl.querySelector('[data-confirm-cancel]').addEventListener('click', () => finish(false));
        footerEl.querySelector('[data-confirm-ok]').addEventListener('click', () => finish(true));
        const backdrop = document.getElementById('admin-modal-backdrop');
        const closeBtn = document.getElementById('admin-modal-close');
        backdrop.addEventListener('click', () => finish(false), { once: true });
        closeBtn.addEventListener('click', () => finish(false), { once: true });
      },
    });
  });
}

export function exportCsv(filename, headers, rows) {
  const escapeCell = (val) => {
    const str = val === null || val === undefined ? '' : String(val);
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const lines = [headers.map(escapeCell).join(',')];
  rows.forEach((row) => lines.push(row.map(escapeCell).join(',')));

  const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function sortItems(items, key, dir = 'asc', getters = {}) {
  if (!key) return items;
  const getter = getters[key] || ((row) => row[key]);
  const factor = dir === 'desc' ? -1 : 1;

  return [...items].sort((a, b) => {
    const va = getter(a);
    const vb = getter(b);
    if (typeof va === 'number' && typeof vb === 'number') {
      return (va - vb) * factor;
    }
    return String(va ?? '').localeCompare(String(vb ?? ''), undefined, { numeric: true }) * factor;
  });
}

export function paginateItems(items, page = 1, pageSize = 6) {
  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const currentPage = Math.max(1, Math.min(page, totalPages));
  const start = (currentPage - 1) * pageSize;
  const slice = items.slice(start, start + pageSize);

  return {
    items: slice,
    page: currentPage,
    pageSize,
    totalItems,
    totalPages,
    startIndex: totalItems === 0 ? 0 : start + 1,
    endIndex: Math.min(totalItems, start + pageSize),
  };
}

export function renderPaginationHtml(meta) {
  return `
    <div class="admin-pagination">
      <span>Showing <strong class="tabular-nums">${meta.startIndex}–${meta.endIndex}</strong> of <strong class="tabular-nums">${meta.totalItems}</strong></span>
      <div class="admin-pagination-controls">
        <button type="button" class="btn btn-secondary admin-btn-xs" data-page-nav="prev" ${meta.page <= 1 ? 'disabled' : ''}>Prev</button>
        <span class="tabular-nums">Page ${meta.page} of ${meta.totalPages}</span>
        <button type="button" class="btn btn-secondary admin-btn-xs" data-page-nav="next" ${meta.page >= meta.totalPages ? 'disabled' : ''}>Next</button>
      </div>
    </div>
  `;
}

export function bindPagination(container, currentPage, onPageChange) {
  const prevBtn = container.querySelector('[data-page-nav="prev"]');
  const nextBtn = container.querySelector('[data-page-nav="next"]');
  if (prevBtn) prevBtn.addEventListener('click', () => onPageChange(currentPage - 1));
  if (nextBtn) nextBtn.addEventListener('click', () => onPageChange(currentPage + 1));
}
