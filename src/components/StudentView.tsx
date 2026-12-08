import { useState, type FormEvent } from 'react';
import type { StudentExpense, StudentStats, VaultItem } from '../types';

interface StudentViewProps {
  stats: StudentStats;
  vaultItems: VaultItem[];
  onExpenseLogged: (expense: StudentExpense, nextStats: StudentStats) => void;
  onVaultLocked: (items: VaultItem[], totalPoints: number) => void;
  onVaultVetoed: (items: VaultItem[], nextStats: StudentStats) => void;
  onOpen48h: () => void;
  onApiLog: (method: string, path: string, status: number, ms: number, note: string) => void;
  subTab: 'log' | 'vault' | 'insights';
  onSubTabChange: (tab: 'log' | 'vault' | 'insights') => void;
}

const VOICE_SAMPLES = [
  'Bought a large pizza because I was stressed about my midterm',
  'Grabbed iced coffee with friends after lab because of FOMO',
  'Ordered late night snacks while studying for algorithms',
];

const NUDGES = [
  {
    spot: '$15.00 • 6 min',
    altName: 'Campus Canteen',
    altInfo: '$5.00 • 2 min walk',
    save: 'Save $10.00',
    desc: 'You spent $15.00 on a burger at Union Grill. The Campus Canteen is a 2-minute walk away (0.1 mi) and costs $5.00.',
  },
  {
    spot: '$6.50 • 5 min',
    altName: 'Engineering Hall Brew Bar',
    altInfo: '$2.50 • 1 min walk',
    save: 'Save $4.00',
    desc: 'You logged $6.50 for an iced latte. The Engineering Hall Brew Bar is 150m away and offers student coffee for $2.50.',
  },
];

const CATEGORY_SPEND = [
  { label: 'Food', essential: 140, emotional: 88 },
  { label: 'Transport', essential: 82, emotional: 24 },
  { label: 'Retail', essential: 45, emotional: 95 },
  { label: 'Groceries', essential: 120, emotional: 18 },
  { label: 'Social', essential: 20, emotional: 40 },
];

