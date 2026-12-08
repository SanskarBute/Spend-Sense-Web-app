import { useCallback, useEffect, useState } from 'react';
import StudentView from './components/StudentView';
import EnterpriseView from './components/EnterpriseView';
import StartupView from './components/StartupView';
import type {
  ApiLogEntry,
  AppMode,
  EnterpriseTransaction,
  MainTab,
  StudentExpense,
  StudentStats,
  SubscriptionItem,
  VaultItem,
} from './types';

const HEATMAP_LEVELS = [
  'bg-light-surface-container-high dark:bg-dark-surface-container-highest',
  'bg-light-secondary-container dark:bg-dark-secondary-container',
  'bg-light-secondary dark:bg-dark-secondary',
  'bg-light-primary dark:bg-dark-primary',
];

export default function App() {
  const [mode, setMode] = useState<AppMode>('student');
  const [tab, setTab] = useState<MainTab>('dashboard');
  const [darkMode, setDarkMode] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [studentSubTab, setStudentSubTab] = useState<'log' | 'vault' | 'insights'>('log');
  const [enterpriseSubTab, setEnterpriseSubTab] = useState<'budgets' | 'receipts' | 'ar' | 'activity'>('budgets');
  const [startupSubTab, setStartupSubTab] = useState<'burn' | 'customers' | 'activity'>('burn');

  const [studentStats, setStudentStats] = useState<StudentStats>({
    streakDays: 14,
    streakPoints: 420,
    totalSaved: 246.5,
    budgetSpent: 672.0,
    budgetLimit: 800.0,
  });
  const [vaultItems, setVaultItems] = useState<VaultItem[]>([]);
  const [studentExpenses, setStudentExpenses] = useState<StudentExpense[]>([]);
  const [enterpriseTxs, setEnterpriseTxs] = useState<EnterpriseTransaction[]>([]);
  const [subscriptions, setSubscriptions] = useState<SubscriptionItem[]>([]);

  const [entDrawerOpen, setEntDrawerOpen] = useState(false);
  const [entFilter, setEntFilter] = useState<'all' | 'flagged' | 'approved'>('all');
  const [stuDrawerOpen, setStuDrawerOpen] = useState(false);
  const [stuFilter, setStuFilter] = useState<'all' | 'essential' | 'emotional'>('all');

  const [heatmapInfo, setHeatmapInfo] = useState(
    'Selected: Dec 7, 2026 • 2 mindful logs • 0 impulse buys • +30 Streak Points'
  );

  const [apiLogs, setApiLogs] = useState<ApiLogEntry[]>([
    { method: 'GET', path: '/api/v1/transactions/48h', status: 200, ms: 18, note: 'Loaded 5 recent ledger entries' },
    { method: 'GET', path: '/api/v1/subscriptions', status: 200, ms: 14, note: 'Loaded active recurring passes' },
  ]);

  const appendApiLog = useCallback(
    (method: string, path: string, status: number, ms: number, note: string) => {
      setApiLogs((prev) => [{ method, path, status, ms, note }, ...prev].slice(0, 20));
    },
    []
  );

  const loadSubscriptions = useCallback(async (targetMode: AppMode) => {
    const t0 = performance.now();
    try {
      const res = await fetch(`/api/v1/subscriptions?mode=${targetMode}`);
      if (res.ok) {
        const data = (await res.json()) as SubscriptionItem[];
        setSubscriptions(data);
        appendApiLog('GET', `/api/v1/subscriptions?mode=${targetMode}`, 200, Math.round(performance.now() - t0), `Loaded ${data.length} subscriptions`);
      }
    } catch {
      // ignore initial offline error
    }
  }, [appendApiLog]);

  useEffect(() => {
    async function bootstrap() {
      try {
        const [stuRes, txRes] = await Promise.all([
          fetch('/api/v1/student/state'),
          fetch('/api/v1/transactions/48h'),
        ]);
        if (stuRes.ok) {
          const stuData = await stuRes.json();
          if (stuData.stats) setStudentStats(stuData.stats);
          if (Array.isArray(stuData.vaultItems)) setVaultItems(stuData.vaultItems);
          if (Array.isArray(stuData.expenses)) setStudentExpenses(stuData.expenses);
        }
        if (txRes.ok) {
          const txData = (await txRes.json()) as EnterpriseTransaction[];
          setEnterpriseTxs(txData);
        }
      } catch {
        // ignore initial fetch errors
      }
      await loadSubscriptions('student');
    }
    bootstrap();
  }, [loadSubscriptions]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  useEffect(() => {
    const id = setInterval(() => {
      setVaultItems((prev) =>
        prev.map((item) => ({
          ...item,
          secondsLeft: item.secondsLeft > 0 ? item.secondsLeft - 1 : 0,
        }))
      );
    }, 1000);
    return () => clearInterval(id);
  }, []);

  function handleModeSwitch(nextMode: AppMode) {
    setMode(nextMode);
    loadSubscriptions(nextMode);
  }

  async function toggleSubscriptionStatus(id: string) {
    const t0 = performance.now();
    try {
      const res = await fetch(`/api/v1/subscriptions/${id}`, { method: 'PATCH' });
      const data = await res.json();
      const ms = Math.round(performance.now() - t0);
      if (res.ok && data.success) {
        setSubscriptions((prev) =>
          prev.map((s) => (s.id === id ? data.subscription : s))
        );
        appendApiLog(
          'PATCH',
          `/api/v1/subscriptions/${id}`,
          200,
          ms,
          `${data.subscription.name} marked ${data.subscription.status}`
        );
      }
    } catch {
      // ignore network error
    }
  }

  const subtitles: Record<AppMode, string> = {
    student: 'The Mindful Wallet',
    enterprise: 'Autonomous Finance & Compliance',
    startup: 'Zero-to-One AI Advisor',
  };

  const showHeatmap =
    tab === 'dashboard' &&
    ((mode === 'student' && studentSubTab === 'insights') ||
      (mode === 'enterprise' && enterpriseSubTab === 'activity') ||
      (mode === 'startup' && startupSubTab === 'activity'));

  const filteredEnterpriseTxs = enterpriseTxs.filter(
    (t) => entFilter === 'all' || t.status === entFilter
  );

  const filteredStudentExpenses = studentExpenses.filter((t) => {
    if (stuFilter === 'essential') return t.emotion === 'Essential';
    if (stuFilter === 'emotional') return t.emotion !== 'Essential';
    return true;
  });

  const activeSubTotal = subscriptions
    .filter((s) => s.status === 'Active')
    .reduce((sum, s) => sum + s.price, 0);

  return (
    <div className="min-h-screen flex flex-col bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface">
      {/* Persistent Top Navigation Bar */}
      <header className="sticky top-0 z-30 bg-light-surface-container-lowest dark:bg-dark-surface-container-low border-b border-light-outline-variant dark:border-dark-outline-variant">
        <div className="max-w-[1360px] mx-auto px-gutter-md md:px-gutter-lg py-gutter-sm flex flex-wrap items-center justify-between gap-gutter-sm">
          {/* Brand Mark */}
          <div className="flex items-center gap-gutter-sm">
            <div className="w-9 h-9 rounded-md bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-lg" aria-hidden="true">
                account_balance_wallet
              </span>
            </div>
            <div className="flex flex-col">
              <span className="font-headline text-lg font-semibold leading-tight">SpendSense</span>
              <span className="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {subtitles[mode]}
              </span>
            </div>
          </div>

          {/* 3-Segment Mode Switcher */}
          <div
            role="tablist"
            aria-label="Application Mode"
            className="order-3 md:order-2 w-full md:w-auto flex flex-wrap sm:flex-nowrap items-center justify-center p-gutter-xs rounded-lg sm:rounded-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant gap-gutter-xs"
          >
            {([
              { id: 'student', icon: 'school', label: 'Student & Personal' },
              { id: 'enterprise', icon: 'apartment', label: 'Company & Enterprise' },
              { id: 'startup', icon: 'rocket_launch', label: 'Startup Launchpad' },
            ] as const).map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={mode === item.id}
                onClick={() => handleModeSwitch(item.id)}
                className={`flex-1 md:flex-none inline-flex items-center justify-center gap-gutter-xs px-gutter-sm sm:px-gutter-md py-gutter-xs rounded-full font-body text-sm font-semibold transition-colors whitespace-nowrap ${
                  mode === item.id
                    ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                }`}
              >
                <span className="material-symbols-outlined text-base" aria-hidden="true">
                  {item.icon}
                </span>
                <span>{item.label}</span>
              </button>
            ))}
          </div>

          {/* Global Actions */}
          <div className="order-2 md:order-3 flex items-center gap-gutter-sm">
            {mode === 'student' && (
              <button
                type="button"
                onClick={() => setStuDrawerOpen(true)}
                className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container hover:opacity-90"
              >
                <span className="material-symbols-outlined text-base" aria-hidden="true">
                  receipt_long
                </span>
                <span className="hidden sm:inline text-sm font-semibold">48h Transactions</span>
                <span className="inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest text-light-on-surface dark:text-dark-on-surface font-mono text-xs tabular-nums">
                  {studentExpenses.length}
                </span>
              </button>
            )}

            {mode === 'enterprise' && (
              <button
                type="button"
                onClick={() => setEntDrawerOpen(true)}
                className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-light-tertiary dark:bg-dark-tertiary text-light-on-tertiary dark:text-dark-on-tertiary hover:opacity-90"
              >
                <span className="material-symbols-outlined text-base" aria-hidden="true">
                  history
                </span>
                <span className="hidden sm:inline text-sm font-semibold">Live 48h Feed</span>
                <span className="inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest text-light-on-surface dark:text-dark-on-surface font-mono text-xs tabular-nums">
                  {enterpriseTxs.length}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              aria-label="Toggle dark mode"
              className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant"
            >
              <span className="material-symbols-outlined text-lg" aria-hidden="true">
                {darkMode ? 'light_mode' : 'dark_mode'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setMobileNavOpen((o) => !o)}
              aria-label="Toggle navigation menu"
              className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant"
            >
              <span className="material-symbols-outlined text-lg" aria-hidden="true">
                menu
              </span>
            </button>
          </div>
        </div>

        {/* Sub-Navigation Tabs */}
        <nav
          aria-label="Section Navigation"
          className={`${mobileNavOpen ? 'block' : 'hidden'} md:block border-t border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low`}
        >
          <div className="max-w-[1360px] mx-auto px-gutter-md md:px-gutter-lg py-gutter-xs flex flex-wrap items-center gap-gutter-xs">
            {([
              { id: 'dashboard', icon: 'space_dashboard', label: 'Dashboard' },
              { id: 'subscriptions', icon: 'subscriptions', label: 'Subscriptions & Passes' },
              { id: 'backend', icon: 'api', label: 'API Explorer' },
            ] as const).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  setMobileNavOpen(false);
                }}
                className={`inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full text-sm font-semibold ${
                  tab === item.id
                    ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-primary dark:text-dark-primary border border-light-outline-variant dark:border-dark-outline-variant'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface'
                }`}
              >
                <span className="material-symbols-outlined text-base" aria-hidden="true">
                  {item.icon}
                </span>
                <span>{item.label}</span>
              </button>
            ))}
          </div>
        </nav>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-[1360px] w-full mx-auto px-gutter-md md:px-gutter-lg py-gutter-lg flex flex-col gap-gutter-lg">
        {tab === 'dashboard' && mode === 'student' && (
          <StudentView
            stats={studentStats}
            vaultItems={vaultItems}
            subTab={studentSubTab}
            onSubTabChange={setStudentSubTab}
            onOpen48h={() => setStuDrawerOpen(true)}
            onApiLog={appendApiLog}
            onExpenseLogged={(expense, nextStats) => {
              setStudentExpenses((prev) => [expense, ...prev]);
              setStudentStats(nextStats);
            }}
            onVaultLocked={(items, totalPoints) => {
              setVaultItems(items);
              setStudentStats((prev) => ({ ...prev, streakPoints: totalPoints }));
            }}
            onVaultVetoed={(items, nextStats) => {
              setVaultItems(items);
              setStudentStats(nextStats);
            }}
          />
        )}

        {tab === 'dashboard' && mode === 'enterprise' && (
          <EnterpriseView
            subTab={enterpriseSubTab}
            onSubTabChange={setEnterpriseSubTab}
            onTransactionsUpdated={setEnterpriseTxs}
            onApiLog={appendApiLog}
          />
        )}

        {tab === 'dashboard' && mode === 'startup' && (
          <StartupView
            subTab={startupSubTab}
            onSubTabChange={setStartupSubTab}
            onApiLog={appendApiLog}
          />
        )}

        {/* Shared Activity Heatmap */}
        {showHeatmap && (
          <section className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
            <header className="flex flex-wrap items-center justify-between gap-gutter-sm">
              <div>
                <h2 className="font-headline text-lg font-semibold">
                  Mindful Restraint &amp; Logging Activity
                </h2>
                <p className="text-sm text-light-on-surface-variant">
                  16-week daily behavioral pattern (tap any square to inspect)
                </p>
              </div>
              <div className="flex items-center gap-gutter-xs text-xs text-light-on-surface-variant">
                <span>Less</span>
                {HEATMAP_LEVELS.map((cls, i) => (
                  <span key={i} className={`w-3 h-3 rounded-sm ${cls}`} />
                ))}
                <span>More</span>
              </div>
            </header>

            <div className="heatmap-grid" role="grid" aria-label="Activity Heatmap">
              {Array.from({ length: 64 }, (_, i) => {
                const lvl = (i * 7 + 3) % 4;
                const logs = lvl + 1;
                return (
                  <button
                    key={i}
                    type="button"
                    aria-label={`Day ${i + 1}: ${logs} mindful actions`}
                    onClick={() =>
                      setHeatmapInfo(
                        `Day #${i + 1} • ${logs} verified logs • ${
                          logs > 2 ? '0 impulse buys • +40 pts' : 'On track • +20 pts'
                        }`
                      )
                    }
                    className={`h-5 rounded-sm ${HEATMAP_LEVELS[lvl]} hover:opacity-80 transition-opacity`}
                  />
                );
              })}
            </div>
            <p className="font-mono text-xs text-light-on-surface-variant tabular-nums">{heatmapInfo}</p>
          </section>
        )}

        {/* Tab 2: Subscriptions */}
        {tab === 'subscriptions' && (
          <section className="flex flex-col gap-gutter-lg">
            <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant rounded-lg p-gutter-lg flex flex-wrap items-center justify-between gap-gutter-md">
              <div>
                <h1 className="font-headline text-[28px] font-semibold">
                  Subscription &amp; Premium Pass Manager
                </h1>
                <p className="text-sm text-light-on-surface-variant">
                  {mode === 'student'
                    ? 'Track recurring student passes, .edu discounts, and renewal alerts.'
                    : mode === 'enterprise'
                    ? 'Track corporate SaaS licenses, unused seats, and renewal alerts.'
                    : 'Track startup SaaS credits, API plans, and early burn renewals.'}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs text-light-on-surface-variant">Monthly Recurring</p>
                <p className="font-headline text-[22px] font-semibold text-light-primary dark:text-dark-primary tabular-nums">
                  ${activeSubTotal.toFixed(2)} / mo
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
              {subscriptions.map((s) => (
                <div
                  key={s.id}
                  className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant rounded-lg p-gutter-lg flex items-center justify-between gap-gutter-md"
                >
                  <div className="flex flex-col gap-gutter-xs">
                    <div className="flex items-center gap-gutter-xs">
                      <p className="text-base font-semibold">{s.name}</p>
                      {s.alert && (
                        <span className="px-gutter-sm py-0.5 rounded-full bg-warning-container text-on-warning-container text-xs font-medium">
                          Renewing Soon
                        </span>
                      )}
                    </div>
                    <p className="font-mono text-xs text-light-on-surface-variant">
                      {s.renewal} • {s.status}
                    </p>
                  </div>
                  <div className="flex items-center gap-gutter-sm">
                    <span className="font-mono text-base font-semibold tabular-nums">
                      ${s.price.toFixed(2)}
                    </span>
                    <button
                      type="button"
                      onClick={() => toggleSubscriptionStatus(s.id)}
                      className="px-gutter-md py-gutter-xs rounded-full border border-light-outline-variant text-xs font-medium"
                    >
                      {s.status === 'Active' ? 'Cancel / Downgrade' : 'Reactivate'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Tab 3: Backend & API Reference */}
        {tab === 'backend' && (
          <section className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
            <header>
              <h1 className="font-headline text-[28px] font-semibold">
                SpendSense Express + Gemini API Endpoints
              </h1>
              <p className="text-sm text-light-on-surface-variant">
                Live server routes backed by Node.js, Express, CORS, and the Gemini SDK.
              </p>
            </header>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg">
              <div className="lg:col-span-6 flex flex-col gap-gutter-sm">
                <h2 className="font-headline text-lg font-semibold">Core Endpoints</h2>
                <div className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant p-gutter-md font-mono text-xs flex flex-col gap-gutter-xs">
                  <div><span className="text-light-primary font-semibold">POST</span> /api/v1/expenses — Financial Therapist analysis</div>
                  <div><span className="text-light-primary font-semibold">POST</span> /api/v1/vault/lock — 24h Cooldown timer + 50 pts</div>
                  <div><span className="text-light-primary font-semibold">POST</span> /api/v1/ai/vision-extract — Receipt Vision OCR</div>
                  <div><span className="text-light-primary font-semibold">POST</span> /api/v1/policy/audit — $50/person Client Meals rule</div>
                  <div><span className="text-light-primary font-semibold">POST</span> /api/v1/invoices/chase — Polite Pitbull AR draft</div>
                  <div><span className="text-light-primary font-semibold">POST</span> /api/v1/startup/generate-plan — 7-step India checklist</div>
                  <div><span className="text-light-primary font-semibold">POST</span> /api/v1/startup/cold-pitch — Startup cold pitch email</div>
                  <div><span className="text-light-secondary font-semibold">GET </span> /api/v1/transactions/48h — Recent enterprise ledger</div>
                  <div><span className="text-light-secondary font-semibold">GET </span> /api/v1/subscriptions — Active recurring passes</div>
                </div>
              </div>

              <div className="lg:col-span-6 flex flex-col gap-gutter-sm">
                <h2 className="font-headline text-lg font-semibold">Recent API Responses</h2>
                <div className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant p-gutter-md font-mono text-xs flex flex-col gap-gutter-xs max-h-64 overflow-y-auto">
                  {apiLogs.map((l, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between gap-gutter-sm border-b border-light-outline-variant pb-1"
                    >
                      <span>
                        <strong className="text-light-primary dark:text-dark-primary">{l.method}</strong> {l.path} — {l.note}
                      </span>
                      <span
                        className={`tabular-nums shrink-0 ${
                          l.status >= 400 ? 'text-light-error dark:text-dark-error' : 'text-success'
                        }`}
                      >
                        {l.status} ({l.ms}ms)
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>
        )}
      </main>

      {/* Enterprise 48h Slide-Over Drawer */}
      {entDrawerOpen && (
        <div
          onClick={() => setEntDrawerOpen(false)}
          className="fixed inset-0 z-40 bg-light-on-surface/30 dark:bg-dark-surface-container-lowest/60"
        />
      )}
      <aside
        aria-label="Live 48-Hour Company Transactions"
        className={`fixed top-0 right-0 z-50 h-full w-full max-w-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border-l border-light-outline-variant transform transition-transform duration-300 flex flex-col ${
          entDrawerOpen ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        <header className="p-gutter-lg border-b border-light-outline-variant flex items-center justify-between gap-gutter-sm">
          <div>
            <h2 className="font-headline text-lg font-semibold">Live 48-Hour Feed</h2>
            <p className="text-xs text-light-on-surface-variant">Company Head real-time chronological ledger</p>
          </div>
          <button
            type="button"
            onClick={() => setEntDrawerOpen(false)}
            aria-label="Close 48-hour feed"
            className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant"
          >
            <span className="material-symbols-outlined text-base">close</span>
          </button>
        </header>

        <div className="px-gutter-lg py-gutter-sm border-b border-light-outline-variant flex items-center gap-gutter-xs">
          {([
            ['all', 'All'],
            ['flagged', 'Policy Flagged'],
            ['approved', 'Verified'],
          ] as const).map(([f, label]) => (
            <button
              key={f}
              type="button"
              onClick={() => setEntFilter(f)}
              className={`px-gutter-sm py-1 rounded-full text-xs font-medium ${
                entFilter === f
                  ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                  : 'bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-gutter-lg flex flex-col gap-gutter-sm">
          {filteredEnterpriseTxs.map((t, idx) => (
            <div
              key={idx}
              className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant p-gutter-md flex flex-col gap-gutter-xs"
            >
              <div className="flex items-center justify-between gap-gutter-xs">
                <span className="font-mono text-xs text-light-on-surface-variant tabular-nums">{t.time}</span>
                <span
                  className={`px-gutter-sm py-0.5 rounded-full text-xs font-medium ${
                    t.status === 'flagged'
                      ? 'bg-light-error-container text-light-on-error-container'
                      : 'bg-success-container text-on-success-container'
                  }`}
                >
                  {t.status === 'flagged' ? 'Policy Flag' : 'Verified'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-gutter-xs">
                <p className="text-sm font-semibold">{t.vendor}</p>
                <span className="font-mono text-base font-semibold tabular-nums">${t.amount.toFixed(2)}</span>
              </div>
              <p className="text-xs text-light-primary dark:text-dark-primary">{t.employee}</p>
              <p className="text-sm text-light-on-surface-variant">{t.reason}</p>
            </div>
          ))}
        </div>
      </aside>

      {/* Student 48h Slide-Over Drawer */}
      {stuDrawerOpen && (
        <div
          onClick={() => setStuDrawerOpen(false)}
          className="fixed inset-0 z-40 bg-light-on-surface/30 dark:bg-dark-surface-container-lowest/60"
        />
      )}
      <aside
        aria-label="Student 48-Hour Transactions"
        className={`fixed top-0 right-0 z-50 h-full w-full max-w-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border-l border-light-outline-variant transform transition-transform duration-300 flex flex-col ${
          stuDrawerOpen ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        <header className="p-gutter-lg border-b border-light-outline-variant flex items-center justify-between gap-gutter-sm">
          <div>
            <h2 className="font-headline text-lg font-semibold">48-Hour Student Transactions</h2>
            <p className="text-xs text-light-on-surface-variant">Maya&apos;s recent mindful logs &amp; emotional triggers</p>
          </div>
          <button
            type="button"
            onClick={() => setStuDrawerOpen(false)}
            aria-label="Close student 48-hour transactions"
            className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant"
          >
            <span className="material-symbols-outlined text-base">close</span>
          </button>
        </header>

        <div className="px-gutter-lg py-gutter-sm border-b border-light-outline-variant flex items-center gap-gutter-xs">
          {([
            ['all', 'All'],
            ['essential', 'Essential'],
            ['emotional', 'Emotional'],
          ] as const).map(([f, label]) => (
            <button
              key={f}
              type="button"
              onClick={() => setStuFilter(f)}
              className={`px-gutter-sm py-1 rounded-full text-xs font-medium ${
                stuFilter === f
                  ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                  : 'bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-gutter-lg flex flex-col gap-gutter-sm">
          {filteredStudentExpenses.map((t) => (
            <div
              key={t.id}
              className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant p-gutter-md flex flex-col gap-gutter-xs"
            >
              <div className="flex items-center justify-between gap-gutter-xs">
                <span className="font-mono text-xs text-light-on-surface-variant tabular-nums">{t.time}</span>
                <span
                  className={`px-gutter-sm py-0.5 rounded-full text-xs font-medium ${
                    t.emotion === 'Essential'
                      ? 'bg-success-container text-on-success-container'
                      : 'bg-warning-container text-on-warning-container'
                  }`}
                >
                  {t.emotion}
                </span>
              </div>
              <div className="flex items-center justify-between gap-gutter-xs">
                <p className="text-sm font-semibold">{t.category}</p>
                <span className="font-mono text-base font-semibold tabular-nums">${t.amount.toFixed(2)}</span>
              </div>
              <p className="text-xs text-light-primary dark:text-dark-primary">{t.rail}</p>
              <p className="text-sm text-light-on-surface-variant">&ldquo;{t.justification}&rdquo;</p>
            </div>
          ))}
        </div>
      </aside>
    </div>
  );
}
