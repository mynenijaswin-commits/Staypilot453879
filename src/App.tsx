import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Building2,
  LayoutDashboard,
  BedDouble,
  CalendarCheck,
  Users,
  QrCode,
  CheckSquare,
  UserCheck,
  Wallet,
  LineChart,
  Settings,
  Search,
  Moon,
  Sun,
  HelpCircle,
  LogOut,
  Menu,
  X,
  Plus,
  Wand2,
} from 'lucide-react';
import { auth, logOutUser } from './firebase';
import { loadWorkspaceData, seedStarterWorkspace } from './lib/dataService';
import { buildOperationalSnapshot, formatMoney, labelize } from './lib/format';
import { AuthGate } from './components/AuthGate';
import { AiCopilotModal } from './components/AiCopilotModal';
import { HelpChatDrawer } from './components/HelpChatDrawer';
import { QrCheckInView } from './components/QrCheckInView';
import { AnalyticsView } from './components/AnalyticsView';
import { BookingsView, GuestsView, PropertiesView, RoomsView } from './components/OperationsViews';
import { BillingView, FinancesView, StaffView, TasksView } from './components/ManagementViews';
import type { NavSection, WorkspaceData } from './types';

const NAV_ITEMS: Array<{ id: NavSection; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'properties', label: 'Properties', icon: Building2 },
  { id: 'rooms', label: 'Rooms & Beds', icon: BedDouble },
  { id: 'bookings', label: 'Bookings', icon: CalendarCheck },
  { id: 'guests', label: 'Guests', icon: Users },
  { id: 'qr', label: 'QR Check-In', icon: QrCode },
  { id: 'tasks', label: 'Tasks', icon: CheckSquare },
  { id: 'staff', label: 'Staff', icon: UserCheck },
  { id: 'finances', label: 'Finances', icon: Wallet },
  { id: 'analytics', label: 'Analytics', icon: LineChart },
  { id: 'billing', label: 'Workspace', icon: Settings },
];

const EMPTY_DATA: WorkspaceData = {
  profile: null,
  properties: [],
  rooms: [],
  beds: [],
  guests: [],
  bookings: [],
  staff: [],
  expenses: [],
  tasks: [],
  maintenance: [],
};

