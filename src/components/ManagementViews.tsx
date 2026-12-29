import { useState } from 'react';
import { Plus, Trash2, Download, CheckCircle2 } from 'lucide-react';
import { Modal } from './Modal';
import {
  createExpense,
  createMaintenance,
  createStaff,
  createTask,
  deleteEntity,
  updateMaintenanceStatus,
  updateTaskStatus,
  updateWorkspacePlan,
  updateWorkspaceProfile,
} from '../lib/dataService';
import { downloadFinanceCsv, formatMoney, labelize, todayIso } from '../lib/format';
import type {
  Booking,
  CurrencyCode,
  Expense,
  ExpenseCategory,
  MaintenanceItem,
  MaintPriority,
  MaintStatus,
  PlanKey,
  Property,
  StaffMember,
  StaffRole,
  StaffShift,
  StaffStatus,
  TaskItem,
  TaskPriority,
  TaskStatus,
  WorkspaceProfile,
} from '../types';

const inputCls =
  'w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500/40';
const labelCls = 'block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1';
const btnPrimary =
  'inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0b192c] dark:bg-teal-600 text-white text-sm font-medium hover:opacity-90 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0';
const btnSecondary =
  'inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0';

// ---------------- STAFF VIEW ----------------
export function StaffView({
  uid,
  properties,
  activePropertyId,
  staff,
  onRefresh,
}: {
  uid: string;
  properties: Property[];
  activePropertyId: string;
  staff: StaffMember[];
  onRefresh: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    propertyId: activePropertyId || properties[0]?.id || '',
    fullName: '',
    role: 'front_desk' as StaffRole,
    email: '',
    phone: '',
    shift: 'morning' as StaffShift,
    status: 'active' as StaffStatus,
  });

  const scoped = activePropertyId ? staff.filter((s) => s.propertyId === activePropertyId) : staff;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">Staff Directory</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Coordinate front desk, housekeeping, concierge, and maintenance shifts.
          </p>
        </div>
        <button type="button" disabled={!properties.length} onClick={() => { setForm((f) => ({ ...f, propertyId: activePropertyId || properties[0]?.id || '' })); setOpen(true); }} className={btnPrimary}>
          <Plus className="w-4 h-4" /> Add Staff Member
        </button>
      </div>

      {scoped.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-sm text-slate-500">
          No staff members added yet.
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 text-left">
                  <th className="px-5 py-3 font-medium">Name</th>
                  <th className="px-5 py-3 font-medium">Role & Shift</th>
                  <th className="px-5 py-3 font-medium">Contact</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium text-right">Remove</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {scoped.map((m) => (
                  <tr key={m.id}>
                    <td className="px-5 py-3 font-medium text-slate-900 dark:text-white">{m.fullName}</td>
                    <td className="px-5 py-3 text-xs text-slate-600 dark:text-slate-300">
                      {labelize(m.role)} · {labelize(m.shift)} shift
                    </td>
                    <td className="px-5 py-3 text-xs text-slate-500">{m.email || m.phone || '—'}</td>
                    <td className="px-5 py-3 text-xs text-slate-700 dark:text-slate-200">{labelize(m.status)}</td>
                    <td className="px-5 py-3 text-right">
                      <button
                        type="button"
                        aria-label={`Remove ${m.fullName}`}
                        onClick={async () => {
                          await deleteEntity(uid, 'staff', m.id);
                          await onRefresh();
                        }}
                        className="text-slate-400 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5 inline" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Add Staff Member">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await createStaff(uid, form);
            await onRefresh();
            setOpen(false);
            setForm((f) => ({ ...f, fullName: '', email: '', phone: '' }));
          }}
          className="space-y-4"
        >
          <div>
            <label className={labelCls}>Property</label>
            <select className={inputCls} value={form.propertyId} onChange={(e) => setForm({ ...form, propertyId: e.target.value })}>
              {properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>
          <div>
            <label className={labelCls}>Full Name</label>
            <input required className={inputCls} value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Role</label>
              <select className={inputCls} value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as StaffRole })}>
                {['manager', 'front_desk', 'housekeeping', 'maintenance', 'concierge', 'finance'].map((r) => (
                  <option key={r} value={r}>{labelize(r)}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Shift</label>
              <select className={inputCls} value={form.shift} onChange={(e) => setForm({ ...form, shift: e.target.value as StaffShift })}>
                {['morning', 'afternoon', 'night', 'flexible'].map((s) => (
                  <option key={s} value={s}>{labelize(s)}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Email</label>
              <input type="email" className={inputCls} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </div>
            <div>
              <label className={labelCls}>Phone</label>
              <input className={inputCls} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setOpen(false)} className={btnSecondary}>Cancel</button>
            <button type="submit" className={btnPrimary}>Save Staff</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

// ---------------- FINANCES VIEW ----------------
export function FinancesView({
  uid,
  currency,
  properties,
  activePropertyId,
  bookings,
  expenses,
  onRefresh,
}: {
  uid: string;
  currency: CurrencyCode;
  properties: Property[];
  activePropertyId: string;
  bookings: Booking[];
  expenses: Expense[];
  onRefresh: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    propertyId: activePropertyId || properties[0]?.id || '',
    title: '',
    categoryName: 'Operations' as ExpenseCategory,
    amount: 0,
    incurredAt: todayIso(),
    notes: '',
  });

  const sBookings = activePropertyId ? bookings.filter((b) => b.propertyId === activePropertyId) : bookings;
  const sExpenses = activePropertyId ? expenses.filter((e) => e.propertyId === activePropertyId) : expenses;
  const activeBk = sBookings.filter((b) => !['cancelled', 'no_show'].includes(b.status));
  const gross = activeBk.reduce((s, b) => s + b.totalPrice, 0);
  const paid = activeBk.reduce((s, b) => s + b.paidAmount, 0);
  const expTotal = sExpenses.reduce((s, e) => s + e.amount, 0);
  const net = gross - expTotal;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">Finances</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Track gross revenue, collected payments, operating expenses, and export CSV ledgers.
          </p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => downloadFinanceCsv(sBookings, sExpenses)} className={btnSecondary}>
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
          <button type="button" disabled={!properties.length} onClick={() => { setForm((f) => ({ ...f, propertyId: activePropertyId || properties[0]?.id || '' })); setOpen(true); }} className={btnPrimary}>
            <Plus className="w-4 h-4" /> Log Expense
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Gross Revenue', value: formatMoney(gross, currency) },
          { label: 'Collected', value: formatMoney(paid, currency) },
          { label: 'Expenses', value: formatMoney(expTotal, currency) },
          { label: 'Net Operating Profit', value: formatMoney(net, currency) },
        ].map((card) => (
          <div key={card.label} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <div className="text-xs text-slate-500 dark:text-slate-400">{card.label}</div>
            <div className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1.5">{card.value}</div>
          </div>
        ))}
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 text-sm font-semibold text-slate-900 dark:text-white">
          Operating Expenses ({sExpenses.length})
        </div>
        {sExpenses.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">No expenses logged yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 text-left">
                  <th className="px-5 py-3 font-medium">Date</th>
                  <th className="px-5 py-3 font-medium">Description</th>
                  <th className="px-5 py-3 font-medium">Category</th>
                  <th className="px-5 py-3 font-medium text-right">Amount</th>
                  <th className="px-5 py-3 font-medium text-right">Remove</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {sExpenses.map((e) => (
                  <tr key={e.id}>
                    <td className="px-5 py-3 text-xs tabular-nums text-slate-500">{e.incurredAt}</td>
                    <td className="px-5 py-3 font-medium text-slate-900 dark:text-white">{e.title}</td>
                    <td className="px-5 py-3 text-xs text-slate-600 dark:text-slate-300">{e.categoryName}</td>
                    <td className="px-5 py-3 text-right font-mono tabular-nums text-slate-900 dark:text-white">
                      {formatMoney(e.amount, currency)}
                    </td>
                    <td className="px-5 py-3 text-right">
                      <button
                        type="button"
                        aria-label={`Delete ${e.title}`}
                        onClick={async () => {
                          await deleteEntity(uid, 'expenses', e.id);
                          await onRefresh();
                        }}
                        className="text-slate-400 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5 inline" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="Log Operating Expense">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await createExpense(uid, { ...form, amount: Number(form.amount) || 0 });
            await onRefresh();
            setOpen(false);
            setForm((f) => ({ ...f, title: '', amount: 0, notes: '' }));
          }}
          className="space-y-4"
        >
          <div>
            <label className={labelCls}>Property</label>
            <select className={inputCls} value={form.propertyId} onChange={(e) => setForm({ ...form, propertyId: e.target.value })}>
              {properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>
          <div>
            <label className={labelCls}>Description</label>
            <input required className={inputCls} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Weekly laundry & linen service" />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className={labelCls}>Category</label>
              <select className={inputCls} value={form.categoryName} onChange={(e) => setForm({ ...form, categoryName: e.target.value as ExpenseCategory })}>
                {['Payroll', 'Utilities', 'Housekeeping', 'Maintenance', 'Marketing', 'OTA Commission', 'Supplies', 'Operations'].map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Amount</label>
              <input type="number" min={0} step="0.01" required className={inputCls} value={form.amount} onChange={(e) => setForm({ ...form, amount: Number(e.target.value) })} />
            </div>
            <div>
              <label className={labelCls}>Date</label>
              <input type="date" className={inputCls} value={form.incurredAt} onChange={(e) => setForm({ ...form, incurredAt: e.target.value })} />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setOpen(false)} className={btnSecondary}>Cancel</button>
            <button type="submit" className={btnPrimary}>Save Expense</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

// ---------------- TASKS & MAINTENANCE VIEW ----------------
export function TasksView({
  uid,
  properties,
  activePropertyId,
  tasks,
  maintenance,
  onRefresh,
}: {
  uid: string;
  properties: Property[];
  activePropertyId: string;
  tasks: TaskItem[];
  maintenance: MaintenanceItem[];
  onRefresh: () => Promise<void>;
}) {
  const [taskOpen, setTaskOpen] = useState(false);
  const [maintOpen, setMaintOpen] = useState(false);
  const [tForm, setTForm] = useState({
    propertyId: activePropertyId || properties[0]?.id || '',
    title: '',
    roomLabel: '',
    assigneeName: '',
    priority: 'medium' as TaskPriority,
    dueDate: todayIso(),
    notes: '',
  });
  const [mForm, setMForm] = useState({
    propertyId: activePropertyId || properties[0]?.id || '',
    title: '',
    roomLabel: '',
    assigneeName: '',
    priority: 'medium' as MaintPriority,
    notes: '',
  });

  const sTasks = activePropertyId ? tasks.filter((t) => t.propertyId === activePropertyId) : tasks;
  const sMaint = activePropertyId ? maintenance.filter((m) => m.propertyId === activePropertyId) : maintenance;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">Tasks & Maintenance</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Assign housekeeping turnovers, inspections, and urgent facility repairs.
          </p>
        </div>
        <div className="flex gap-2">
          <button type="button" disabled={!properties.length} onClick={() => { setMForm((f) => ({ ...f, propertyId: activePropertyId || properties[0]?.id || '' })); setMaintOpen(true); }} className={btnSecondary}>
            <Plus className="w-3.5 h-3.5" /> Report Issue
          </button>
          <button type="button" disabled={!properties.length} onClick={() => { setTForm((f) => ({ ...f, propertyId: activePropertyId || properties[0]?.id || '' })); setTaskOpen(true); }} className={btnPrimary}>
            <Plus className="w-4 h-4" /> Add Task
          </button>
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 text-sm font-semibold text-slate-900 dark:text-white">
            Operations Tasks ({sTasks.length})
          </div>
          {sTasks.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">No tasks queued.</p>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {sTasks.map((t) => (
                <div key={t.id} className="p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className={`text-sm font-medium ${t.status === 'completed' ? 'line-through text-slate-400' : 'text-slate-900 dark:text-white'}`}>
                      {t.title}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {[t.roomLabel, t.assigneeName, `${labelize(t.priority)} priority`, t.dueDate].filter(Boolean).join(' · ')}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {t.status !== 'completed' ? (
                      <select
                        value={t.status}
                        onChange={async (e) => {
                          await updateTaskStatus(uid, t.id, e.target.value as TaskStatus);
                          await onRefresh();
                        }}
                        className="text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-1"
                      >
                        <option value="pending">Pending</option>
                        <option value="in_progress">In Progress</option>
                        <option value="completed">Completed</option>
                      </select>
                    ) : (
                      <span className="text-xs text-emerald-700 dark:text-emerald-400 font-medium inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Done
                      </span>
                    )}
                    <button type="button" onClick={async () => { await deleteEntity(uid, 'tasks', t.id); await onRefresh(); }} className="text-slate-400 hover:text-red-600 cursor-pointer">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 text-sm font-semibold text-slate-900 dark:text-white">
            Maintenance Tickets ({sMaint.length})
          </div>
          {sMaint.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">No maintenance tickets open.</p>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {sMaint.map((m) => (
                <div key={m.id} className="p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className={`text-sm font-medium ${m.status === 'resolved' ? 'line-through text-slate-400' : 'text-slate-900 dark:text-white'}`}>
                      {m.title}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {[m.roomLabel, m.assigneeName, `${labelize(m.priority)} priority`].filter(Boolean).join(' · ')}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {m.status !== 'resolved' ? (
                      <select
                        value={m.status}
                        onChange={async (e) => {
                          await updateMaintenanceStatus(uid, m.id, e.target.value as MaintStatus);
                          await onRefresh();
                        }}
                        className="text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-1"
                      >
                        <option value="open">Open</option>
                        <option value="in_progress">In Progress</option>
                        <option value="resolved">Resolved</option>
                      </select>
                    ) : (
                      <span className="text-xs text-emerald-700 dark:text-emerald-400 font-medium inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Resolved
                      </span>
                    )}
                    <button type="button" onClick={async () => { await deleteEntity(uid, 'maintenance', m.id); await onRefresh(); }} className="text-slate-400 hover:text-red-600 cursor-pointer">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <Modal open={taskOpen} onClose={() => setTaskOpen(false)} title="Add Task">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await createTask(uid, { ...tForm, status: 'pending' });
            await onRefresh();
            setTaskOpen(false);
            setTForm((f) => ({ ...f, title: '', roomLabel: '', assigneeName: '', notes: '' }));
          }}
          className="space-y-4"
        >
          <div>
            <label className={labelCls}>Property</label>
            <select className={inputCls} value={tForm.propertyId} onChange={(e) => setTForm({ ...tForm, propertyId: e.target.value })}>
              {properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>
          <div>
            <label className={labelCls}>Task Title</label>
            <input required className={inputCls} value={tForm.title} onChange={(e) => setTForm({ ...tForm, title: e.target.value })} placeholder="Turnover clean Room 201" />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className={labelCls}>Room</label>
              <input className={inputCls} value={tForm.roomLabel} onChange={(e) => setTForm({ ...tForm, roomLabel: e.target.value })} placeholder="Room 201" />
            </div>
            <div>
              <label className={labelCls}>Assignee</label>
              <input className={inputCls} value={tForm.assigneeName} onChange={(e) => setTForm({ ...tForm, assigneeName: e.target.value })} placeholder="Housekeeping" />
            </div>
            <div>
              <label className={labelCls}>Priority</label>
              <select className={inputCls} value={tForm.priority} onChange={(e) => setTForm({ ...tForm, priority: e.target.value as TaskPriority })}>
                {['low', 'medium', 'high', 'urgent'].map((p) => <option key={p} value={p}>{labelize(p)}</option>)}
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setTaskOpen(false)} className={btnSecondary}>Cancel</button>
            <button type="submit" className={btnPrimary}>Create Task</button>
          </div>
        </form>
      </Modal>

      <Modal open={maintOpen} onClose={() => setMaintOpen(false)} title="Report Maintenance Issue">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await createMaintenance(uid, { ...mForm, status: 'open' });
            await onRefresh();
            setMaintOpen(false);
            setMForm((f) => ({ ...f, title: '', roomLabel: '', assigneeName: '', notes: '' }));
          }}
          className="space-y-4"
        >
          <div>
            <label className={labelCls}>Property</label>
            <select className={inputCls} value={mForm.propertyId} onChange={(e) => setMForm({ ...mForm, propertyId: e.target.value })}>
              {properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>
          <div>
            <label className={labelCls}>Issue Summary</label>
            <input required className={inputCls} value={mForm.title} onChange={(e) => setMForm({ ...mForm, title: e.target.value })} placeholder="Air conditioning filter alert" />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className={labelCls}>Room</label>
              <input className={inputCls} value={mForm.roomLabel} onChange={(e) => setMForm({ ...mForm, roomLabel: e.target.value })} placeholder="Room 204" />
            </div>
            <div>
              <label className={labelCls}>Assignee</label>
              <input className={inputCls} value={mForm.assigneeName} onChange={(e) => setMForm({ ...mForm, assigneeName: e.target.value })} placeholder="Maintenance" />
            </div>
            <div>
              <label className={labelCls}>Priority</label>
              <select className={inputCls} value={mForm.priority} onChange={(e) => setMForm({ ...mForm, priority: e.target.value as MaintPriority })}>
                {['low', 'medium', 'high', 'critical'].map((p) => <option key={p} value={p}>{labelize(p)}</option>)}
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setMaintOpen(false)} className={btnSecondary}>Cancel</button>
            <button type="submit" className={btnPrimary}>Submit Ticket</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

// ---------------- BILLING & SETTINGS VIEW ----------------
const PLANS: Array<{ key: PlanKey; name: string; price: string; audience: string; credits: string }> = [
  { key: 'starter', name: 'Starter', price: '$0/mo', audience: 'Single-property launches', credits: '100 AI credits' },
  { key: 'professional', name: 'Professional', price: '$19/mo', audience: 'Independent hotels & hostels', credits: '500 AI credits' },
  { key: 'enterprise', name: 'Enterprise', price: '$101/mo', audience: 'Growing multi-property groups', credits: '5,000 AI credits' },
  { key: 'scale', name: 'Chain Scale', price: '$599/mo', audience: 'Regional chains (25–100+)', credits: '25,000 AI credits' },
  { key: 'sovereign', name: 'Global Sovereign', price: '$1,999/mo', audience: 'Flagship & institutional', credits: '100,000 AI credits' },
];

export function BillingView({
  uid,
  profile,
  onRefresh,
}: {
  uid: string;
  profile: WorkspaceProfile;
  onRefresh: () => Promise<void>;
}) {
  const [orgName, setOrgName] = useState(profile.orgName);
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [defaultCurrency, setDefaultCurrency] = useState<CurrencyCode>(profile.defaultCurrency);
  const [savedMsg, setSavedMsg] = useState('');

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">Workspace & Plans</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Update your organization profile and switch workspace tiers (test mode — no real charge).
        </p>
      </div>

      <form
        onSubmit={async (e) => {
          e.preventDefault();
          await updateWorkspaceProfile(uid, { orgName, displayName, defaultCurrency });
          await onRefresh();
          setSavedMsg('Workspace settings saved.');
          setTimeout(() => setSavedMsg(''), 2500);
        }}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 max-w-2xl space-y-4"
      >
        <div className="text-sm font-semibold text-slate-900 dark:text-white">Organization Details</div>
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className={labelCls}>Organization Name</label>
            <input required className={inputCls} value={orgName} onChange={(e) => setOrgName(e.target.value)} />
          </div>
          <div>
            <label className={labelCls}>Operator Name</label>
            <input className={inputCls} value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
          </div>
        </div>
        <div className="max-w-xs">
          <label className={labelCls}>Default Currency</label>
          <select className={inputCls} value={defaultCurrency} onChange={(e) => setDefaultCurrency(e.target.value as CurrencyCode)}>
            {['USD', 'EUR', 'GBP', 'INR', 'AUD', 'CAD', 'JPY', 'SGD'].map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <div className="flex items-center gap-3">
          <button type="submit" className={btnPrimary}>Save Changes</button>
          {savedMsg && <span className="text-xs text-teal-700 dark:text-teal-400">{savedMsg}</span>}
        </div>
      </form>

      <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {PLANS.map((plan) => {
          const active = profile.planKey === plan.key;
          return (
            <div
              key={plan.key}
              className={`rounded-xl border p-5 flex flex-col justify-between gap-4 bg-white dark:bg-slate-900 ${
                active ? 'border-teal-600' : 'border-slate-200 dark:border-slate-800'
              }`}
            >
              <div>
                <div className="text-xs text-slate-500">{plan.audience}</div>
                <div className="text-base font-bold text-slate-900 dark:text-white mt-1">{plan.name}</div>
                <div className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-2">{plan.price}</div>
                <div className="text-xs text-slate-500 mt-1">{plan.credits} / month</div>
              </div>
              <button
                type="button"
                disabled={active}
                onClick={async () => {
                  await updateWorkspacePlan(uid, plan.key);
                  await onRefresh();
                }}
                className={active ? 'w-full py-2 rounded-lg text-xs font-semibold text-teal-700 dark:text-teal-400 bg-teal-50 dark:bg-teal-950/30 cursor-default' : `${btnPrimary} w-full justify-center`}
              >
                {active ? 'Current Plan' : 'Switch Plan'}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
