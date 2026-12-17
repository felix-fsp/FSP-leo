/**
 * FSP Admin Data Store — Supabase Postgres Persistence + LocalStorage Cache + Business Rules
 */

import { isSupabaseConfigured, supabase } from '../supabaseClient.js';

const STORAGE_KEY = 'fsp-admin-data-v1';

const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

function isoDaysOffset(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function uid(prefix) {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function computeDocumentTotals(items = [], taxRate = 0, discount = 0) {
  const subtotal = round2(
    items.reduce((sum, item) => sum + Number(item.quantity || 0) * Number(item.unitPrice || 0), 0)
  );
  const safeDiscount = Math.max(0, Math.min(round2(discount), subtotal));
  const taxable = Math.max(0, round2(subtotal - safeDiscount));
  const taxAmount = round2(taxable * (Math.max(0, Number(taxRate || 0)) / 100));
  const grandTotal = round2(taxable + taxAmount);
  return { subtotal, discount: safeDiscount, taxAmount, grandTotal };
}

function buildDefaultSettings() {
  return {
    business: {
      name: 'FSP Freelance Operations',
      email: 'hello@fsp.example',
      phone: '9876547635',
      address: '',
    },
    financial: {
      currency: 'INR',
      taxRate: 10,
      invoicePrefix: 'INV',
      quotationPrefix: 'QUO',
    },
    appearance: {
      theme:
        typeof localStorage !== 'undefined' && localStorage.getItem('fsp-theme') === 'light'
          ? 'light'
          : 'dark',
      accentColor: '#4F46E5',
    },
  };
}

function buildEmptyState() {
  return {
    customers: [],
    projects: [],
    timeEntries: [],
    quotations: [],
    invoices: [],
    payments: [],
    users: [],
    settings: buildDefaultSettings(),
    activities: [],
  };
}

function reconcileState(state) {
  const today = new Date().toISOString().slice(0, 10);
  const paymentSums = {};

  state.payments.forEach((p) => {
    paymentSums[p.invoiceId] = round2((paymentSums[p.invoiceId] || 0) + Number(p.amount || 0));
  });

  state.invoices = state.invoices.map((inv) => {
    const totals = computeDocumentTotals(inv.items, inv.taxRate, inv.discount);
    const amountPaid = round2(paymentSums[inv.id] || 0);
    const outstandingBalance = Math.max(0, round2(totals.grandTotal - amountPaid));

    let nextStatus = inv.status;
    if (inv.status === 'Draft' && amountPaid === 0) {
      nextStatus = 'Draft';
    } else if (outstandingBalance <= 0.009) {
      nextStatus = 'Paid';
    } else if (inv.dueDate && inv.dueDate < today) {
      nextStatus = 'Overdue';
    } else if (amountPaid > 0) {
      nextStatus = 'Partially Paid';
    } else {
      nextStatus = 'Sent';
    }

    return {
      ...inv,
      subtotal: totals.subtotal,
      taxAmount: totals.taxAmount,
      totalAmount: totals.grandTotal,
      amountPaid,
      outstandingBalance,
      status: nextStatus,
    };
  });

  return state;
}

// Row mappers (JS <-> Postgres)
const toDbCustomer = (c) => ({
  id: c.id,
  name: c.name,
  email: c.email,
  company: c.company,
  phone: c.phone,
  address: c.address || '',
  created_at: c.createdAt,
});

const fromDbCustomer = (r) => ({
  id: r.id,
  name: r.name,
  email: r.email,
  company: r.company,
  phone: r.phone,
  address: r.address || '',
  createdAt: r.created_at,
});

const toDbProject = (p) => ({
  id: p.id,
  customer_id: p.customerId,
  name: p.name,
  description: p.description || '',
  start_date: p.startDate || null,
  deadline: p.deadline || null,
  hourly_rate: Number(p.hourlyRate || 0),
  budget: Number(p.budget || 0),
  status: p.status || 'Active',
});

const fromDbProject = (r) => ({
  id: r.id,
  customerId: r.customer_id,
  name: r.name,
  description: r.description || '',
  startDate: r.start_date || '',
  deadline: r.deadline || '',
  hourlyRate: Number(r.hourly_rate || 0),
  budget: Number(r.budget || 0),
  status: r.status || 'Active',
});

const toDbTime = (t) => ({
  id: t.id,
  project_id: t.projectId,
  customer_id: t.customerId,
  entry_date: t.date || new Date().toISOString().slice(0, 10),
  hours: Number(t.hours),
  description: t.description || '',
  billable: Boolean(t.billable),
});

const fromDbTime = (r) => ({
  id: r.id,
  projectId: r.project_id,
  customerId: r.customer_id,
  date: r.entry_date || '',
  hours: Number(r.hours),
  description: r.description || '',
  billable: Boolean(r.billable),
});

const toDbQuotation = (q) => ({
  id: q.id,
  number: q.number,
  customer_id: q.customerId,
  project_id: q.projectId,
  issue_date: q.issueDate || new Date().toISOString().slice(0, 10),
  valid_until: q.validUntil || null,
  items: q.items || [],
  tax_rate: Number(q.taxRate || 0),
  discount: Number(q.discount || 0),
  status: q.status,
  notes: q.notes || '',
  converted_invoice_id: q.convertedInvoiceId || null,
});

const fromDbQuotation = (r) => ({
  id: r.id,
  number: r.number,
  customerId: r.customer_id,
  projectId: r.project_id,
  issueDate: r.issue_date || '',
  validUntil: r.valid_until || '',
  items: Array.isArray(r.items) ? r.items : [],
  taxRate: Number(r.tax_rate || 0),
  discount: Number(r.discount || 0),
  status: r.status,
  notes: r.notes || '',
  convertedInvoiceId: r.converted_invoice_id || null,
});

const toDbInvoice = (i) => ({
  id: i.id,
  number: i.number,
  customer_id: i.customerId,
  project_id: i.projectId,
  quotation_id: i.quotationId || null,
  quotation_number: i.quotationNumber || '',
  issue_date: i.issueDate || new Date().toISOString().slice(0, 10),
  due_date: i.dueDate || null,
  items: i.items || [],
  tax_rate: Number(i.taxRate || 0),
  discount: Number(i.discount || 0),
  status: i.status,
  notes: i.notes || '',
});

const fromDbInvoice = (r) => ({
  id: r.id,
  number: r.number,
  customerId: r.customer_id,
  projectId: r.project_id,
  quotationId: r.quotation_id || null,
  quotationNumber: r.quotation_number || '',
  issueDate: r.issue_date || '',
  dueDate: r.due_date || '',
  items: Array.isArray(r.items) ? r.items : [],
  taxRate: Number(r.tax_rate || 0),
  discount: Number(r.discount || 0),
  status: r.status,
  notes: r.notes || '',
});

const toDbPayment = (p) => ({
  id: p.id,
  invoice_id: p.invoiceId,
  customer_id: p.customerId,
  payment_date: p.date,
  amount: Number(p.amount),
  method: p.method,
  reference: p.reference || '',
  notes: p.notes || '',
});

const fromDbPayment = (r) => ({
  id: r.id,
  invoiceId: r.invoice_id,
  customerId: r.customer_id,
  date: r.payment_date,
  amount: Number(r.amount),
  method: r.method,
  reference: r.reference || '',
  notes: r.notes || '',
});

const fromDbUser = (r) => ({
  id: r.id,
  authUserId: r.auth_user_id || null,
  name: r.name,
  email: r.email,
  plan: r.plan,
  joinedDate: r.joined_date,
  status: r.status,
  role: r.role,
});

const toDbActivity = (a) => ({
  id: a.id,
  created_at: a.timestamp,
  type: a.type,
  title: a.title,
  detail: a.detail || '',
});

const fromDbActivity = (r) => ({
  id: r.id,
  timestamp: r.created_at,
  type: r.type,
  title: r.title,
  detail: r.detail || '',
});

let memoryState = null;

function loadLocalState() {
  if (memoryState) return memoryState;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.customers) && Array.isArray(parsed.invoices)) {
        memoryState = reconcileState(parsed);
        return memoryState;
      }
    }
  } catch {
    // Fall back to empty state.
  }
  memoryState = reconcileState(buildEmptyState());
  saveLocalState(memoryState);
  return memoryState;
}

