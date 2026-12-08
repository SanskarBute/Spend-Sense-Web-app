import { useState, type FormEvent } from 'react';
import type { StartupChecklistItem } from '../types';

interface StartupViewProps {
  subTab: 'burn' | 'customers' | 'activity';
  onSubTabChange: (tab: 'burn' | 'customers' | 'activity') => void;
  onApiLog: (method: string, path: string, status: number, ms: number, note: string) => void;
}

const INITIAL_DOCS: StartupChecklistItem[] = [
  { id: 'd1', name: 'FSSAI License (State / Basic)', timeline: '7–15 days', proofs: 'PAN, Aadhaar, Kitchen Rental Agreement + NOC', done: true },
  { id: 'd2', name: 'Udyam MSME Registration', timeline: '1–2 days', proofs: 'Aadhaar + PAN + Bank IFSC', done: true },
  { id: 'd3', name: 'GST Registration (Regular / Composition)', timeline: '5–7 days', proofs: 'PAN, Electricity Bill, Business Address Proof', done: false },
  { id: 'd4', name: 'Shop & Establishment Act License', timeline: '3–5 days', proofs: 'Owner Photo, Premise Proof, Employee Count', done: false },
  { id: 'd5', name: 'Municipal Health / Trade License', timeline: '10–14 days', proofs: 'FSSAI Receipt, Layout Plan, Property Tax Receipt', done: false },
  { id: 'd6', name: 'Fire Safety NOC (Commercial Kitchen)', timeline: '15–20 days', proofs: 'Floor Plan, Extinguisher Invoice', done: false },
  { id: 'd7', name: 'Company Incorporation (LLP / Pvt Ltd via MCA)', timeline: '7–10 days', proofs: 'DSC, DIN, MOA/AOA, Registered Office NOC', done: false },
];

const INITIAL_LEADS = [
  { id: 'l1', name: 'ByteHub Co-Working Cafeteria', category: 'First Customer Lead', distance: '0.9 km • Baner, Pune', email: 'ops@bytehubpune.in', phone: '+91 98220 44110' },
  { id: 'l2', name: 'Sahyadri Fresh Produce Co.', category: 'Supplier', distance: '1.8 km • Kothrud, Pune', email: 'orders@sahyadrifresh.in', phone: '+91 98230 11892' },
  { id: 'l3', name: 'HostelHive Student Residences', category: 'First Customer Lead', distance: '1.4 km • Viman Nagar, Pune', email: 'warden@hostelhive.in', phone: '+91 97650 88210' },
  { id: 'l4', name: 'EcoWrap Kraft Packaging', category: 'Supplier', distance: '3.2 km • Pimpri, Pune', email: 'sales@ecowrapindia.com', phone: '+91 99210 77345' },
];