function formatTimer(sec: number): string {
  const h = String(Math.floor(sec / 3600)).padStart(2, '0');
  const m = String(Math.floor((sec % 3600) / 60)).padStart(2, '0');
  const s = String(sec % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

export default function StudentView({
  stats,
  vaultItems,
  onExpenseLogged,
  onVaultLocked,
  onVaultVetoed,
  onOpen48h,
  onApiLog,
  subTab,
  onSubTabChange,
}: StudentViewProps) {
  const [amount, setAmount] = useState('15.00');
  const [category, setCategory] = useState('Food & Late Night');
  const [rail, setRail] = useState('Apple Pay');
  const [justification, setJustification] = useState('');
  const [justError, setJustError] = useState(false);
  const [logging, setLogging] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);

  const [voiceListening, setVoiceListening] = useState(false);
  const [voiceIdx, setVoiceIdx] = useState(0);

  const [splitEnabled, setSplitEnabled] = useState(false);
  const [selectedMates, setSelectedMates] = useState<string[]>(['Alex', 'Sam']);

  const [activeEmotion, setActiveEmotion] = useState('Stress');
  const [therapistMessage, setTherapistMessage] = useState(
    '"I see you spent $20.00 on late-night food because you were stressed about your midterm. Totally understandable during midterms, but that\'s 3 times this week. How about a walk outside or a free campus study group next time?"'
  );
  const [therapistInput, setTherapistInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);

  const [vaultName, setVaultName] = useState('');
  const [vaultPrice, setVaultPrice] = useState('');
  const [nudgeIdx, setNudgeIdx] = useState(0);

  const budgetPct = Math.min(100, Math.round((stats.budgetSpent / stats.budgetLimit) * 100));
  const budgetRemaining = Math.max(0, stats.budgetLimit - stats.budgetSpent);

  const parsedAmt = parseFloat(amount || '15') || 15;
  const splitWays = selectedMates.length + 1;
  const splitEach = (parsedAmt / splitWays).toFixed(2);

  function simulateVoiceNote() {
    setVoiceListening(true);
    setTimeout(() => {
      setJustification(VOICE_SAMPLES[voiceIdx % VOICE_SAMPLES.length]);
      setVoiceIdx((i) => i + 1);
      setVoiceListening(false);
      setJustError(false);
    }, 400);
  }

  function toggleMate(name: string) {
    setSelectedMates((prev) =>
      prev.includes(name) ? prev.filter((m) => m !== name) : [...prev, name]
    );
  }

  async function handleLogExpense(e: FormEvent) {
    e.preventDefault();
    const trimmed = justification.trim();
    const numAmt = parseFloat(amount);
    if (!trimmed) {
      setJustError(true);
      return;
    }
    if (!Number.isFinite(numAmt) || numAmt <= 0) return;

    setLogging(true);
    setApiError(null);
    const t0 = performance.now();
    try {
      const res = await fetch('/api/v1/expenses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount: numAmt, category, rail, justification: trimmed }),
      });
      const data = await res.json();
      const ms = Math.round(performance.now() - t0);
      if (!res.ok || !data.success) {
        onApiLog('POST', '/api/v1/expenses', res.status, ms, data.error || 'Request failed');
        setApiError(data.error || 'Could not analyze expense with Gemini.');
        return;
      }

      onApiLog(
        'POST',
        '/api/v1/expenses',
        200,
        ms,
        `Logged $${numAmt.toFixed(2)} (${category}) tagged ${data.emotion}`
      );
      setActiveEmotion(data.emotion);
      setTherapistMessage(`"${data.therapistResponse}"`);
      setSuccessBanner(`Logged $${numAmt.toFixed(2)} (${category}) • Tagged ${data.emotion}`);
      setJustification('');
      setJustError(false);
      onExpenseLogged(data.expense, data.stats);
      setTimeout(() => setSuccessBanner(null), 5000);
    } catch {
      setApiError('Network error reaching SpendSense backend.');
    } finally {
      setLogging(false);
    }
  }

  async function handleTherapistReply(e: FormEvent) {
    e.preventDefault();
    const msg = therapistInput.trim();
    if (!msg) return;
    setChatLoading(true);
    setApiError(null);
    const t0 = performance.now();
    try {
      const res = await fetch('/api/v1/ai/therapist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: msg }),
      });
      const data = await res.json();
      const ms = Math.round(performance.now() - t0);
      if (!res.ok || !data.success) {
        onApiLog('POST', '/api/v1/ai/therapist', res.status, ms, data.error || 'Therapist error');
        setApiError(data.error || 'Unable to reach Financial Therapist.');
        return;
      }
      onApiLog('POST', '/api/v1/ai/therapist', 200, ms, 'Gemini Financial Therapist replied');
      setTherapistMessage(`"${data.reply}"`);
      setTherapistInput('');
    } catch {
      setApiError('Network error reaching Financial Therapist.');
    } finally {
      setChatLoading(false);
    }
  }

  async function lockItemInVault(itemName: string, price: number) {
    setApiError(null);
    const t0 = performance.now();
    try {
      const res = await fetch('/api/v1/vault/lock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ itemName, price }),
      });
      const data = await res.json();
      const ms = Math.round(performance.now() - t0);
      if (!res.ok || !data.success) {
        onApiLog('POST', '/api/v1/vault/lock', res.status, ms, data.error || 'Lock failed');
        return;
      }
      onApiLog(
        'POST',
        '/api/v1/vault/lock',
        200,
        ms,
        `Locked "${itemName}" ($${price.toFixed(2)}) for 24h (+${data.newStreakPoints} pts)`
      );
      onVaultLocked(data.vaultItems, data.totalStreakPoints);
      onSubTabChange('vault');
    } catch {
      setApiError('Network error locking item in vault.');
    }
  }

  async function handleAddVaultForm(e: FormEvent) {
    e.preventDefault();
    const name = vaultName.trim();
    const price = parseFloat(vaultPrice);
    if (!name || !Number.isFinite(price) || price <= 0) return;
    await lockItemInVault(name, price);
    setVaultName('');
    setVaultPrice('');
  }

  async function handleVetoItem(id: number, name: string, price: number) {
    const t0 = performance.now();
    try {
      const res = await fetch('/api/v1/vault/veto', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      });
      const data = await res.json();
      const ms = Math.round(performance.now() - t0);
      if (res.ok && data.success) {
        onApiLog('POST', '/api/v1/vault/veto', 200, ms, `Vetoed "${name}" • Saved $${price.toFixed(2)}`);
        onVaultVetoed(data.vaultItems, data.stats);
      }
    } catch {
      setApiError('Network error vetoing item.');
    }
  }

  const activeNudge = NUDGES[nudgeIdx];

  return (
    <section className="flex flex-col gap-gutter-lg">
      {/* Hero Welcome + Smart Budget 80% Alert Banner */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-stretch">
        <div className="lg:col-span-5 bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-md">
          <div>
            <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container font-body text-xs font-medium mb-gutter-sm">
              <span className="material-symbols-outlined text-sm" aria-hidden="true">spa</span>
              Mindful Student Mode
            </span>
            <h1 className="font-headline text-2xl md:text-[28px] font-semibold leading-tight text-light-on-surface dark:text-dark-on-surface text-balance">
              Pause before you tap, Maya.
            </h1>
            <p className="font-body text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-gutter-xs text-pretty">
              Every purchase asks for one honest sentence. Build awareness without guilt.
            </p>
          </div>
          <div className="grid grid-cols-3 gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant dark:border-dark-outline-variant">
            <div>
              <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">Streak</p>
              <p className="font-headline text-lg font-semibold text-light-secondary dark:text-dark-secondary tabular-nums">
                {stats.streakDays} days
              </p>
            </div>
            <div>
              <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">Points</p>
              <p className="font-headline text-lg font-semibold text-light-primary dark:text-dark-primary tabular-nums">
                {stats.streakPoints} pts
              </p>
            </div>
            <div>
              <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">Saved</p>
              <p className="font-headline text-lg font-semibold text-light-on-surface dark:text-dark-on-surface tabular-nums">
                ${stats.totalSaved.toFixed(2)}
              </p>
            </div>
          </div>
        </div>

        <div className="lg:col-span-7 bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-md">
          <div className="flex flex-wrap items-start justify-between gap-gutter-sm">
            <div>
              <h2 className="font-headline text-lg font-semibold text-light-on-surface dark:text-dark-on-surface">
                Monthly Mindful Budget
              </h2>
              <p className="text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                December campus &amp; personal allowance
              </p>
            </div>
            <div className="text-right">
              <p className="font-mono text-lg font-semibold text-light-on-surface dark:text-dark-on-surface tabular-nums">
                ${stats.budgetSpent.toFixed(2)} / ${stats.budgetLimit.toFixed(2)}
              </p>
              <p className="font-mono text-xs text-warning dark:text-dark-error tabular-nums">
                {budgetPct}% utilized
              </p>
            </div>
          </div>

          <div className="w-full h-3 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-highest overflow-hidden">
            <div
              className="h-full rounded-full bg-warning transition-all duration-300"
              style={{ width: `${budgetPct}%` }}
            />
          </div>

          <div
            role="alert"
            className="rounded-md bg-warning-container text-on-warning-container p-gutter-md flex items-start gap-gutter-sm"
          >
            <span className="material-symbols-outlined text-lg shrink-0 mt-0.5" aria-hidden="true">
              notifications_active
            </span>
            <div className="flex-1">
              <p className="font-body text-sm font-semibold">80% Monthly Budget Threshold Reached</p>
              <p className="font-body text-sm mt-0.5 text-pretty">
                You have <span className="font-mono tabular-nums font-semibold">${budgetRemaining.toFixed(2)}</span> left
                for the next 9 days. Locking wants in the Cooldown Vault keeps your 14-day streak safe.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Student Workspace Sub-Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-gutter-sm bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-full p-gutter-xs">
        <div className="flex flex-wrap items-center gap-gutter-xs" role="tablist">
          {([
            ['log', 'Log & Therapist'],
            ['vault', '24h Cooldown Vault'],
            ['insights', 'Habits & Analytics'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => onSubTabChange(key)}
              className={`px-gutter-md py-gutter-xs rounded-full text-sm font-semibold transition-colors ${
                subTab === key
                  ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={onOpen48h}
          className="inline-flex items-center gap-1.5 px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant text-xs font-medium text-light-primary dark:text-dark-primary hover:opacity-90"
        >
          <span className="material-symbols-outlined text-sm" aria-hidden="true">view_sidebar</span>
          <span>48h Feed</span>
        </button>
      </div>

      {apiError && (
        <div
          role="alert"
          className="rounded-md bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container px-gutter-md py-gutter-sm text-sm flex items-center justify-between gap-gutter-sm"
        >
          <span>{apiError}</span>
          <button type="button" onClick={() => setApiError(null)} className="text-xs underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Panel 1: Log & Therapist */}
      {subTab === 'log' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-stretch">
          <article className="lg:col-span-7 bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
            <header className="flex items-start justify-between gap-gutter-sm">
              <div>
                <h2 className="font-headline text-[22px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                  The &ldquo;Speed Bump&rdquo; Logger
                </h2>
                <p className="text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Forced justification slows down frictionless UPI, Apple Pay, and card taps.
                </p>
              </div>
              <span className="material-symbols-outlined text-light-primary dark:text-dark-primary text-2xl" aria-hidden="true">
                pause_circle
              </span>
            </header>

            <form onSubmit={handleLogExpense} className="flex flex-col gap-gutter-md">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md">
                <label className="flex flex-col gap-gutter-xs">
                  <span className="text-sm font-semibold">Amount (USD)</span>
                  <div className="relative flex items-center">
                    <span className="material-symbols-outlined text-light-on-surface-variant text-base absolute left-gutter-md pointer-events-none">
                      attach_money
                    </span>
                    <input
                      type="number"
                      step="0.01"
                      min="0.50"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      required
                      className="w-full rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant pl-10 pr-gutter-md py-gutter-sm font-mono text-sm tabular-nums"
                    />
                  </div>
                </label>

                <label className="flex flex-col gap-gutter-xs">
                  <span className="text-sm font-semibold">Category</span>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-gutter-md py-gutter-sm text-sm"
                  >
                    <option value="Food & Late Night">Food &amp; Late Night</option>
                    <option value="Retail & Wants">Retail &amp; Wants</option>
                    <option value="Transport">Transport</option>
                    <option value="Groceries">Groceries</option>
                    <option value="Utilities">Utilities</option>
                  </select>
                </label>

                <label className="flex flex-col gap-gutter-xs">
                  <span className="text-sm font-semibold">Payment Rail</span>
                  <select
                    value={rail}
                    onChange={(e) => setRail(e.target.value)}
                    className="w-full rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-gutter-md py-gutter-sm text-sm"
                  >
                    <option value="Apple Pay">Apple Pay</option>
                    <option value="Google Pay / UPI">Google Pay / UPI</option>
                    <option value="Campus Debit">Campus Debit</option>
                  </select>
                </label>
              </div>

              <div className="flex flex-col gap-gutter-xs">
                <div className="flex items-center justify-between gap-gutter-sm">
                  <label htmlFor="exp-reason" className="text-sm font-semibold">
                    Why did you buy this? <span className="text-light-error dark:text-dark-error">*</span>
                  </label>
                  <button
                    type="button"
                    onClick={simulateVoiceNote}
                    className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container text-xs font-medium hover:opacity-90"
                  >
                    <span className="material-symbols-outlined text-base" aria-hidden="true">
                      {voiceListening ? 'graphic_eq' : 'mic'}
                    </span>
                    <span>{voiceListening ? 'Listening...' : 'Voice Note (Speech-to-Text)'}</span>
                  </button>
                </div>
                <textarea
                  id="exp-reason"
                  rows={2}
                  value={justification}
                  onChange={(e) => {
                    setJustification(e.target.value);
                    if (e.target.value.trim()) setJustError(false);
                  }}
                  placeholder="Required: e.g., Bought a large pizza because I was stressed about my midterm"
                  className="w-full rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-gutter-md py-gutter-sm text-sm"
                />
                {justError && (
                  <p className="text-xs text-light-error dark:text-dark-error">
                    Speed Bump active: enter a reason or tap Voice Note before logging.
                  </p>
                )}
              </div>

              {/* Roommate Group Split */}
              <div className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container p-gutter-md border border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-gutter-sm">
                <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                  <div className="flex items-center gap-gutter-sm">
                    <span className="material-symbols-outlined text-light-tertiary dark:text-dark-tertiary text-lg" aria-hidden="true">
                      group_add
                    </span>
                    <div>
                      <p className="text-sm font-semibold">Split with Roommates (Google Pay / UPI)</p>
                      <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        Tag roommates on shared groceries or utilities to generate a split QR.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSplitEnabled((s) => !s)}
                    className="px-gutter-md py-gutter-xs rounded-full border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-xs font-medium"
                  >
                    {splitEnabled ? 'Hide Split' : 'Enable Split'}
                  </button>
                </div>

                {splitEnabled && (
                  <div className="pt-gutter-sm border-t border-light-outline-variant dark:border-dark-outline-variant flex flex-col sm:flex-row items-start sm:items-center justify-between gap-gutter-md">
                    <div className="flex flex-col gap-gutter-sm">
                      <div className="flex flex-wrap items-center gap-gutter-xs">
                        <span className="text-xs text-light-on-surface-variant">Tag:</span>
                        {['Alex', 'Sam', 'Priya'].map((mate) => {
                          const active = selectedMates.includes(mate);
                          return (
                            <button
                              key={mate}
                              type="button"
                              onClick={() => toggleMate(mate)}
                              className={`px-gutter-sm py-gutter-xs rounded-full text-xs font-medium ${
                                active
                                  ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                                  : 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high border border-light-outline-variant'
                              }`}
                            >
                              {mate}
                            </button>
                          );
                        })}
                      </div>
                      <p className="font-mono text-xs tabular-nums">
                        Split {splitWays} ways: ${splitEach} each
                      </p>
                      <p className="font-mono text-xs text-light-primary dark:text-dark-primary break-all">
                        upi://pay?pa=maya.campus@okaxis&amp;am={splitEach}&amp;tn=SpendSense+Split
                      </p>
                    </div>
                    <div className="p-gutter-xs rounded-md bg-light-surface-container-lowest border border-light-outline-variant shrink-0">
                      <svg width="64" height="64" viewBox="0 0 24 24" fill="none" aria-label="UPI Split QR Code">
                        <rect x="2" y="2" width="7" height="7" stroke="#181C1E" strokeWidth="2" />
                        <rect x="4" y="4" width="3" height="3" fill="#00666B" />
                        <rect x="15" y="2" width="7" height="7" stroke="#181C1E" strokeWidth="2" />
                        <rect x="17" y="4" width="3" height="3" fill="#00666B" />
                        <rect x="2" y="15" width="7" height="7" stroke="#181C1E" strokeWidth="2" />
                        <rect x="4" y="17" width="3" height="3" fill="#00666B" />
                        <rect x="11" y="11" width="3" height="3" fill="#181C1E" />
                        <rect x="15" y="15" width="3" height="3" fill="#181C1E" />
                        <rect x="19" y="19" width="3" height="3" fill="#00666B" />
                      </svg>
                    </div>
                  </div>
                )}
              </div>

              {successBanner && (
                <div
                  role="status"
                  className="rounded-md bg-success-container text-on-success-container px-gutter-md py-gutter-sm text-xs flex items-center justify-between gap-gutter-sm"
                >
                  <span>{successBanner}</span>
                  <button type="button" onClick={onOpen48h} className="font-semibold underline whitespace-nowrap">
                    View in 48h Feed
                  </button>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-gutter-sm pt-gutter-xs">
                <button
                  type="button"
                  onClick={() =>
                    lockItemInVault(justification.trim().slice(0, 28) || `${category} Purchase`, parsedAmt)
                  }
                  className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant text-sm font-semibold"
                >
                  <span className="material-symbols-outlined text-base" aria-hidden="true">lock_clock</span>
                  <span>Move to 24h Cooldown</span>
                </button>

                <button
                  type="submit"
                  disabled={logging}
                  className="inline-flex items-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-sm font-semibold hover:opacity-90 disabled:opacity-60"
                >
                  <span className="material-symbols-outlined text-base" aria-hidden="true">check_circle</span>
                  <span>{logging ? 'Analyzing with Gemini...' : 'Log Mindful Expense'}</span>
                </button>
              </div>
            </form>
          </article>

          {/* Financial Therapist AI */}
          <article className="lg:col-span-5 bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-md">
            <header className="flex items-start justify-between gap-gutter-sm">
              <div>
                <h2 className="font-headline text-[22px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Financial Therapist AI
                </h2>
                <p className="text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Gemini emotional trigger tagging &amp; supportive feedback
                </p>
              </div>
              <span className="material-symbols-outlined text-light-secondary dark:text-dark-secondary text-2xl" aria-hidden="true">
                auto_awesome
              </span>
            </header>

            <div className="flex flex-wrap items-center gap-gutter-xs">
              <span className="text-xs text-light-on-surface-variant mr-1">Trigger:</span>
              {['Stress', 'Boredom', 'Celebration', 'Peer Pressure', 'Essential'].map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setActiveEmotion(tag)}
                  className={`px-gutter-sm py-gutter-xs rounded-full text-xs font-medium ${
                    activeEmotion === tag
                      ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                      : 'bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant'
                  }`}
                >
                  {tag}
                </button>
              ))}
            </div>

            <div className="flex-1 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container p-gutter-md border border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-gutter-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-light-primary dark:text-dark-primary">
                  Gemini Care Check-in
                </span>
                <span className="px-gutter-sm py-0.5 rounded-full bg-warning-container text-on-warning-container text-xs font-medium">
                  {activeEmotion}
                </span>
              </div>
              <p className="text-sm text-light-on-surface dark:text-dark-on-surface text-pretty">
                {therapistMessage}
              </p>
            </div>

            <form onSubmit={handleTherapistReply} className="flex items-center gap-gutter-xs">
              <input
                type="text"
                value={therapistInput}
                onChange={(e) => setTherapistInput(e.target.value)}
                placeholder="Reply to your Financial Therapist..."
                className="flex-1 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-gutter-md py-gutter-xs text-sm"
              />
              <button
                type="submit"
                disabled={chatLoading}
                aria-label="Send message"
                className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary shrink-0 disabled:opacity-60"
              >
                <span className="material-symbols-outlined text-base" aria-hidden="true">send</span>
              </button>
            </form>
          </article>
        </div>
      )}

      {/* Panel 2: 24h Cooldown Vault */}
      {subTab === 'vault' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-stretch">
          <article className="lg:col-span-5 bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-md">
            <header className="flex items-start justify-between gap-gutter-sm">
              <div>
                <h2 className="font-headline text-[22px] font-semibold">Smart Location Nudges</h2>
                <p className="text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Campus-aware price comparisons
                </p>
              </div>
              <span className="material-symbols-outlined text-light-tertiary dark:text-dark-tertiary text-2xl">
                location_on
              </span>
            </header>

            <div className="rounded-md bg-light-secondary-container/40 dark:bg-dark-secondary-container/40 border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-sm">
              <div className="flex items-center justify-between gap-gutter-xs">
                <span className="text-sm font-semibold">Nearby Cheaper Alternative</span>
                <span className="px-gutter-sm py-0.5 rounded-full bg-success-container text-on-success-container font-mono text-xs tabular-nums">
                  {activeNudge.save}
                </span>
              </div>
              <p className="text-sm text-pretty">{activeNudge.desc}</p>
              <div className="grid grid-cols-2 gap-gutter-sm pt-gutter-xs">
                <div className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container p-gutter-sm border border-light-outline-variant">
                  <p className="text-xs text-light-on-surface-variant">Logged Spot</p>
                  <p className="font-mono text-xs tabular-nums">{activeNudge.spot}</p>
                </div>
                <div className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container p-gutter-sm border border-light-primary dark:border-dark-primary">
                  <p className="text-xs text-light-primary dark:text-dark-primary">{activeNudge.altName}</p>
                  <p className="font-mono text-xs text-light-primary dark:text-dark-primary tabular-nums">
                    {activeNudge.altInfo}
                  </p>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs text-light-on-surface-variant">
              <span>Campus Radius: 0.5 mi</span>
              <button
                type="button"
                onClick={() => setNudgeIdx((i) => (i + 1) % NUDGES.length)}
                className="text-light-primary dark:text-dark-primary font-semibold hover:underline"
              >
                Next Campus Tip
              </button>
            </div>
          </article>

          <article className="lg:col-span-7 bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
            <header className="flex flex-wrap items-start justify-between gap-gutter-sm">
              <div>
                <h2 className="font-headline text-[22px] font-semibold">24-Hour Cooldown Vault</h2>
                <p className="text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Lock non-essential wants for 24h. Locking or vetoing earns Streak Points.
                </p>
              </div>
              <div className="flex items-center gap-gutter-xs">
                <span className="px-gutter-sm py-gutter-xs rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container text-xs font-medium">
                  Midterm Monk
                </span>
                <span className="px-gutter-sm py-gutter-xs rounded-full bg-light-surface-container dark:bg-dark-surface-container text-xs font-medium">
                  Cart Abandoner
                </span>
              </div>
            </header>

            <form onSubmit={handleAddVaultForm} className="flex flex-col sm:flex-row gap-gutter-sm">
              <input
                type="text"
                value={vaultName}
                onChange={(e) => setVaultName(e.target.value)}
                placeholder="Want item (e.g., Oversized Hoodie)"
                required
                className="flex-1 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-gutter-md py-gutter-xs text-sm"
              />
              <input
                type="number"
                step="0.01"
                min="1"
                value={vaultPrice}
                onChange={(e) => setVaultPrice(e.target.value)}
                placeholder="$68.00"
                required
                className="w-full sm:w-28 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-gutter-md py-gutter-xs font-mono text-sm tabular-nums"
              />
              <button
                type="submit"
                className="px-gutter-md py-gutter-xs rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-sm font-semibold whitespace-nowrap"
              >
                Lock 24h
              </button>
            </form>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-sm">
              {vaultItems.map((item) => (
                <div
                  key={item.id}
                  className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col justify-between gap-gutter-sm"
                >
                  <div className="flex items-start justify-between gap-gutter-xs">
                    <div>
                      <p className="text-sm font-semibold">{item.itemName}</p>
                      <p className="font-mono text-xs text-light-primary dark:text-dark-primary tabular-nums">
                        {formatTimer(item.secondsLeft)} remaining
                      </p>
                    </div>
                    <span className="font-mono text-base font-semibold tabular-nums">
                      ${item.price.toFixed(2)}
                    </span>
                  </div>
                  <div className="flex items-center justify-end gap-gutter-xs pt-gutter-xs border-t border-light-outline-variant dark:border-dark-outline-variant">
                    <button
                      type="button"
                      onClick={() => handleVetoItem(item.id, item.itemName, item.price)}
                      className="px-gutter-sm py-1 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container text-xs font-medium"
                    >
                      Veto &amp; Save (+50 pts)
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </article>
        </div>
      )}

      {/* Panel 3: Insights */}
      {subTab === 'insights' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-stretch">
          <article className="lg:col-span-7 bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
            <header className="flex flex-wrap items-center justify-between gap-gutter-sm">
              <div>
                <h2 className="font-headline text-lg font-semibold">
                  Monthly Habits: Essential vs. Emotional Spend
                </h2>
                <p className="text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Category breakdown across December
                </p>
              </div>
              <div className="flex items-center gap-gutter-md text-xs">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-sm bg-light-primary dark:bg-dark-primary" /> Essential
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-sm bg-light-tertiary dark:bg-dark-tertiary" /> Emotional
                </span>
              </div>
            </header>

            <div className="w-full overflow-x-auto">
              <svg viewBox="0 0 520 165" className="w-full h-44" role="img" aria-label="Spending Bar Chart">
                <line x1="20" y1="130" x2="500" y2="130" stroke="#BCC9C9" strokeWidth="1" />
                {CATEGORY_SPEND.map((d, i) => {
                  const x = 36 + i * 96;
                  const hEss = Math.round((d.essential / 160) * 110);
                  const hEmo = Math.round((d.emotional / 160) * 110);
                  return (
                    <g key={d.label}>
                      <rect x={x} y={130 - hEss} width="24" height={hEss} rx="4" fill="#00666B" />
                      <rect x={x + 28} y={130 - hEmo} width="24" height={hEmo} rx="4" fill="#455E79" />
                      <text x={x + 26} y="150" textAnchor="middle" fill="#6D797A" fontSize="11">
                        {d.label}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          </article>

          <article className="lg:col-span-5 bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
            <header>
              <h2 className="font-headline text-lg font-semibold">Transport Mode Breakdown</h2>
              <p className="text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Optimize daily commutes &amp; group trips
              </p>
            </header>

            <div className="flex flex-col sm:flex-row items-center gap-gutter-lg my-auto">
              <svg width="148" height="148" viewBox="0 0 42 42" className="shrink-0" aria-label="Transport Pie Chart">
                <circle cx="21" cy="21" r="15.915" fill="transparent" stroke="#00666B" strokeWidth="6" strokeDasharray="38 62" strokeDashoffset="25" />
                <circle cx="21" cy="21" r="15.915" fill="transparent" stroke="#3F674F" strokeWidth="6" strokeDasharray="32 68" strokeDashoffset="87" />
                <circle cx="21" cy="21" r="15.915" fill="transparent" stroke="#455E79" strokeWidth="6" strokeDasharray="18 82" strokeDashoffset="55" />
                <circle cx="21" cy="21" r="15.915" fill="transparent" stroke="#8C5A00" strokeWidth="6" strokeDasharray="12 88" strokeDashoffset="37" />
              </svg>
              <div className="flex-1 w-full flex flex-col gap-gutter-xs text-sm">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-gutter-xs">
                    <span className="w-2.5 h-2.5 rounded-full bg-light-primary" /> Walk
                  </span>
                  <span className="font-mono tabular-nums">38% ($0)</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-gutter-xs">
                    <span className="w-2.5 h-2.5 rounded-full bg-light-secondary" /> Campus Shuttle
                  </span>
                  <span className="font-mono tabular-nums">32% ($0)</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-gutter-xs">
                    <span className="w-2.5 h-2.5 rounded-full bg-light-tertiary" /> Metro
                  </span>
                  <span className="font-mono tabular-nums">18% ($28)</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-gutter-xs">
                    <span className="w-2.5 h-2.5 rounded-full bg-warning" /> Uber / Auto
                  </span>
                  <span className="font-mono tabular-nums">12% ($54)</span>
                </div>
              </div>
            </div>
          </article>
        </div>
      )}
    </section>
  );
}