function saveLocalState(state) {
  memoryState = reconcileState(state);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(memoryState));
  } catch {
    // Ignore storage quota errors.
  }
  return memoryState;
}

let syncChain = Promise.resolve();
let syncErrorHandler = null;

async function execSupabase(queryPromise) {
  const res = await queryPromise;
  if (res && res.error) {
    throw new Error(res.error.message || 'Supabase sync error');
  }
  return res;
}

function syncBackground(fn) {
  if (!isSupabaseConfigured || !supabase) return;
  syncChain = syncChain
    .then(async () => {
      const res = await fn();
      if (res && res.error) {
        throw new Error(res.error.message || 'Supabase sync error');
      }
    })
    .catch((err) => {
      console.error('[FSP Supabase Sync Error]', err);
      if (typeof syncErrorHandler === 'function') {
        syncErrorHandler(err.message || 'Unable to sync change to Supabase');
      }
    });
}

const listeners = new Set();

function notify() {
  listeners.forEach((fn) => fn());
}

function addActivity(state, type, title, detail) {
  const entry = {
    id: uid('act'),
    timestamp: new Date().toISOString(),
    type,
    title,
    detail,
  };
  state.activities.unshift(entry);
  state.activities = state.activities.slice(0, 25);
  syncBackground(() => supabase.from('activities').insert(toDbActivity(entry)));
}