export default function StartupView({ subTab, onSubTabChange, onApiLog }: StartupViewProps) {
  const [name, setName] = useState('TiffinCraft Kitchen');
  const [industry, setIndustry] = useState('Food & Cloud Kitchen');
  const [city, setCity] = useState('Pune, Maharashtra');
  const [budget, setBudget] = useState(150000);
  const [audience, setAudience] = useState('Working professionals, Baner tech parks & college hostels');

  const [docs, setDocs] = useState<StartupChecklistItem[]>(INITIAL_DOCS);
  const [advice, setAdvice] = useState(
    '"Cut ₹15,000/month on premature paid ads and custom packaging; reallocate ₹10,000 into hyperlocal WhatsApp sampling and ₹5,000 into Zomato/Swiggy onboarding offers to validate repeat orders first."'
  );
  const [generating, setGenerating] = useState(false);
  const [copied, setCopied] = useState(false);

  const [ads, setAds] = useState(5000);
  const [wa, setWa] = useState(10000);
  const [agg, setAgg] = useState(5000);
  const ops = 4000;

  const [leadFilter, setLeadFilter] = useState('all');
  const [pitchSubject, setPitchSubject] = useState(
    'Gmail Draft: Partnering with ByteHub Co-Working Cafeteria for Daily Tiffins'
  );
  const [pitchBody, setPitchBody] = useState(
    "Hi ByteHub Team,\n\nWe're launching TiffinCraft Kitchen in Baner—fresh, FSSAI-certified home-style lunch boxes for tech teams. Would love to drop off 15 complimentary tasting boxes for your members this Thursday.\n\nBest,\nFounders @ TiffinCraft Kitchen"
  );
  const [pitchStatus, setPitchStatus] = useState('Ready to send');
  const [pitching, setPitching] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);

  const totalBurn = Math.max(ops, ads + wa + agg + ops);
  const runway = (budget / totalBurn).toFixed(1);
  const repeatOrders = Math.round(wa * 0.008 + agg * 0.011 + ads * 0.002);
  const pctAds = Math.round((ads / totalBurn) * 100);
  const pctWa = Math.round((wa / totalBurn) * 100);
  const pctAgg = Math.round((agg / totalBurn) * 100);
  const pctOps = Math.max(0, 100 - pctAds - pctWa - pctAgg);

  async function handleGeneratePlan(e: FormEvent) {
    e.preventDefault();
    setGenerating(true);
    setApiError(null);
    const t0 = performance.now();
    try {
      const res = await fetch('/api/v1/startup/generate-plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, industry, city, budget }),
      });
      const data = await res.json();
      const ms = Math.round(performance.now() - t0);
      if (!res.ok || !data.success) {
        onApiLog('POST', '/api/v1/startup/generate-plan', res.status, ms, data.error || 'Plan error');
        setApiError(data.error || 'Failed to generate launchpad plan.');
        return;
      }
      onApiLog('POST', '/api/v1/startup/generate-plan', 200, ms, `Generated 7-step plan for ${name}`);
      if (Array.isArray(data.checklist) && data.checklist.length > 0) {
        setDocs(
          data.checklist.map((item: { name: string; timeline: string }, idx: number) => ({
            id: `gen-${idx}`,
            name: item.name,
            timeline: item.timeline,
            done: false,
          }))
        );
      }
      if (data.financialAdvice) {
        setAdvice(`"${data.financialAdvice}"`);
      }
    } catch {
      setApiError('Network error generating startup plan.');
    } finally {
      setGenerating(false);
    }
  }

  async function handleColdPitch(leadName: string, category: string, email: string) {
    setPitching(true);
    setApiError(null);
    const t0 = performance.now();
    try {
      const res = await fetch('/api/v1/startup/cold-pitch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ leadName, startupName: name, category, city }),
      });
      const data = await res.json();
      const ms = Math.round(performance.now() - t0);
      if (!res.ok || !data.success) {
        onApiLog('POST', '/api/v1/startup/cold-pitch', res.status, ms, data.error || 'Pitch error');
        setApiError(data.error || 'Failed to generate cold pitch.');
        return;
      }
      onApiLog('POST', '/api/v1/startup/cold-pitch', 200, ms, `Drafted Gemini pitch for ${leadName}`);
      setPitchSubject(`Outreach (${email}): ${category === 'Supplier' ? 'Vendor Quote' : 'Partnership'} with ${leadName}`);
      setPitchBody(data.emailText);
      setPitchStatus(`Gemini drafted pitch for ${leadName}`);
    } catch {
      setApiError('Network error generating cold pitch.');
    } finally {
      setPitching(false);
    }
  }

  function toggleDoc(id: string) {
    setDocs((prev) => prev.map((d) => (d.id === id ? { ...d, done: !d.done } : d)));
  }

  function copyChecklist() {
    const txt = docs.map((d) => `[${d.done ? 'x' : ' '}] ${d.name} (${d.timeline})`).join('\n');
    navigator.clipboard?.writeText(txt).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  }

  const doneCount = docs.filter((d) => d.done).length;
  const filteredLeads = INITIAL_LEADS.filter((l) => leadFilter === 'all' || l.category === leadFilter);

  return (
    <section className="flex flex-col gap-gutter-lg">
      {/* Startup Intake */}
      <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
        <header className="flex flex-wrap items-start justify-between gap-gutter-md">
          <div>
            <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container text-xs font-medium mb-gutter-xs">
              <span className="material-symbols-outlined text-sm">rocket_launch</span>
              Zero-to-One AI Advisor
            </span>
            <h1 className="font-headline text-2xl md:text-[28px] font-semibold">
              Startup Launchpad &amp; Growth Engine
            </h1>
            <p className="text-sm text-light-on-surface-variant">
              Enter your venture details to generate Indian legal registrations, smart burn reallocations, and first-customer pitches.
            </p>
          </div>
          <div className="text-right">
            <p className="text-xs text-light-on-surface-variant">Projected Runway</p>
            <p className="font-headline text-[22px] font-semibold text-light-primary dark:text-dark-primary tabular-nums">
              {runway} months
            </p>
          </div>
        </header>

        <form onSubmit={handleGeneratePlan} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-gutter-md items-end">
          <label className="flex flex-col gap-gutter-xs">
            <span className="text-xs font-medium">Startup Name</span>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant px-gutter-sm py-gutter-xs text-sm"
            />
          </label>
          <label className="flex flex-col gap-gutter-xs">
            <span className="text-xs font-medium">Industry / Niche</span>
            <select
              value={industry}
              onChange={(e) => setIndustry(e.target.value)}
              className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant px-gutter-sm py-gutter-xs text-sm"
            >
              <option value="Food & Cloud Kitchen">Food &amp; Cloud Kitchen</option>
              <option value="EdTech">EdTech</option>
              <option value="D2C Retail">D2C Retail</option>
              <option value="SaaS">SaaS</option>
            </select>
          </label>
          <label className="flex flex-col gap-gutter-xs">
            <span className="text-xs font-medium">City (India)</span>
            <input
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              required
              className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant px-gutter-sm py-gutter-xs text-sm"
            />
          </label>
          <label className="flex flex-col gap-gutter-xs">
            <span className="text-xs font-medium">Initial Budget (₹)</span>
            <input
              type="number"
              step="5000"
              min="25000"
              value={budget}
              onChange={(e) => setBudget(parseFloat(e.target.value || '150000'))}
              required
              className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant px-gutter-sm py-gutter-xs font-mono text-sm tabular-nums"
            />
          </label>
          <button
            type="submit"
            disabled={generating}
            className="inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-sm font-semibold h-10 disabled:opacity-60"
          >
            <span className="material-symbols-outlined text-base">auto_awesome</span>
            <span>{generating ? 'Generating...' : 'Generate Plan'}</span>
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-gutter-sm text-xs text-light-on-surface-variant">
          <span>Target Audience:</span>
          <input
            type="text"
            value={audience}
            onChange={(e) => setAudience(e.target.value)}
            className="flex-1 min-w-[220px] rounded-full bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant px-gutter-md py-1 text-sm text-light-on-surface dark:text-dark-on-surface"
          />
        </div>
      </div>

      {/* Sub-Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-gutter-sm bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant rounded-full p-gutter-xs">
        <div className="flex flex-wrap items-center gap-gutter-xs" role="tablist">
          {([
            ['burn', 'Compliance & Burn'],
            ['customers', 'First Customers & Vendors'],
            ['activity', 'Launchpad Activity'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => onSubTabChange(key)}
              className={`px-gutter-md py-gutter-xs rounded-full text-sm font-semibold ${
                subTab === key
                  ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                  : 'text-light-on-surface-variant'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <span className="hidden sm:inline-flex items-center gap-1.5 px-gutter-md text-xs text-light-on-surface-variant">
          <span className="material-symbols-outlined text-sm text-light-primary dark:text-dark-primary">layers</span>
          Focused Workspace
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

      {/* Panel 1: Compliance & Burn */}
      {subTab === 'burn' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-stretch">
          <article className="lg:col-span-7 bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
            <header className="flex flex-wrap items-start justify-between gap-gutter-sm">
              <div>
                <h2 className="font-headline text-[22px] font-semibold">
                  Indian Registration &amp; Document Checklist
                </h2>
                <p className="text-sm text-light-on-surface-variant">
                  Tailored for {industry} in {city}
                </p>
              </div>
              <div className="flex items-center gap-gutter-xs">
                <span className="px-gutter-sm py-0.5 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container font-mono text-xs tabular-nums">
                  {copied ? 'Copied!' : `${doneCount} / ${docs.length} Ready`}
                </span>
                <button
                  type="button"
                  onClick={copyChecklist}
                  className="px-gutter-sm py-0.5 rounded-full border border-light-outline-variant text-xs"
                >
                  Copy List
                </button>
              </div>
            </header>

            <div className="flex flex-col gap-gutter-xs">
              {docs.map((d) => (
                <label
                  key={d.id}
                  className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant p-gutter-sm flex items-start gap-gutter-sm cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={d.done}
                    onChange={() => toggleDoc(d.id)}
                    className="mt-1 rounded border-light-outline text-light-primary focus:ring-light-primary"
                  />
                  <div className="flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-gutter-xs">
                      <span className={`text-sm font-semibold ${d.done ? 'line-through opacity-70' : ''}`}>
                        {d.name}
                      </span>
                      <span className="font-mono text-xs text-light-primary dark:text-dark-primary tabular-nums">
                        {d.timeline}
                      </span>
                    </div>
                    {d.proofs && (
                      <p className="text-xs text-light-on-surface-variant">Proofs: {d.proofs}</p>
                    )}
                  </div>
                </label>
              ))}
            </div>
          </article>

          <article className="lg:col-span-5 bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-md">
            <header className="flex items-start justify-between gap-gutter-sm">
              <div>
                <h2 className="font-headline text-[22px] font-semibold">Smart Burn &amp; Reinvestment Advisor</h2>
                <p className="text-sm text-light-on-surface-variant">Gemini capital reallocation &amp; runway simulator</p>
              </div>
              <span className="material-symbols-outlined text-light-primary dark:text-dark-primary text-2xl">
                tune
              </span>
            </header>

            <div className="rounded-md bg-light-secondary-container/40 dark:bg-dark-secondary-container/40 border border-light-outline-variant p-gutter-md flex flex-col gap-gutter-xs">
              <span className="text-xs font-medium text-light-primary dark:text-dark-primary">
                Gemini Growth Recommendation
              </span>
              <p className="text-sm text-pretty">{advice}</p>
            </div>

            <div className="flex flex-col gap-gutter-sm">
              <label className="flex flex-col gap-1">
                <div className="flex justify-between text-xs">
                  <span>Paid Ads &amp; Custom Packaging</span>
                  <span className="font-mono tabular-nums">₹{ads.toLocaleString('en-IN')} / mo</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={30000}
                  step={1000}
                  value={ads}
                  onChange={(e) => setAds(Number(e.target.value))}
                  className="w-full accent-light-primary"
                />
              </label>
              <label className="flex flex-col gap-1">
                <div className="flex justify-between text-xs">
                  <span>Hyperlocal WhatsApp Sampling</span>
                  <span className="font-mono tabular-nums">₹{wa.toLocaleString('en-IN')} / mo</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={25000}
                  step={1000}
                  value={wa}
                  onChange={(e) => setWa(Number(e.target.value))}
                  className="w-full accent-light-secondary"
                />
              </label>
              <label className="flex flex-col gap-1">
                <div className="flex justify-between text-xs">
                  <span>Zomato / Swiggy Onboarding Offers</span>
                  <span className="font-mono tabular-nums">₹{agg.toLocaleString('en-IN')} / mo</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={20000}
                  step={1000}
                  value={agg}
                  onChange={(e) => setAgg(Number(e.target.value))}
                  className="w-full accent-light-tertiary"
                />
              </label>
            </div>

            <div className="flex flex-col gap-gutter-xs pt-gutter-xs">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold">Sector Spend Split</span>
                <span className="font-mono text-light-on-surface-variant tabular-nums">100% Allocated</span>
              </div>
              <div className="w-full h-3 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-highest overflow-hidden flex gap-0.5">
                <div className="h-full bg-light-primary dark:bg-dark-primary" style={{ width: `${pctAds}%` }} />
                <div className="h-full bg-light-secondary dark:bg-dark-secondary" style={{ width: `${pctWa}%` }} />
                <div className="h-full bg-light-tertiary dark:bg-dark-tertiary" style={{ width: `${pctAgg}%` }} />
                <div className="h-full bg-warning" style={{ width: `${pctOps}%` }} />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
              <div>
                <p className="text-xs text-light-on-surface-variant">Monthly Growth Burn</p>
                <p className="font-mono text-base font-semibold tabular-nums">
                  ₹{totalBurn.toLocaleString('en-IN')} / mo
                </p>
              </div>
              <div>
                <p className="text-xs text-light-on-surface-variant">Est. Repeat Orders</p>
                <p className="font-mono text-base font-semibold text-light-secondary dark:text-dark-secondary tabular-nums">
                  {repeatOrders} / mo
                </p>
              </div>
            </div>
          </article>
        </div>
      )}

      {/* Panel 2: Customers & Vendors */}
      {subTab === 'customers' && (
        <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
          <header className="flex flex-wrap items-center justify-between gap-gutter-md">
            <div>
              <h2 className="font-headline text-[22px] font-semibold">
                Hyperlocal Vendor &amp; First Customer Discovery
              </h2>
              <p className="text-sm text-light-on-surface-variant">
                Nearby suppliers and B2B/B2C first-customer leads in {city}
              </p>
            </div>
            <div className="inline-flex p-gutter-xs rounded-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant">
              {[
                ['all', 'All'],
                ['Supplier', 'Suppliers'],
                ['First Customer Lead', 'First Customers'],
              ].map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setLeadFilter(k)}
                  className={`px-gutter-md py-gutter-xs rounded-full text-xs font-medium ${
                    leadFilter === k
                      ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                      : 'text-light-on-surface-variant'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </header>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
            {filteredLeads.map((l) => (
              <div
                key={l.id}
                className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant p-gutter-md flex flex-col justify-between gap-gutter-sm"
              >
                <div className="flex items-start justify-between gap-gutter-xs">
                  <div>
                    <p className="text-sm font-semibold">{l.name}</p>
                    <p className="text-xs text-light-on-surface-variant">{l.distance}</p>
                  </div>
                  <span
                    className={`px-gutter-sm py-0.5 rounded-full text-xs font-medium ${
                      l.category === 'Supplier'
                        ? 'bg-light-surface-container-high dark:bg-dark-surface-container-high'
                        : 'bg-success-container text-on-success-container'
                    }`}
                  >
                    {l.category}
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-gutter-xs text-xs text-light-on-surface-variant">
                  <span className="font-mono">{l.email}</span>
                  <span className="font-mono">{l.phone}</span>
                </div>
                <button
                  type="button"
                  disabled={pitching}
                  onClick={() => handleColdPitch(l.name, l.category, l.email)}
                  className="w-full px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container-high border border-light-outline-variant hover:border-light-primary text-xs font-medium text-light-primary dark:text-dark-primary disabled:opacity-60"
                >
                  {pitching ? 'Drafting via Gemini...' : 'Draft Cold Pitch with Gemini'}
                </button>
              </div>
            ))}
          </div>

          <div className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant p-gutter-md flex flex-col gap-gutter-sm">
            <div className="flex flex-wrap items-center justify-between gap-gutter-sm border-b border-light-outline-variant pb-gutter-xs">
              <span className="text-sm font-semibold">{pitchSubject}</span>
              <span className="px-gutter-sm py-0.5 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container text-xs font-medium">
                Gemini Cold Pitch
              </span>
            </div>
            <p className="text-sm whitespace-pre-line text-pretty">{pitchBody}</p>
            <div className="flex items-center justify-between gap-gutter-sm pt-gutter-xs">
              <span className="text-xs text-light-on-surface-variant">{pitchStatus}</span>
              <button
                type="button"
                onClick={() => setPitchStatus('Marked as sent • Follow-up reminder set for +3 days')}
                className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-xs font-medium"
              >
                <span className="material-symbols-outlined text-sm">send</span>
                <span>Mark Pitch Sent</span>
              </button>
            </div>
          </div>
        </article>
      )}
    </section>
  );
}
