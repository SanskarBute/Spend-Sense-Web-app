import { useState, type ChangeEvent } from 'react';
import type { EnterpriseTransaction } from '../types';

interface EnterpriseViewProps {
  subTab: 'budgets' | 'receipts' | 'ar' | 'activity';
  onSubTabChange: (tab: 'budgets' | 'receipts' | 'ar' | 'activity') => void;
  onTransactionsUpdated: (txs: EnterpriseTransaction[]) => void;
  onApiLog: (method: string, path: string, status: number, ms: number, note: string) => void;
}

interface Sector {
  id: string;
  name: string;
  spent: number;
  capUsd: number;
  capPct: number;
  color: string;
}

const INITIAL_SECTORS: Sector[] = [
  { id: 'marketing', name: 'Advertising & Marketing', spent: 18400, capUsd: 15000, capPct: 30, color: 'bg-light-primary dark:bg-dark-primary' },
  { id: 'packaging', name: 'Packaging & Logistics', spent: 11900, capUsd: 12500, capPct: 25, color: 'bg-light-secondary dark:bg-dark-secondary' },
  { id: 'cloud', name: 'Cloud & SaaS Infra', spent: 15120, capUsd: 15000, capPct: 30, color: 'bg-light-tertiary dark:bg-dark-tertiary' },
  { id: 'travel', name: 'Client Travel & Meals', spent: 8640, capUsd: 7500, capPct: 15, color: 'bg-warning' },
];

const INVOICES = [
  { name: 'Northstar Logistics', id: 'INV-2048', amount: '$12,400.00', days: 15 },
  { name: 'Vanguard Retail', id: 'INV-2054', amount: '$8,200.00', days: 5 },
  { name: 'Apex Manufacturing', id: 'INV-2031', amount: '$19,500.00', days: 35 },
];

