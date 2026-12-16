/**
 * PAGE 9 – Workspace Settings
 */

import { store } from '../store.js';
import { confirmDialog, escapeHtml, showToast } from '../ui.js';

const ACCENT_PRESETS = [
  { label: 'FSP Indigo', hex: '#4F46E5' },
  { label: 'Royal Violet', hex: '#7C3AED' },
  { label: 'Cobalt Blue', hex: '#2563EB' },
  { label: 'Emerald', hex: '#059669' },
  { label: 'Crimson Rose', hex: '#E11D48' },
];

export function applyAdminAppearance(theme, accentColor) {
  if (theme === 'light' || theme === 'dark') {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem('fsp-theme', theme);
    } catch {
      // Ignore storage restrictions.
    }
    document.querySelectorAll('[data-theme-toggle]').forEach((btn) => {
      const isDark = theme === 'dark';
      btn.setAttribute('aria-pressed', String(isDark));
      btn.setAttribute('aria-label', isDark ? 'Switch to light mode' : 'Switch to dark mode');
    });
  }

  if (accentColor) {
    document.documentElement.style.setProperty('--color-accent', accentColor);
  }
}

export function renderSettingsView(root) {
  const state = store.getState();
  const { business, financial, appearance } = state.settings;
  const activeTheme = document.documentElement.getAttribute('data-theme') || appearance.theme || 'dark';
  const activeAccent = (appearance.accentColor || '#4F46E5').toUpperCase();

  root.innerHTML = `
    <div class="admin-settings-grid">
      <!-- Business Settings -->
      <section class="admin-card">
        <div class="admin-card-header">
          <div>
            <h2 class="admin-card-title">Business Settings</h2>
            <p class="admin-card-subtitle">Shown on generated invoices and PDF exports</p>
          </div>
        </div>
        <div class="admin-card-body">
          <form id="settings-business-form" class="admin-form-grid">
            <div class="admin-field">
              <label class="admin-label" for="set-biz-name">Business Name *</label>
              <input id="set-biz-name" name="name" type="text" class="admin-input admin-input-full" required value="${escapeHtml(business.name)}" />
            </div>
            <div class="admin-field">
              <label class="admin-label" for="set-biz-email">Business Email *</label>
              <input id="set-biz-email" name="email" type="email" class="admin-input admin-input-full" required value="${escapeHtml(business.email)}" />
            </div>
            <div class="admin-field">
              <label class="admin-label" for="set-biz-phone">Phone Number</label>
              <input id="set-biz-phone" name="phone" type="tel" class="admin-input admin-input-full" value="${escapeHtml(business.phone)}" />
            </div>
            <div class="admin-field">
              <label class="admin-label" for="set-biz-address">Business Address</label>
              <textarea id="set-biz-address" name="address" class="admin-textarea admin-textarea-full">${escapeHtml(business.address)}</textarea>
            </div>
            <div>
              <button type="submit" class="btn btn-primary btn-sm">Save Business Settings</button>
            </div>
          </form>
        </div>
      </section>

      <!-- Financial Settings -->
      <section class="admin-card">
        <div class="admin-card-header">
          <div>
            <h2 class="admin-card-title">Financial Settings</h2>
            <p class="admin-card-subtitle">Currency formatting, default tax &amp; document numbering</p>
          </div>
        </div>
        <div class="admin-card-body">
          <form id="settings-financial-form" class="admin-form-grid admin-form-grid--2">
            <div class="admin-field">
              <label class="admin-label" for="set-currency">Default Currency</label>
              <select id="set-currency" name="currency" class="admin-select admin-select-full">
                ${['USD', 'EUR', 'GBP', 'INR', 'CAD', 'AUD']
                  .map((c) => `<option value="${c}" ${financial.currency === c ? 'selected' : ''}>${c}</option>`)
                  .join('')}
              </select>
            </div>
            <div class="admin-field">
              <label class="admin-label" for="set-tax">Default Tax Percentage (%)</label>
              <input id="set-tax" name="taxRate" type="number" min="0" max="100" step="0.1" class="admin-input admin-input-full" value="${escapeHtml(financial.taxRate)}" />
            </div>
            <div class="admin-field">
              <label class="admin-label" for="set-inv-prefix">Invoice Number Prefix</label>
              <input id="set-inv-prefix" name="invoicePrefix" type="text" maxlength="10" class="admin-input admin-input-full" required value="${escapeHtml(financial.invoicePrefix)}" />
            </div>
            <div class="admin-field">
              <label class="admin-label" for="set-quo-prefix">Quotation Number Prefix</label>
              <input id="set-quo-prefix" name="quotationPrefix" type="text" maxlength="10" class="admin-input admin-input-full" required value="${escapeHtml(financial.quotationPrefix)}" />
            </div>
            <div class="admin-field--full">
              <button type="submit" class="btn btn-primary btn-sm">Save Financial Settings</button>
            </div>
          </form>
        </div>
      </section>

      <!-- Appearance -->
      <section class="admin-card">
        <div class="admin-card-header">
          <div>
            <h2 class="admin-card-title">Appearance</h2>
            <p class="admin-card-subtitle">Theme preference &amp; primary brand accent color</p>
          </div>
        </div>
        <div class="admin-card-body" style="display:flex;flex-direction:column;gap:1.25rem;">
          <div>
            <p class="admin-label" style="margin-bottom:0.5rem;">Color Theme</p>
            <div class="admin-actions-row">
              <button type="button" class="btn ${activeTheme === 'dark' ? 'btn-primary' : 'btn-secondary'} btn-sm" data-set-theme="dark">Dark Theme</button>
              <button type="button" class="btn ${activeTheme === 'light' ? 'btn-primary' : 'btn-secondary'} btn-sm" data-set-theme="light">Light Theme</button>
            </div>
          </div>

          <div>
            <p class="admin-label" style="margin-bottom:0.5rem;">Accent Color</p>
            <div class="admin-swatches">
              ${ACCENT_PRESETS.map(
                (p) => `
                  <button
                    type="button"
                    class="admin-swatch-btn ${activeAccent === p.hex.toUpperCase() ? 'is-selected' : ''}"
                    style="background-color:${p.hex};"
                    data-set-accent="${p.hex}"
                    title="${escapeHtml(p.label)} (${p.hex})"
                    aria-label="${escapeHtml(p.label)}"
                  ></button>
                `
              ).join('')}
              <input
                type="color"
                id="set-accent-picker"
                value="${escapeHtml(appearance.accentColor || '#4F46E5')}"
                aria-label="Custom accent color"
                style="width:36px;height:32px;padding:0;border:1px solid var(--color-border);border-radius:var(--radius-md);background:transparent;cursor:pointer;"
              />
            </div>
          </div>
        </div>
      </section>

      <!-- Data Management -->
      <section class="admin-card">
        <div class="admin-card-header">
          <div>
            <h2 class="admin-card-title">Data Management</h2>
            <p class="admin-card-subtitle">Backup or clear workspace data</p>
          </div>
        </div>
        <div class="admin-card-body" style="display:flex;flex-direction:column;gap:1rem;">
          <p class="admin-card-subtitle" style="line-height:1.6;">
            Records are synced with Supabase and cached locally in your browser. Export a full JSON snapshot or clear all workspace records.
          </p>
          <div class="admin-actions-row">
            <button type="button" class="btn btn-secondary btn-sm" id="set-export-json">Export All Data (JSON)</button>
            <button type="button" class="btn admin-btn-danger btn-sm" id="set-reset-demo">Clear All Data</button>
          </div>
        </div>
      </section>
    </div>
  `;

  root.querySelector('#settings-business-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const name = String(fd.get('name') || '').trim();
    const email = String(fd.get('email') || '').trim();
    if (!name || !email) {
      showToast('Business name and email are required.', 'error');
      return;
    }
    store.updateSettings({
      business: {
        name,
        email,
        phone: String(fd.get('phone') || '').trim(),
        address: String(fd.get('address') || '').trim(),
      },
    });
    showToast('Business settings saved.');
  });

  root.querySelector('#settings-financial-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const invoicePrefix = String(fd.get('invoicePrefix') || 'INV').trim().toUpperCase();
    const quotationPrefix = String(fd.get('quotationPrefix') || 'QUO').trim().toUpperCase();
    store.updateSettings({
      financial: {
        currency: String(fd.get('currency') || 'USD'),
        taxRate: Math.max(0, Number(fd.get('taxRate') || 0)),
        invoicePrefix: invoicePrefix || 'INV',
        quotationPrefix: quotationPrefix || 'QUO',
      },
    });
    showToast('Financial settings saved.');
  });

  root.querySelectorAll('[data-set-theme]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextTheme = btn.getAttribute('data-set-theme');
      applyAdminAppearance(nextTheme, null);
      store.updateSettings({ appearance: { theme: nextTheme } });
      showToast(`Switched to ${nextTheme} theme.`);
      renderSettingsView(root);
    });
  });

  root.querySelectorAll('[data-set-accent]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const hex = btn.getAttribute('data-set-accent');
      applyAdminAppearance(null, hex);
      store.updateSettings({ appearance: { accentColor: hex } });
      showToast('Accent color updated.');
      renderSettingsView(root);
    });
  });

  root.querySelector('#set-accent-picker').addEventListener('change', (e) => {
    const hex = e.target.value;
    applyAdminAppearance(null, hex);
    store.updateSettings({ appearance: { accentColor: hex } });
    showToast('Custom accent color applied.');
    renderSettingsView(root);
  });

  root.querySelector('#set-export-json').addEventListener('click', () => {
    const json = store.exportAllJson();
    const blob = new Blob([json], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fsp-admin-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('Exported JSON backup.');
  });

  root.querySelector('#set-reset-demo').addEventListener('click', async () => {
    const ok = await confirmDialog({
      title: 'Clear Workspace Data',
      message: 'Remove all customers, projects, time entries, quotations, invoices, payments, and settings from Supabase and local cache?',
      confirmText: 'Clear Everything',
      danger: true,
    });
    if (!ok) return;
    const fresh = store.resetDemoData();
    applyAdminAppearance(fresh.settings.appearance.theme, fresh.settings.appearance.accentColor);
    showToast('Workspace data cleared.');
    renderSettingsView(root);
  });
}