function nextSequentialNumber(existingNumbers, prefix, baseStart = 1001) {
  const regex = new RegExp(`^${prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}-(\\d+)$`, 'i');
  let maxNum = baseStart - 1;
  existingNumbers.forEach((num) => {
    const m = String(num || '').match(regex);
    if (m) {
      const parsed = parseInt(m[1], 10);
      if (parsed > maxNum) maxNum = parsed;
    }
  });
  return `${prefix}-${maxNum + 1}`;
}

export const store = {
  connectionStatus: isSupabaseConfigured ? 'connecting' : 'local',

  setSyncErrorHandler(handler) {
    syncErrorHandler = handler;
  },

  async init() {
    loadLocalState();
    if (!isSupabaseConfigured || !supabase) {
      this.connectionStatus = 'local';
      return memoryState;
    }

    await syncChain;

    try {
      const [
        custRes,
        projRes,
        timeRes,
        quoRes,
        invRes,
        payRes,
        usrRes,
        setRes,
        actRes,
      ] = await Promise.all([
        supabase.from('customers').select('*').order('created_at', { ascending: false }),
        supabase.from('projects').select('*').order('deadline', { ascending: true }),
        supabase.from('time_entries').select('*').order('entry_date', { ascending: false }),
        supabase.from('quotations').select('*').order('issue_date', { ascending: false }),
        supabase.from('invoices').select('*').order('issue_date', { ascending: false }),
        supabase.from('payments').select('*').order('payment_date', { ascending: false }),
        supabase.from('freelancer_users').select('*').order('joined_date', { ascending: false }),
        supabase.from('workspace_settings').select('*').eq('id', 'default').maybeSingle(),
        supabase.from('activities').select('*').order('created_at', { ascending: false }).limit(25),
      ]);

      const firstErr = [custRes, projRes, timeRes, quoRes, invRes, payRes, usrRes, setRes, actRes]
        .map((r) => r.error)
        .find(Boolean);
      if (firstErr) throw firstErr;

      const defaultSettings = buildDefaultSettings();
      const remoteState = {
        customers: custRes.data.map(fromDbCustomer),
        projects: projRes.data.map(fromDbProject),
        timeEntries: timeRes.data.map(fromDbTime),
        quotations: quoRes.data.map(fromDbQuotation),
        invoices: invRes.data.map(fromDbInvoice),
        payments: payRes.data.map(fromDbPayment),
        users: usrRes.data.map(fromDbUser),
        settings: setRes.data
          ? {
              business: setRes.data.business || defaultSettings.business,
              financial: setRes.data.financial || defaultSettings.financial,
              appearance: setRes.data.appearance || defaultSettings.appearance,
            }
          : defaultSettings,
        activities: actRes.data.map(fromDbActivity),
      };

      saveLocalState(remoteState);
      this.connectionStatus = 'connected';
      notify();
      return memoryState;
    } catch (err) {
      console.error('[FSP Supabase Init Error]', err);
      this.connectionStatus = 'offline';
      notify();
      return memoryState;
    }
  },

  subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },

  getState() {
    return loadLocalState();
  },

  getCustomersEnriched() {
    const state = loadLocalState();
    return state.customers.map((c) => {
      const customerProjects = state.projects.filter((p) => p.customerId === c.id);
      const customerPayments = state.payments.filter((pay) => pay.customerId === c.id);
      const totalRevenue = round2(
        customerPayments.reduce((sum, pay) => sum + Number(pay.amount || 0), 0)
      );
      return {
        ...c,
        totalProjects: customerProjects.length,
        totalRevenue,
      };
    });
  },

  // Customers CRUD
  addCustomer(data) {
    const state = loadLocalState();
    const customer = {
      id: uid('cust'),
      name: (data.name || '').trim(),
      email: (data.email || '').trim(),
      company: (data.company || '').trim(),
      phone: (data.phone || '').trim(),
      address: (data.address || '').trim(),
      createdAt: data.createdAt || new Date().toISOString().slice(0, 10),
    };
    state.customers.unshift(customer);
    addActivity(
      state,
      'customer',
      'Customer added',
      customer.company ? `${customer.name} (${customer.company})` : customer.name
    );
    saveLocalState(state);
    syncBackground(() => supabase.from('customers').insert(toDbCustomer(customer)));
    notify();
    return customer;
  },

  updateCustomer(id, data) {
    const state = loadLocalState();
    const idx = state.customers.findIndex((c) => c.id === id);
    if (idx === -1) throw new Error('Customer not found.');
    state.customers[idx] = {
      ...state.customers[idx],
      name: (data.name || '').trim(),
      email: (data.email || '').trim(),
      company: (data.company || '').trim(),
      phone: (data.phone || '').trim(),
      address: (data.address || '').trim(),
    };
    const updated = state.customers[idx];
    addActivity(state, 'customer', 'Customer updated', `${updated.name}`);
    saveLocalState(state);
    syncBackground(() => supabase.from('customers').update(toDbCustomer(updated)).eq('id', id));
    notify();
    return updated;
  },

  deleteCustomer(id) {
    const state = loadLocalState();
    const linkedProjects = state.projects.filter((p) => p.customerId === id);
    if (linkedProjects.length > 0) {
      throw new Error(
        `Cannot delete customer: ${linkedProjects.length} linked project(s) still exist.`
      );
    }
    const target = state.customers.find((c) => c.id === id);
    if (!target) throw new Error('Customer not found.');
    state.customers = state.customers.filter((c) => c.id !== id);
    addActivity(state, 'customer', 'Customer deleted', `${target.name} (${target.company})`);
    saveLocalState(state);
    syncBackground(() => supabase.from('customers').delete().eq('id', id));
    notify();
  },

  // Projects CRUD
  addProject(data) {
    const state = loadLocalState();
    const project = {
      id: uid('proj'),
      customerId: data.customerId,
      name: (data.name || '').trim(),
      description: (data.description || '').trim(),
      startDate: data.startDate || '',
      deadline: data.deadline || '',
      hourlyRate: Number(data.hourlyRate || 0),
      budget: Number(data.budget || 0),
      status: data.status || 'Active',
    };
    state.projects.unshift(project);
    const cust = state.customers.find((c) => c.id === project.customerId);
    addActivity(
      state,
      'project',
      'Project created',
      `${project.name} — ${cust ? cust.company || cust.name : ''}`
    );
    saveLocalState(state);
    syncBackground(() => supabase.from('projects').insert(toDbProject(project)));
    notify();
    return project;
  },

  updateProject(id, data) {
    const state = loadLocalState();
    const idx = state.projects.findIndex((p) => p.id === id);
    if (idx === -1) throw new Error('Project not found.');
    state.projects[idx] = {
      ...state.projects[idx],
      customerId: data.customerId,
      name: (data.name || '').trim(),
      description: (data.description || '').trim(),
      startDate: data.startDate || '',
      deadline: data.deadline || '',
      hourlyRate: Number(data.hourlyRate || 0),
      budget: Number(data.budget || 0),
      status: data.status || 'Active',
    };
    const updated = state.projects[idx];
    addActivity(state, 'project', 'Project updated', `${updated.name} (${updated.status})`);
    saveLocalState(state);
    syncBackground(() => supabase.from('projects').update(toDbProject(updated)).eq('id', id));
    notify();
    return updated;
  },

  deleteProject(id) {
    const state = loadLocalState();
    const target = state.projects.find((p) => p.id === id);
    if (!target) throw new Error('Project not found.');
    const hasBilling =
      state.quotations.some((q) => q.projectId === id) ||
      state.invoices.some((i) => i.projectId === id);
    if (hasBilling) {
      throw new Error('Cannot delete project because quotations or invoices reference it.');
    }
    state.projects = state.projects.filter((p) => p.id !== id);
    state.timeEntries = state.timeEntries.filter((t) => t.projectId !== id);
    addActivity(state, 'project', 'Project deleted', target.name);
    saveLocalState(state);
    syncBackground(() => supabase.from('projects').delete().eq('id', id));
    notify();
  },

  // Time Tracking CRUD
  addTimeEntry(data) {
    const state = loadLocalState();
    const project = state.projects.find((p) => p.id === data.projectId);
    if (!project) throw new Error('Selected project not found.');
    const entry = {
      id: uid('time'),
      projectId: project.id,
      customerId: project.customerId,
      date: data.date || new Date().toISOString().slice(0, 10),
      hours: round2(Number(data.hours)),
      description: (data.description || '').trim(),
      billable: Boolean(data.billable),
    };
    state.timeEntries.unshift(entry);
    addActivity(
      state,
      'time',
      `${entry.hours} hrs logged`,
      entry.description ? `${project.name} — ${entry.description}` : project.name
    );
    saveLocalState(state);
    syncBackground(() => supabase.from('time_entries').insert(toDbTime(entry)));
    notify();
    return entry;
  },

  updateTimeEntry(id, data) {
    const state = loadLocalState();
    const idx = state.timeEntries.findIndex((t) => t.id === id);
    if (idx === -1) throw new Error('Time entry not found.');
    const project = state.projects.find((p) => p.id === data.projectId);
    if (!project) throw new Error('Selected project not found.');
    state.timeEntries[idx] = {
      ...state.timeEntries[idx],
      projectId: project.id,
      customerId: project.customerId,
      date: data.date || new Date().toISOString().slice(0, 10),
      hours: round2(Number(data.hours)),
      description: (data.description || '').trim(),
      billable: Boolean(data.billable),
    };
    const updated = state.timeEntries[idx];
    addActivity(state, 'time', 'Time entry updated', `${project.name} (${updated.hours} hrs)`);
    saveLocalState(state);
    syncBackground(() => supabase.from('time_entries').update(toDbTime(updated)).eq('id', id));
    notify();
    return updated;
  },

  deleteTimeEntry(id) {
    const state = loadLocalState();
    state.timeEntries = state.timeEntries.filter((t) => t.id !== id);
    addActivity(state, 'time', 'Time entry deleted', `Entry ${id}`);
    saveLocalState(state);
    syncBackground(() => supabase.from('time_entries').delete().eq('id', id));
    notify();
  },

  // Quotations CRUD & Workflow
  addQuotation(data) {
    const state = loadLocalState();
    const prefix = state.settings.financial.quotationPrefix || 'QUO';
    const number = nextSequentialNumber(
      state.quotations.map((q) => q.number),
      prefix,
      1001
    );
    const project = state.projects.find((p) => p.id === data.projectId);
    const quotation = {
      id: uid('quo'),
      number,
      customerId: data.customerId || (project ? project.customerId : ''),
      projectId: data.projectId,
      issueDate: data.issueDate || new Date().toISOString().slice(0, 10),
      validUntil: data.validUntil || '',
      items: data.items,
      taxRate: Number(data.taxRate || 0),
      discount: Number(data.discount || 0),
      status: data.status || 'Draft',
      notes: (data.notes || '').trim(),
      convertedInvoiceId: null,
    };
    state.quotations.unshift(quotation);
    addActivity(state, 'quotation', `Quotation ${number} created`, `${quotation.status} estimate`);
    saveLocalState(state);
    syncBackground(() => supabase.from('quotations').insert(toDbQuotation(quotation)));
    notify();
    return quotation;
  },

  updateQuotation(id, data) {
    const state = loadLocalState();
    const idx = state.quotations.findIndex((q) => q.id === id);
    if (idx === -1) throw new Error('Quotation not found.');
    const existing = state.quotations[idx];
    if (existing.convertedInvoiceId) {
      throw new Error('Cannot edit a quotation that has already been converted to an invoice.');
    }
    state.quotations[idx] = {
      ...existing,
      customerId: data.customerId,
      projectId: data.projectId,
      issueDate: data.issueDate,
      validUntil: data.validUntil,
      items: data.items,
      taxRate: Number(data.taxRate || 0),
      discount: Number(data.discount || 0),
      notes: (data.notes || '').trim(),
    };
    const updated = state.quotations[idx];
    addActivity(state, 'quotation', `Quotation ${existing.number} updated`, 'Line items or dates revised');
    saveLocalState(state);
    syncBackground(() => supabase.from('quotations').update(toDbQuotation(updated)).eq('id', id));
    notify();
    return updated;
  },

  setQuotationStatus(id, status) {
    const state = loadLocalState();
    const idx = state.quotations.findIndex((q) => q.id === id);
    if (idx === -1) throw new Error('Quotation not found.');
    const q = state.quotations[idx];
    if (q.convertedInvoiceId) {
      throw new Error('This quotation has already generated an invoice and its status is locked.');
    }
    const updatedQuo = { ...q, status };
    state.quotations[idx] = updatedQuo;
    const labels = {
      Sent: `Quotation ${q.number} sent`,
      Approved: `Quotation ${q.number} approved`,
      Rejected: `Quotation ${q.number} rejected`,
      Draft: `Quotation ${q.number} reopened for revision`,
      Expired: `Quotation ${q.number} marked expired`,
    };
    addActivity(state, 'quotation', labels[status] || `Quotation ${q.number} updated`, `Status: ${status}`);
    saveLocalState(state);
    syncBackground(() => supabase.from('quotations').update({ status }).eq('id', id));
    notify();
    return updatedQuo;
  },

  // Invoices Workflow
  generateInvoiceFromQuotation(quotationId) {
    const state = loadLocalState();
    const qIdx = state.quotations.findIndex((q) => q.id === quotationId);
    if (qIdx === -1) throw new Error('Quotation not found.');
    const q = state.quotations[qIdx];

    if (q.status !== 'Approved') {
      throw new Error('Only Approved quotations can generate an invoice.');
    }
    if (q.convertedInvoiceId) {
      throw new Error('This quotation has already generated an invoice.');
    }

    const prefix = state.settings.financial.invoicePrefix || 'INV';
    const number = nextSequentialNumber(
      state.invoices.map((i) => i.number),
      prefix,
      1041
    );

    const invoice = {
      id: uid('inv'),
      number,
      customerId: q.customerId,
      projectId: q.projectId,
      quotationId: q.id,
      quotationNumber: q.number,
      issueDate: new Date().toISOString().slice(0, 10),
      dueDate: isoDaysOffset(14),
      items: q.items.map((item) => ({ ...item })),
      taxRate: Number(q.taxRate || 0),
      discount: Number(q.discount || 0),
      status: 'Draft',
      notes: q.notes || 'Generated from approved quotation.',
    };

    state.invoices.unshift(invoice);
    state.quotations[qIdx] = { ...q, convertedInvoiceId: invoice.id };
    addActivity(state, 'invoice', `Invoice ${number} generated`, `Converted from ${q.number}`);
    const saved = saveLocalState(state);
    syncBackground(async () => {
      await execSupabase(supabase.from('invoices').insert(toDbInvoice(invoice)));
      await execSupabase(
        supabase.from('quotations').update({ converted_invoice_id: invoice.id }).eq('id', q.id)
      );
    });
    notify();
    return saved.invoices.find((i) => i.id === invoice.id);
  },

  updateDraftInvoice(id, data) {
    const state = loadLocalState();
    const idx = state.invoices.findIndex((i) => i.id === id);
    if (idx === -1) throw new Error('Invoice not found.');
    const existing = state.invoices[idx];
    if (existing.status !== 'Draft') {
      throw new Error('Only Draft invoices can be edited.');
    }
    state.invoices[idx] = {
      ...existing,
      issueDate: data.issueDate,
      dueDate: data.dueDate,
      items: data.items,
      taxRate: Number(data.taxRate || 0),
      discount: Number(data.discount || 0),
      notes: (data.notes || '').trim(),
      status: data.sendNow ? 'Sent' : 'Draft',
    };
    const updated = state.invoices[idx];
    addActivity(
      state,
      'invoice',
      data.sendNow ? `Invoice ${existing.number} sent` : `Draft invoice ${existing.number} updated`,
      `Due ${data.dueDate}`
    );
    saveLocalState(state);
    syncBackground(() => supabase.from('invoices').update(toDbInvoice(updated)).eq('id', id));
    notify();
  },

  sendInvoice(id) {
    const state = loadLocalState();
    const idx = state.invoices.findIndex((i) => i.id === id);
    if (idx === -1) throw new Error('Invoice not found.');
    const inv = state.invoices[idx];
    if (inv.status === 'Draft') {
      state.invoices[idx] = { ...inv, status: 'Sent' };
      addActivity(state, 'invoice', `Invoice ${inv.number} sent`, 'Delivered to client');
      const saved = saveLocalState(state);
      const reconciled = saved.invoices.find((i) => i.id === id);
      syncBackground(() =>
        supabase.from('invoices').update({ status: reconciled.status }).eq('id', id)
      );
      notify();
    }
  },

  sendInvoiceReminder(id) {
    const state = loadLocalState();
    const inv = state.invoices.find((i) => i.id === id);
    if (!inv) throw new Error('Invoice not found.');
    const cust = state.customers.find((c) => c.id === inv.customerId);
    addActivity(
      state,
      'invoice',
      `Payment reminder sent for ${inv.number}`,
      cust ? `Notified ${cust.email}` : 'Reminder queued'
    );
    saveLocalState(state);
    notify();
  },

  // Payments
  recordPayment(data) {
    const state = loadLocalState();
    const inv = state.invoices.find((i) => i.id === data.invoiceId);
    if (!inv) throw new Error('Selected invoice not found.');
    if (inv.status === 'Draft') {
      inv.status = 'Sent';
    }
    const amount = round2(Number(data.amount));
    if (!amount || amount <= 0) {
      throw new Error('Payment amount must be greater than zero.');
    }
    if (amount > inv.outstandingBalance + 0.001) {
      throw new Error(
        `Payment (${amount.toFixed(2)}) cannot exceed the outstanding balance (${inv.outstandingBalance.toFixed(2)}).`
      );
    }

    const payment = {
      id: uid('pay'),
      invoiceId: inv.id,
      customerId: inv.customerId,
      date: data.date || new Date().toISOString().slice(0, 10),
      amount,
      method: data.method || 'Bank Transfer',
      reference: (data.reference || '').trim() || `REF-${Date.now().toString().slice(-6)}`,
      notes: (data.notes || '').trim(),
    };

    state.payments.unshift(payment);
    const cust = state.customers.find((c) => c.id === inv.customerId);
    addActivity(
      state,
      'payment',
      `Payment recorded for ${inv.number}`,
      `${state.settings.financial.currency} ${amount.toFixed(2)} from ${cust ? cust.company : 'client'}`
    );
    const saved = saveLocalState(state);
    const updatedInv = saved.invoices.find((i) => i.id === inv.id);
    syncBackground(async () => {
      await execSupabase(supabase.from('payments').insert(toDbPayment(payment)));
      if (updatedInv) {
        await execSupabase(
          supabase.from('invoices').update({ status: updatedInv.status }).eq('id', inv.id)
        );
      }
    });
    notify();
    return payment;
  },

  // Users
  toggleUserStatus(id) {
    const state = loadLocalState();
    const idx = state.users.findIndex((u) => u.id === id);
    if (idx === -1) throw new Error('User not found.');
    const user = state.users[idx];
    const nextStatus = user.status === 'Active' ? 'Suspended' : 'Active';
    const updatedUser = { ...user, status: nextStatus };
    state.users[idx] = updatedUser;
    addActivity(state, 'user', `User ${nextStatus.toLowerCase()}`, `${updatedUser.name} (${updatedUser.email})`);
    saveLocalState(state);
    syncBackground(() =>
      supabase.from('freelancer_users').update({ status: nextStatus }).eq('id', id)
    );
    notify();
    return updatedUser;
  },

  // Settings
  updateSettings(partial) {
    const state = loadLocalState();
    state.settings = {
      business: { ...state.settings.business, ...(partial.business || {}) },
      financial: { ...state.settings.financial, ...(partial.financial || {}) },
      appearance: { ...state.settings.appearance, ...(partial.appearance || {}) },
    };
    addActivity(state, 'settings', 'Settings saved', 'Workspace configuration updated');
    saveLocalState(state);
    syncBackground(() =>
      supabase.from('workspace_settings').upsert({
        id: 'default',
        business: state.settings.business,
        financial: state.settings.financial,
        appearance: state.settings.appearance,
        updated_at: new Date().toISOString(),
      })
    );
    notify();
    return state.settings;
  },

  exportAllJson() {
    return JSON.stringify(loadLocalState(), null, 2);
  },

  resetDemoData() {
    const fresh = reconcileState(buildEmptyState());
    saveLocalState(fresh);
    syncBackground(async () => {
      await execSupabase(supabase.from('activities').delete().neq('id', ''));
      await execSupabase(supabase.from('payments').delete().neq('id', ''));
      await execSupabase(supabase.from('invoices').delete().neq('id', ''));
      await execSupabase(supabase.from('quotations').delete().neq('id', ''));
      await execSupabase(supabase.from('time_entries').delete().neq('id', ''));
      await execSupabase(supabase.from('projects').delete().neq('id', ''));
      await execSupabase(supabase.from('customers').delete().neq('id', ''));
      await execSupabase(supabase.from('freelancer_users').delete().neq('id', ''));
      await execSupabase(supabase.from('workspace_settings').delete().neq('id', ''));
    });
    notify();
    return fresh;
  },

  getDashboardStats() {
    const state = loadLocalState();
    const totalRevenue = round2(
      state.payments.reduce((sum, p) => sum + Number(p.amount || 0), 0)
    );
    const outstandingPayments = round2(
      state.invoices
        .filter((i) => i.status !== 'Draft')
        .reduce((sum, i) => sum + Number(i.outstandingBalance || 0), 0)
    );
    const totalCustomers = state.customers.length;
    const activeProjects = state.projects.filter((p) => p.status === 'Active').length;
    const totalInvoices = state.invoices.length;
    const pendingQuotations = state.quotations.filter(
      (q) => q.status === 'Draft' || q.status === 'Sent'
    ).length;

    return {
      totalRevenue,
      outstandingPayments,
      totalCustomers,
      activeProjects,
      totalInvoices,
      pendingQuotations,
    };
  },

  getMonthlyRevenueSeries(months = 6) {
    const state = loadLocalState();
    const now = new Date();
    const buckets = [];

    for (let i = months - 1; i >= 0; i -= 1) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleDateString('en-US', { month: 'short' });
      buckets.push({ key, label, amount: 0 });
    }

    state.payments.forEach((p) => {
      const key = String(p.date || '').slice(0, 7);
      const bucket = buckets.find((b) => b.key === key);
      if (bucket) {
        bucket.amount = round2(bucket.amount + Number(p.amount || 0));
      }
    });

    return buckets;
  },
};