export default function EnterpriseView({
  subTab,
  onSubTabChange,
  onTransactionsUpdated,
  onApiLog,
}: EnterpriseViewProps) {
  const [role, setRole] = useState<'head' | 'employee'>('head');
  const [totalBudget, setTotalBudget] = useState(50000);
  const [allocMode, setAllocMode] = useState<'usd' | 'pct'>('usd');
  const [sectors, setSectors] = useState<Sector[]>(INITIAL_SECTORS);

  const [vendor, setVendor] = useState('Bistro Veranda');
  const [recDate, setRecDate] = useState('2026-12-07');
  const [recAmount, setRecAmount] = useState('200.00');
  const [recTax, setRecTax] = useState('16.40');
  const [recCategory, setRecCategory] = useState('Client Meals');
  const [clientJustification, setClientJustification] = useState('');
  const [policyStatus, setPolicyStatus] = useState<{ flagged: boolean; message: string }>({
    flagged: true,
    message: 'Policy Flag: Exceeds $50 per-person dinner limit.',
  });
  const [extracting, setExtracting] = useState(false);

  const [selectedInvoice, setSelectedInvoice] = useState(INVOICES[0]);
  const [pitbullDays, setPitbullDays] = useState(15);
  const [pitbullEmail, setPitbullEmail] = useState(
    'Hi Northstar Logistics Accounts Payable team,\n\nI\'m following up on Invoice INV-2048 for $12,400.00, which is now 15 days past due. Could you please confirm the scheduled payment date by Friday so we can keep your account in good standing?\n\nBest regards,\nSpendSense Autonomous AR'
  );
  const [pitbullStatus, setPitbullStatus] = useState('Gmail API Draft Ready');
  const [chasing, setChasing] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);

  const totalSpent = sectors.reduce((acc, s) => acc + s.spent, 0);
  const overruns = sectors
    .map((s) => {
      const cap = allocMode === 'usd' ? s.capUsd : Math.round((s.capPct / 100) * totalBudget);
      return s.spent > cap ? `${s.name} (+$${(s.spent - cap).toLocaleString()} over $${cap.toLocaleString()} cap)` : null;
    })
    .filter(Boolean) as string[];

  function updateSectorCap(id: string, rawVal: string) {
    const val = Math.max(0, parseFloat(rawVal || '0') || 0);
    setSectors((prev) =>
      prev.map((s) => {
        if (s.id !== id) return s;
        if (allocMode === 'usd') {
          return { ...s, capUsd: val, capPct: Math.round((val / Math.max(1000, totalBudget)) * 100) };
        }
        return { ...s, capPct: val, capUsd: Math.round((val / 100) * Math.max(1000, totalBudget)) };
      })
    );
  }

  async function runAudit(nextAmount: number, nextCat: string) {
    const t0 = performance.now();
    try {
      const res = await fetch('/api/v1/policy/audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: nextAmount,
          category: nextCat,
          employeeName: 'Elena Rostova (Sales)',
        }),
      });
      const data = await res.json();
      const ms = Math.round(performance.now() - t0);
      onApiLog('POST', '/api/v1/policy/audit', data.flagged ? 422 : 200, ms, data.message || 'Policy cleared');
      if (data.flagged) {
        setPolicyStatus({ flagged: true, message: data.message });
      } else {
        setPolicyStatus({
          flagged: false,
          message: `Policy Cleared: $${nextAmount.toFixed(2)} complies with Acme_Expense_Policy_2026.pdf.`,
        });
      }
    } catch {
      setApiError('Network error auditing policy.');
    }
  }

  async function handleReceiptFileUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setExtracting(true);
    setApiError(null);

    const reader = new FileReader();
    reader.onload = async () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const t0 = performance.now();
      try {
        const res = await fetch('/api/v1/ai/vision-extract', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ imageBase64: result, mimeType: file.type }),
        });
        const data = await res.json();
        const ms = Math.round(performance.now() - t0);
        if (!res.ok || !data.success) {
          onApiLog('POST', '/api/v1/ai/vision-extract', res.status, ms, data.error || 'Vision error');
          setApiError(data.error || 'Could not extract receipt via Gemini Vision.');
          return;
        }
        onApiLog('POST', '/api/v1/ai/vision-extract', 200, ms, `Extracted ${data.vendor} ($${data.amount})`);
        setVendor(data.vendor);
        setRecDate(data.date);
        setRecAmount(Number(data.amount).toFixed(2));
        setRecTax(Number(data.tax).toFixed(2));
        await runAudit(Number(data.amount), recCategory);
      } catch {
        setApiError('Network error uploading receipt.');
      } finally {
        setExtracting(false);
      }
    };
    reader.readAsDataURL(file);
  }

  async function simulateReceiptPreset(type: 'dinner' | 'aws') {
    if (type === 'dinner') {
      setVendor('Bistro Veranda');
      setRecAmount('200.00');
      setRecTax('16.40');
      setRecCategory('Client Meals');
      await runAudit(200, 'Client Meals');
    } else {
      setVendor('Amazon Web Services');
      setRecAmount('480.00');
      setRecTax('0.00');
      setRecCategory('Cloud Infrastructure');
      await runAudit(480, 'Cloud Infrastructure');
    }
  }

  async function handleIngestExpense() {
    const numAmt = parseFloat(recAmount) || 0;
    const t0 = performance.now();
    try {
      const res = await fetch('/api/v1/transactions/ingest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          vendor,
          amount: numAmt,
          category: recCategory,
          employeeName: 'Elena Rostova (Sales)',
          reason: clientJustification.trim() || 'Submitted via Smart Receipt Ingestion',
        }),
      });
      const data = await res.json();
      const ms = Math.round(performance.now() - t0);
      if (res.ok && data.success) {
        onApiLog('POST', '/api/v1/transactions/ingest', 200, ms, `Ingested ${vendor} ($${numAmt.toFixed(2)})`);
        onTransactionsUpdated(data.transactions);
      }
    } catch {
      setApiError('Network error submitting enterprise expense.');
    }
  }

  async function generateChaseEmail(inv: typeof INVOICES[number], days: number) {
    setSelectedInvoice(inv);
    setPitbullDays(days);
    setChasing(true);
    setApiError(null);
    const t0 = performance.now();
    try {
      const res = await fetch('/api/v1/invoices/chase', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientName: inv.name,
          amount: inv.amount,
          daysOverdue: days,
        }),
      });
      const data = await res.json();
      const ms = Math.round(performance.now() - t0);
      if (!res.ok || !data.success) {
        onApiLog('POST', '/api/v1/invoices/chase', res.status, ms, data.error || 'Chase failed');
        setApiError(data.error || 'Could not generate invoice follow-up.');
        return;
      }
      onApiLog('POST', '/api/v1/invoices/chase', 200, ms, `Generated ${data.tone} draft for ${inv.name}`);
      setPitbullEmail(data.emailText);
      setPitbullStatus(`Gemini drafted (${data.tone} tone) • Ready to send`);
    } catch {
      setApiError('Network error generating chase email.');
    } finally {
      setChasing(false);
    }
  }

  return (
    <section className="flex flex-col gap-gutter-lg">
      {/* Role Switcher & Summary Header */}
      <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col md:flex-row md:items-center justify-between gap-gutter-md">
        <div>
          <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container text-xs font-medium mb-gutter-xs">
            <span className="material-symbols-outlined text-sm" aria-hidden="true">verified_user</span>
            Autonomous Enterprise Finance
          </span>
          <h1 className="font-headline text-2xl md:text-[28px] font-semibold">
            Compliance, Ingestion &amp; Receivables
          </h1>
        </div>

        <div className="inline-flex p-gutter-xs rounded-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant self-start">
          <button
            type="button"
            onClick={() => setRole('head')}
            className={`px-gutter-md py-gutter-xs rounded-full text-sm font-semibold ${
              role === 'head'
                ? 'bg-light-tertiary dark:bg-dark-tertiary text-light-on-tertiary dark:text-dark-on-tertiary'
                : 'text-light-on-surface-variant'
            }`}
          >
            Company Head View
          </button>
          <button
            type="button"
            onClick={() => setRole('employee')}
            className={`px-gutter-md py-gutter-xs rounded-full text-sm font-semibold ${
              role === 'employee'
                ? 'bg-light-tertiary dark:bg-dark-tertiary text-light-on-tertiary dark:text-dark-on-tertiary'
                : 'text-light-on-surface-variant'
            }`}
          >
            Employee View
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
        <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-md">
          <p className="text-xs text-light-on-surface-variant">48h Spend Volume</p>
          <p className="font-headline text-[22px] font-semibold tabular-nums mt-1">$14,820.40</p>
        </div>
        <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-md">
          <p className="text-xs text-light-on-surface-variant">Policy Compliance</p>
          <p className="font-headline text-[22px] font-semibold text-light-secondary dark:text-dark-secondary tabular-nums mt-1">
            96.4%
          </p>
        </div>
        <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-md">
          <p className="text-xs text-light-on-surface-variant">Tax-Deductible Logged</p>
          <p className="font-headline text-[22px] font-semibold text-light-primary dark:text-dark-primary tabular-nums mt-1">
            $9,410.00
          </p>
        </div>
        <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-md">
          <p className="text-xs text-light-on-surface-variant">Overdue Receivables</p>
          <p className="font-headline text-[22px] font-semibold text-warning dark:text-dark-error tabular-nums mt-1">
            $48,900.00
          </p>
        </div>
      </div>

      {/* Enterprise Sub-Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-gutter-sm bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-full p-gutter-xs">
        <div className="flex flex-wrap items-center gap-gutter-xs" role="tablist">
          {([
            ['budgets', 'Sector Budgets & Alerts'],
            ['receipts', 'Receipts & Policy Audit'],
            ['ar', 'Invoice Chasing (AR)'],
            ['activity', 'Compliance Activity'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => onSubTabChange(key)}
              className={`px-gutter-md py-gutter-xs rounded-full text-sm font-semibold transition-colors ${
                subTab === key
                  ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <span className="hidden sm:inline-flex items-center gap-1.5 px-gutter-md text-xs text-light-on-surface-variant">
          <span className="material-symbols-outlined text-sm text-light-primary dark:text-dark-primary">layers</span>
          {role === 'head' ? 'Executive Oversight' : 'Employee Expense Flow'}
        </span>
      </div>

      {apiError && (
        <div
          role="alert"
          className="rounded-md bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container px-gutter-md py-gutter-sm text-sm flex items-center justify-between"
        >
          <span>{apiError}</span>
          <button type="button" onClick={() => setApiError(null)} className="text-xs underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Panel 1: Sector Budgets */}
      {subTab === 'budgets' && (
        <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
          <header className="flex flex-wrap items-center justify-between gap-gutter-md">
            <div>
              <h2 className="font-headline text-lg font-semibold">Capital Allocation &amp; Sector Budgets</h2>
              <p className="text-sm text-light-on-surface-variant">
                Set monthly sector caps by dollar amount or % of total budget; overruns trigger an instant alert.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-gutter-sm">
              <label className="inline-flex items-center gap-gutter-xs px-gutter-sm py-1 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant">
                <span className="text-xs text-light-on-surface-variant">Total Monthly Budget: $</span>
                <input
                  type="number"
                  step="1000"
                  min="1000"
                  value={totalBudget}
                  onChange={(e) => setTotalBudget(Math.max(1000, parseFloat(e.target.value || '50000')))}
                  className="w-24 bg-transparent border-0 p-0 font-mono text-xs tabular-nums focus:outline-none"
                />
              </label>
              <div className="inline-flex p-gutter-xs rounded-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant">
                <button
                  type="button"
                  onClick={() => setAllocMode('usd')}
                  className={`px-gutter-sm py-1 rounded-full text-xs font-medium ${
                    allocMode === 'usd'
                      ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                      : 'text-light-on-surface-variant'
                  }`}
                >
                  $ Cap
                </button>
                <button
                  type="button"
                  onClick={() => setAllocMode('pct')}
                  className={`px-gutter-sm py-1 rounded-full text-xs font-medium ${
                    allocMode === 'pct'
                      ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                      : 'text-light-on-surface-variant'
                  }`}
                >
                  % of Budget
                </button>
              </div>
            </div>
          </header>

          {overruns.length > 0 && (
            <div
              role="alert"
              className="rounded-md bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container p-gutter-md flex items-start gap-gutter-sm"
            >
              <span className="material-symbols-outlined text-lg shrink-0">error</span>
              <div>
                <p className="text-sm font-semibold">Sector Budget Overrun Alert</p>
                <p className="text-sm mt-0.5">
                  Overloading expense detected in: {overruns.join(' • ')}. Increase sector cap or pause new charges.
                </p>
              </div>
            </div>
          )}

          <div className="w-full h-3.5 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-highest overflow-hidden flex gap-0.5">
            {sectors.map((s) => (
              <div
                key={s.id}
                className={`h-full ${s.color} transition-all duration-300`}
                style={{ width: `${Math.round((s.spent / totalSpent) * 100)}%` }}
              />
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
            {sectors.map((s) => {
              const cap = allocMode === 'usd' ? s.capUsd : Math.round((s.capPct / 100) * totalBudget);
              const utilization = cap > 0 ? Math.round((s.spent / cap) * 100) : 100;
              const isOver = s.spent > cap;
              const overAmt = s.spent - cap;
              return (
                <div
                  key={s.id}
                  className={`rounded-md bg-light-surface-container-low dark:bg-dark-surface-container p-gutter-sm border flex flex-col gap-gutter-xs ${
                    isOver ? 'border-light-error dark:border-dark-error' : 'border-light-outline-variant dark:border-dark-outline-variant'
                  }`}
                >
                  <div className="flex items-center justify-between gap-gutter-xs">
                    <span className="text-xs font-medium truncate">{s.name}</span>
                    {isOver ? (
                      <span className="px-1.5 py-0.5 rounded-full bg-light-error-container text-light-on-error-container font-mono text-xs tabular-nums shrink-0">
                        Over +${overAmt.toLocaleString()}
                      </span>
                    ) : (
                      <span className="font-mono text-xs text-light-primary dark:text-dark-primary tabular-nums shrink-0">
                        {utilization}% used
                      </span>
                    )}
                  </div>
                  <div className="w-full h-2 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-highest overflow-hidden">
                    <div
                      className={`h-full rounded-full ${isOver ? 'bg-light-error dark:bg-dark-error' : s.color}`}
                      style={{ width: `${Math.min(100, utilization)}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                    <span>${s.spent.toLocaleString()} spent</span>
                    <span className="text-light-on-surface-variant">Cap: ${cap.toLocaleString()}</span>
                  </div>
                  <label className="flex items-center justify-between gap-gutter-xs pt-1 border-t border-light-outline-variant dark:border-dark-outline-variant">
                    <span className="text-xs text-light-on-surface-variant">
                      {allocMode === 'usd' ? 'Set Cap ($):' : 'Set % Budget:'}
                    </span>
                    <input
                      type="number"
                      min="0"
                      step={allocMode === 'usd' ? 500 : 1}
                      value={allocMode === 'usd' ? s.capUsd : s.capPct}
                      onChange={(e) => updateSectorCap(s.id, e.target.value)}
                      className="w-20 rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container-high border border-light-outline-variant px-1.5 py-0.5 font-mono text-xs tabular-nums text-right"
                    />
                  </label>
                </div>
              );
            })}
          </div>
        </article>
      )}

      {/* Panel 2: Receipts & Policy Audit */}
      {subTab === 'receipts' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-stretch">
          <article className="lg:col-span-6 bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
            <header className="flex flex-wrap items-start justify-between gap-gutter-sm">
              <div>
                <h2 className="font-headline text-[22px] font-semibold">Smart Receipt &amp; Contract Ingestion</h2>
                <p className="text-sm text-light-on-surface-variant">Gemini Vision auto-extraction</p>
              </div>
              <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant font-mono text-xs">
                <span className="material-symbols-outlined text-sm">mail</span>
                receipts@spendsense.corp
              </span>
            </header>

            <div className="rounded-md border border-dashed border-light-outline bg-light-surface-container-low dark:bg-dark-surface-container p-gutter-md flex flex-col items-center text-center gap-gutter-sm">
              <span className="material-symbols-outlined text-3xl text-light-primary dark:text-dark-primary">
                upload_file
              </span>
              <p className="text-sm">
                Upload a receipt image for live Gemini Vision extraction, or run quick policy scenarios:
              </p>
              <div className="flex flex-wrap items-center justify-center gap-gutter-xs">
                <label className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container text-xs font-medium cursor-pointer">
                  <span className="material-symbols-outlined text-sm">photo_camera</span>
                  <span>{extracting ? 'Extracting...' : 'Upload Receipt Image'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleReceiptFileUpload}
                    className="hidden"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => simulateReceiptPreset('dinner')}
                  className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-xs font-medium"
                >
                  Test: $200 Client Dinner
                </button>
                <button
                  type="button"
                  onClick={() => simulateReceiptPreset('aws')}
                  className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container-high border border-light-outline-variant text-xs font-medium"
                >
                  Test: $480 AWS Cloud
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-gutter-sm">
              <label className="flex flex-col gap-gutter-xs">
                <span className="text-xs text-light-on-surface-variant">Vendor</span>
                <input
                  type="text"
                  value={vendor}
                  onChange={(e) => setVendor(e.target.value)}
                  className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant px-gutter-sm py-gutter-xs text-sm"
                />
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="text-xs text-light-on-surface-variant">Date</span>
                <input
                  type="text"
                  value={recDate}
                  onChange={(e) => setRecDate(e.target.value)}
                  className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant px-gutter-sm py-gutter-xs font-mono text-xs tabular-nums"
                />
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="text-xs text-light-on-surface-variant">Total Amount ($)</span>
                <input
                  type="number"
                  step="0.01"
                  value={recAmount}
                  onChange={(e) => {
                    setRecAmount(e.target.value);
                    runAudit(parseFloat(e.target.value || '0'), recCategory);
                  }}
                  className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant px-gutter-sm py-gutter-xs font-mono text-xs tabular-nums"
                />
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="text-xs text-light-on-surface-variant">Category (Tax: ${recTax})</span>
                <select
                  value={recCategory}
                  onChange={(e) => {
                    setRecCategory(e.target.value);
                    runAudit(parseFloat(recAmount || '0'), e.target.value);
                  }}
                  className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant px-gutter-sm py-gutter-xs text-sm"
                >
                  <option value="Client Meals">Client Meals</option>
                  <option value="Cloud Infrastructure">Cloud Infrastructure</option>
                  <option value="Travel">Travel</option>
                </select>
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-gutter-sm pt-gutter-xs">
              <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-success-container text-on-success-container text-xs font-medium">
                <span className="material-symbols-outlined text-sm">check_circle</span>
                {recCategory === 'Client Meals'
                  ? 'Tax-Deductible (50% Business Meals)'
                  : 'Tax-Deductible (100% Operating Expense)'}
              </span>
              <button
                type="button"
                onClick={handleIngestExpense}
                className="px-gutter-md py-gutter-xs rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-sm font-semibold"
              >
                Submit &amp; Audit
              </button>
            </div>
          </article>

          <article className="lg:col-span-6 bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-md">
            <header className="flex items-start justify-between gap-gutter-sm">
              <div>
                <h2 className="font-headline text-[22px] font-semibold">The &ldquo;Policy Bouncer&rdquo;</h2>
                <p className="text-sm text-light-on-surface-variant">
                  Real-time audit against your 50-page company policy PDF
                </p>
              </div>
              <span className="material-symbols-outlined text-light-tertiary dark:text-dark-tertiary text-2xl">
                gavel
              </span>
            </header>

            <div className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant p-gutter-md flex items-center justify-between gap-gutter-sm">
              <div className="flex items-center gap-gutter-sm">
                <span className="material-symbols-outlined text-light-primary dark:text-dark-primary text-lg">
                  description
                </span>
                <div>
                  <p className="text-sm font-semibold">Acme_Expense_Policy_2026.pdf</p>
                  <p className="text-xs text-light-on-surface-variant">50 pages indexed • Dinner limit $50/person</p>
                </div>
              </div>
              <span className="px-gutter-sm py-0.5 rounded-full bg-success-container text-on-success-container text-xs font-medium">
                Active
              </span>
            </div>

            <div
              role="alert"
              className={`rounded-md p-gutter-md flex flex-col gap-gutter-sm ${
                policyStatus.flagged
                  ? 'bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container'
                  : 'bg-success-container text-on-success-container'
              }`}
            >
              <div className="flex items-start gap-gutter-sm">
                <span className="material-symbols-outlined text-lg shrink-0">
                  {policyStatus.flagged ? 'warning' : 'verified'}
                </span>
                <div>
                  <p className="text-sm font-semibold">
                    {policyStatus.flagged ? 'Policy Flag Triggered' : 'Policy Audit Passed'}
                  </p>
                  <p className="text-sm mt-0.5">{policyStatus.message}</p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-gutter-xs pt-gutter-xs">
                <input
                  type="text"
                  value={clientJustification}
                  onChange={(e) => setClientJustification(e.target.value)}
                  placeholder="Attach client names & justification (e.g., 4 clients from Northstar)"
                  className="flex-1 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant px-gutter-sm py-gutter-xs text-sm text-light-on-surface dark:text-dark-on-surface"
                />
                <button
                  type="button"
                  onClick={() =>
                    setPolicyStatus({
                      flagged: false,
                      message: `Policy Flag Resolved: Attached "${
                        clientJustification.trim() || '4 Northstar Logistics stakeholders'
                      }" ($50/person compliant).`,
                    })
                  }
                  className="px-gutter-md py-gutter-xs rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-xs font-medium whitespace-nowrap"
                >
                  Attach &amp; Verify
                </button>
              </div>
            </div>

            <div className="text-xs text-light-on-surface-variant flex items-center justify-between">
              <span>Auto-audit runs before manager approval</span>
              <span className="font-mono tabular-nums">Rule §14.2-B</span>
            </div>
          </article>
        </div>
      )}

      {/* Panel 3: Polite Pitbull AR */}
      {subTab === 'ar' && (
        <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
          <header className="flex flex-wrap items-start justify-between gap-gutter-md">
            <div>
              <h2 className="font-headline text-[22px] font-semibold">
                The &ldquo;Polite Pitbull&rdquo; — Autonomous Invoice Chasing
              </h2>
              <p className="text-sm text-light-on-surface-variant">
                Accounts Receivable tracker with Gemini API tone escalation
              </p>
            </div>
            <div className="inline-flex p-gutter-xs rounded-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant">
              {[
                { days: 5, label: 'Day 5: Polite' },
                { days: 15, label: 'Day 15: Firm' },
                { days: 35, label: 'Day 35: Serious' },
              ].map((opt) => (
                <button
                  key={opt.days}
                  type="button"
                  onClick={() => generateChaseEmail(selectedInvoice, opt.days)}
                  className={`px-gutter-md py-gutter-xs rounded-full text-xs font-medium ${
                    pitbullDays === opt.days
                      ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                      : 'text-light-on-surface-variant'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </header>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg">
            <div className="lg:col-span-5 flex flex-col gap-gutter-sm">
              {INVOICES.map((inv) => {
                const active = inv.id === selectedInvoice.id;
                return (
                  <button
                    key={inv.id}
                    type="button"
                    onClick={() => generateChaseEmail(inv, inv.days)}
                    className={`text-left rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border p-gutter-md flex items-center justify-between gap-gutter-sm ${
                      active ? 'border-light-primary dark:border-dark-primary' : 'border-light-outline-variant'
                    }`}
                  >
                    <div>
                      <p className="text-sm font-semibold">{inv.name}</p>
                      <p
                        className={`font-mono text-xs tabular-nums ${
                          inv.days > 30 ? 'text-light-error dark:text-dark-error' : 'text-light-on-surface-variant'
                        }`}
                      >
                        {inv.id} • {inv.days} days overdue
                      </p>
                    </div>
                    <span className="font-mono text-base font-semibold tabular-nums">{inv.amount}</span>
                  </button>
                );
              })}
            </div>

            <div className="lg:col-span-7 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant p-gutter-md flex flex-col justify-between gap-gutter-md">
              <div className="flex flex-col gap-gutter-xs">
                <div className="flex items-center justify-between border-b border-light-outline-variant pb-gutter-xs">
                  <span className="text-sm font-semibold">
                    Follow-up: {selectedInvoice.id} ({selectedInvoice.amount})
                  </span>
                  <span className="px-gutter-sm py-0.5 rounded-full bg-warning-container text-on-warning-container text-xs font-medium">
                    Day {pitbullDays}
                  </span>
                </div>
                <p className="text-sm whitespace-pre-line pt-gutter-xs text-pretty">
                  {chasing ? 'Drafting tailored email via Gemini...' : pitbullEmail}
                </p>
              </div>
              <div className="flex items-center justify-between gap-gutter-sm pt-gutter-xs border-t border-light-outline-variant">
                <span className="text-xs text-light-on-surface-variant">{pitbullStatus}</span>
                <button
                  type="button"
                  disabled={chasing}
                  onClick={() => generateChaseEmail(selectedInvoice, pitbullDays)}
                  className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-sm font-semibold disabled:opacity-60"
                >
                  <span className="material-symbols-outlined text-base">auto_awesome</span>
                  <span>{chasing ? 'Generating...' : 'Regenerate with Gemini'}</span>
                </button>
              </div>
            </div>
          </div>
        </article>
      )}
    </section>
  );
}
