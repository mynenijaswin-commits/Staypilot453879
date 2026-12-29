import type { Booking, CurrencyCode, Expense, MaintenanceItem, Property, Room, TaskItem } from '../types';

export function formatMoney(amount: number, currency: CurrencyCode = 'USD'): string {
  const num = Number.isFinite(amount) ? amount : 0;
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      maximumFractionDigits: currency === 'JPY' ? 0 : 2,
    }).format(num);
  } catch {
    return `${currency} ${num.toFixed(2)}`;
  }
}

export function generateBookingRef(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return `SP-${out}`;
}

export function computeNights(checkIn: string, checkOut: string): number {
  if (!checkIn || !checkOut) return 1;
  const start = new Date(`${checkIn}T00:00:00`);
  const end = new Date(`${checkOut}T00:00:00`);
  const diff = Math.round((end.getTime() - start.getTime()) / 86400000);
  return Math.max(1, Math.min(365, Number.isFinite(diff) ? diff : 1));
}

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function addDaysIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export function labelize(raw: string): string {
  return raw
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function buildOperationalSnapshot(params: {
  orgName: string;
  activeProperty: Property | null;
  properties: Property[];
  rooms: Room[];
  bookings: Booking[];
  expenses: Expense[];
  tasks: TaskItem[];
  maintenance: MaintenanceItem[];
}): string {
  const { orgName, activeProperty, properties, rooms, bookings, expenses, tasks, maintenance } = params;
  const scopeProps = activeProperty ? [activeProperty] : properties;
  const propIds = new Set(scopeProps.map((p) => p.id));
  const f = <T extends { propertyId: string }>(arr: T[]) =>
    activeProperty ? arr.filter((x) => propIds.has(x.propertyId)) : arr;

  const sRooms = f(rooms);
  const sBookings = f(bookings);
  const sExpenses = f(expenses);
  const sTasks = f(tasks);
  const sMaint = f(maintenance);
  const active = sBookings.filter((b) => !['cancelled', 'no_show'].includes(b.status));
  const gross = active.reduce((s, b) => s + b.totalPrice, 0);
  const paid = active.reduce((s, b) => s + b.paidAmount, 0);
  const exp = sExpenses.reduce((s, e) => s + e.amount, 0);
  const nights = active.reduce((s, b) => s + Math.max(1, b.nights), 0);
  const availRoomDays = Math.max(1, sRooms.length * 30);
  const occ = Math.min(100, Math.round((nights / availRoomDays) * 100));
  const adr = nights > 0 ? Math.round((gross / nights) * 100) / 100 : 0;
  const revpar = Math.round((gross / availRoomDays) * 100) / 100;
  const cur = activeProperty?.currency || properties[0]?.currency || 'USD';
  const openTasks = sTasks.filter((t) => t.status !== 'completed').length;
  const openMaint = sMaint.filter((m) => m.status !== 'resolved').length;

  return [
    `Organization: ${orgName}`,
    `Scope: ${activeProperty ? activeProperty.name : `All ${properties.length} properties`} (${cur})`,
    `Rooms: ${sRooms.length} | Active bookings: ${active.length} | Cancelled/No-show: ${sBookings.length - active.length}`,
    `Gross Revenue: ${cur} ${gross.toFixed(2)} | Collected: ${cur} ${paid.toFixed(2)} | Balance Due: ${cur} ${Math.max(0, gross - paid).toFixed(2)}`,
    `Expenses: ${cur} ${exp.toFixed(2)} | Net Profit: ${cur} ${(gross - exp).toFixed(2)}`,
    `Occupancy ~${occ}% | ADR: ${cur} ${adr} | RevPAR: ${cur} ${revpar}`,
    `Open tasks: ${openTasks} | Open maintenance: ${openMaint}`,
  ].join('\n');
}

export function downloadFinanceCsv(bookings: Booking[], expenses: Expense[]) {
  const safeCell = (val: unknown) => {
    let s = String(val ?? '');
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return `"${s.replace(/"/g, '""')}"`;
  };
  const rows: unknown[][] = [
    ['Type', 'Date', 'Reference / Title', 'Guest / Category', 'Channel', 'Status', 'Total', 'Paid'],
    ...bookings.map((b) => [
      'Booking',
      b.checkInDate,
      b.reference,
      b.guestName,
      b.source,
      b.status,
      b.totalPrice,
      b.paidAmount,
    ]),
    ...expenses.map((e) => [
      'Expense',
      e.incurredAt,
      e.title,
      e.categoryName,
      '',
      'paid',
      e.amount,
      e.amount,
    ]),
  ];
  const csv = rows.map((r) => r.map(safeCell).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `staypilot-finances-${todayIso()}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