export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [data, setData] = useState<WorkspaceData>(EMPTY_DATA);
  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState('');
  const [section, setSection] = useState<NavSection>('dashboard');
  const [activePropertyId, setActivePropertyId] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [dark, setDark] = useState(() => localStorage.getItem('staypilot:theme') === 'dark');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [copilotOpen, setCopilotOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [seeding, setSeeding] = useState(false);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem('staypilot:theme', dark ? 'dark' : 'light');
  }, [dark]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const refresh = useCallback(async () => {
    if (!user) return;
    setLoadingData(true);
    setDataError('');
    try {
      const loaded = await loadWorkspaceData({
        uid: user.uid,
        email: user.email,
        displayName: user.displayName,
      });
      setData(loaded);
      setActivePropertyId((prev) =>
        prev && loaded.properties.some((p) => p.id === prev) ? prev : ''
      );
    } catch (err) {
      let msg = err instanceof Error ? err.message : 'Failed to load workspace.';
      try {
        const parsed = JSON.parse(msg) as { error?: string };
        if (parsed.error) msg = parsed.error;
      } catch {
        // raw
      }
      setDataError(msg);
    } finally {
      setLoadingData(false);
    }
  }, [user]);

  useEffect(() => {
    if (authReady && user) {
      void refresh();
    } else if (!user) {
      setData(EMPTY_DATA);
    }
  }, [authReady, user, refresh]);

  const activeProperty = useMemo(
    () => data.properties.find((p) => p.id === activePropertyId) || null,
    [data.properties, activePropertyId]
  );

  const currency = activeProperty?.currency || data.profile?.defaultCurrency || 'USD';

  const snapshot = useMemo(
    () =>
      buildOperationalSnapshot({
        orgName: data.profile?.orgName || 'StayPilot',
        activeProperty,
        properties: data.properties,
        rooms: data.rooms,
        bookings: data.bookings,
        expenses: data.expenses,
        tasks: data.tasks,
        maintenance: data.maintenance,
      }),
    [data, activeProperty]
  );

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-sm text-slate-500">
        Loading StayPilot…
      </div>
    );
  }

  if (!user) return <AuthGate />;

  const scopedRooms = activePropertyId ? data.rooms.filter((r) => r.propertyId === activePropertyId) : data.rooms;
  const scopedBookings = activePropertyId ? data.bookings.filter((b) => b.propertyId === activePropertyId) : data.bookings;
  const scopedExpenses = activePropertyId ? data.expenses.filter((e) => e.propertyId === activePropertyId) : data.expenses;
  const scopedTasks = activePropertyId ? data.tasks.filter((t) => t.propertyId === activePropertyId) : data.tasks;
  const activeBookings = scopedBookings.filter((b) => !['cancelled', 'no_show'].includes(b.status));
  const grossRevenue = activeBookings.reduce((s, b) => s + b.totalPrice, 0);
  const collected = activeBookings.reduce((s, b) => s + b.paidAmount, 0);
  const openTasksCount = scopedTasks.filter((t) => t.status !== 'completed').length;
  const totalNights = activeBookings.reduce((s, b) => s + Math.max(1, b.nights), 0);
  const occRate = scopedRooms.length > 0 ? Math.min(100, (totalNights / (scopedRooms.length * 30)) * 100) : 0;

  async function handleSeedSample() {
    if (!user || seeding) return;
    setSeeding(true);
    try {
      await seedStarterWorkspace(user.uid);
      await refresh();
    } finally {
      setSeeding(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-60 bg-[#0b192c] text-slate-200 flex flex-col border-r border-slate-800 transition-transform lg:translate-x-0 lg:static lg:shrink-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-5 flex items-center justify-between border-b border-white/10">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-teal-600 flex items-center justify-center shrink-0">
              <Building2 className="w-4 h-4 text-white" />
            </div>
            <span className="text-base font-bold tracking-tight text-white truncate">StayPilot</span>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close navigation"
            className="lg:hidden p-1 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-0.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setSection(item.id);
                  setSidebarOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-teal-600 text-white'
                    : 'text-slate-300 hover:bg-white/5 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-white/10 space-y-1">
          <button
            type="button"
            onClick={() => setCopilotOpen(true)}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium text-teal-300 hover:bg-white/5 cursor-pointer whitespace-nowrap"
          >
            <Wand2 className="w-4 h-4 shrink-0" />
            AI Copilot
          </button>
          <button
            type="button"
            onClick={() => void logOutUser()}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-slate-400 hover:text-white hover:bg-white/5 cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            Sign Out
          </button>
        </div>
      </aside>

      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-950/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
              className="lg:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
            >
              <Menu className="w-4 h-4" />
            </button>

            <select
              aria-label="Select active property"
              value={activePropertyId}
              onChange={(e) => setActivePropertyId(e.target.value)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-100 max-w-[190px] truncate"
            >
              <option value="">All properties ({data.properties.length})</option>
              {data.properties.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>

            <div className="relative hidden md:block w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search bookings, guests…"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500/40"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setDark((d) => !d)}
              aria-label="Toggle theme"
              className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => setHelpOpen(true)}
              aria-label="Open Assistant"
              className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <HelpCircle className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setSection('billing')}
              className="hidden sm:flex items-center gap-2 pl-2 pr-3 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <span className="w-7 h-7 rounded-full bg-[#0b192c] dark:bg-teal-600 text-white text-xs font-semibold flex items-center justify-center shrink-0">
                {(user.displayName || user.email || 'U').slice(0, 1).toUpperCase()}
              </span>
              <span className="text-xs font-medium text-slate-700 dark:text-slate-200 max-w-[120px] truncate">
                {user.displayName || user.email}
              </span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1400px] w-full mx-auto">
          {dataError && (
            <div className="mb-6 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs text-red-700 dark:text-red-300">
              {dataError}
            </div>
          )}

          {loadingData && data.properties.length === 0 && !data.profile ? (
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-28 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse" />
              ))}
            </div>
          ) : section === 'dashboard' ? (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                    {activeProperty ? activeProperty.name : 'Portfolio Dashboard'}
                  </h1>
                  <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                    {data.profile?.orgName || 'StayPilot'} · {labelize(data.profile?.planKey || 'professional')} plan
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setCopilotOpen(true)}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Wand2 className="w-4 h-4 text-teal-600" /> AI Copilot
                  </button>
                  <button
                    type="button"
                    onClick={() => setSection(data.properties.length ? 'bookings' : 'properties')}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0b192c] dark:bg-teal-600 text-white text-sm font-medium hover:opacity-90 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                    {data.properties.length ? 'New Booking' : 'Add Property'}
                  </button>
                </div>
              </div>

              {data.properties.length === 0 && (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900 dark:text-white">Your new Firebase workspace is ready</h2>
                    <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                      Add your own property, or load a starter sample (1 hotel, 2 rooms, 1 bed, 1 guest, 1 booking, 1 expense, 1 task) to explore immediately.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={seeding}
                    onClick={() => void handleSeedSample()}
                    className="px-4 py-2 rounded-lg bg-teal-600 text-white text-sm font-medium hover:bg-teal-700 disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {seeding ? 'Loading Sample…' : 'Load Starter Sample'}
                  </button>
                </div>
              )}

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  { label: 'Gross Revenue', value: formatMoney(grossRevenue, currency), note: `${activeBookings.length} active bookings` },
                  { label: 'Collected Revenue', value: formatMoney(collected, currency), note: `${formatMoney(Math.max(0, grossRevenue - collected), currency)} balance due` },
                  { label: 'Occupancy', value: `${occRate.toFixed(1)}%`, note: `${scopedRooms.length} rooms tracked` },
                  { label: 'Open Tasks', value: String(openTasksCount), note: `${data.guests.length} guests in directory` },
                ].map((k) => (
                  <div key={k.label} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{k.label}</div>
                    <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1.5">{k.value}</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">{k.note}</div>
                  </div>
                ))}
              </div>

              <div className="grid lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Recent Reservations</h2>
                    <button type="button" onClick={() => setSection('bookings')} className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline cursor-pointer">
                      View all
                    </button>
                  </div>
                  {scopedBookings.length === 0 ? (
                    <p className="p-8 text-center text-sm text-slate-500">No reservations yet.</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                          {scopedBookings.slice(0, 6).map((b) => (
                            <tr key={b.id}>
                              <td className="px-5 py-3 font-mono text-xs font-semibold text-slate-900 dark:text-white whitespace-nowrap">{b.reference}</td>
                              <td className="px-5 py-3">
                                <div className="font-medium text-slate-900 dark:text-white">{b.guestName}</div>
                                <div className="text-xs text-slate-500">{b.roomLabel} · {b.checkInDate} → {b.checkOutDate}</div>
                              </td>
                              <td className="px-5 py-3 text-xs text-slate-600 dark:text-slate-300">{labelize(b.status)}</td>
                              <td className="px-5 py-3 text-right font-mono tabular-nums text-xs text-slate-900 dark:text-white">{formatMoney(b.totalPrice, currency)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Quick Actions</h2>
                  {[
                    { label: 'Scan Guest QR Pass', target: 'qr' as NavSection },
                    { label: 'Manage Guest Directory', target: 'guests' as NavSection },
                    { label: 'Update Room Status', target: 'rooms' as NavSection },
                    { label: 'Review Analytics & Forecast', target: 'analytics' as NavSection },
                    { label: 'Export Finance Ledger', target: 'finances' as NavSection },
                  ].map((qa) => (
                    <button
                      key={qa.label}
                      type="button"
                      onClick={() => setSection(qa.target)}
                      className="w-full text-left px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                      {qa.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : section === 'properties' ? (
            <PropertiesView
              uid={user.uid}
              properties={data.properties}
              rooms={data.rooms}
              bookings={data.bookings}
              onSelectProperty={(id) => {
                setActivePropertyId(id);
                setSection('dashboard');
              }}
              onRefresh={refresh}
            />
          ) : section === 'rooms' ? (
            <RoomsView
              uid={user.uid}
              properties={data.properties}
              activePropertyId={activePropertyId}
              rooms={data.rooms}
              beds={data.beds}
              onRefresh={refresh}
            />
          ) : section === 'bookings' ? (
            <BookingsView
              uid={user.uid}
              properties={data.properties}
              activePropertyId={activePropertyId}
              rooms={data.rooms}
              beds={data.beds}
              guests={data.guests}
              bookings={data.bookings}
              searchQuery={searchQuery}
              onRefresh={refresh}
            />
          ) : section === 'guests' ? (
            <GuestsView
              uid={user.uid}
              guests={data.guests}
              bookings={data.bookings}
              searchQuery={searchQuery}
              onRefresh={refresh}
            />
          ) : section === 'qr' ? (
            <QrCheckInView
              uid={user.uid}
              guests={data.guests}
              bookings={data.bookings}
              properties={data.properties}
              onRefresh={refresh}
            />
          ) : section === 'tasks' ? (
            <TasksView
              uid={user.uid}
              properties={data.properties}
              activePropertyId={activePropertyId}
              tasks={data.tasks}
              maintenance={data.maintenance}
              onRefresh={refresh}
            />
          ) : section === 'staff' ? (
            <StaffView
              uid={user.uid}
              properties={data.properties}
              activePropertyId={activePropertyId}
              staff={data.staff}
              onRefresh={refresh}
            />
          ) : section === 'finances' ? (
            <FinancesView
              uid={user.uid}
              currency={currency}
              properties={data.properties}
              activePropertyId={activePropertyId}
              bookings={data.bookings}
              expenses={data.expenses}
              onRefresh={refresh}
            />
          ) : section === 'analytics' ? (
            <AnalyticsView
              currency={currency}
              properties={data.properties}
              rooms={scopedRooms}
              bookings={scopedBookings}
              expenses={scopedExpenses}
            />
          ) : data.profile ? (
            <BillingView uid={user.uid} profile={data.profile} onRefresh={refresh} />
          ) : null}
        </main>
      </div>

      <AiCopilotModal
        open={copilotOpen}
        onClose={() => setCopilotOpen(false)}
        planKey={data.profile?.planKey || 'professional'}
        snapshot={snapshot}
      />

      <HelpChatDrawer
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        pageContext={section}
        planKey={data.profile?.planKey || 'professional'}
        snapshot={snapshot}
      />
    </div>
  );
}

export default App;
