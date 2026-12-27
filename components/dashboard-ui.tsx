import { useEffect, useState, type RefObject } from 'react';
import Link from 'next/link';
import { ArrowDown, BookOpen, CheckCircle2, ChevronDown, Clapperboard, Gauge, NotebookPen, Sparkles, Waypoints, X } from 'lucide-react';

const tabs = [
  ['Dashboard', '/', 'Overview of channels, runtime and key activity'],
  ['Agents', '/agents', 'Filter, run and monitor your agents'],
  ['Plugins', '/agents/plugins', 'Explore agents backed by connected tools'],
  ['Instagram AI', '/agents/instagram-skills', 'Browse Instagram writing and growth skills'],
  ['Schedules', '/schedules', 'Review and manage upcoming content'],
  ['Analytics', '/analytics', 'Compare channel and content performance'],
  ['Trends', '/trends', 'Find current YouTube topics and patterns']
] as const;

export function DashboardNav({ active }: { active: string }) {
  return (
    <nav aria-label="Main navigation" className="dashboard-nav">
      <div className="dashboard-nav-inner nav-x-scroll">
        {tabs.map(([label, href, description]) => (
          <Link
            key={href}
            href={href}
            title={description}
            aria-current={active === href ? 'page' : undefined}
            className={`dashboard-nav-link ${active === href ? 'is-active' : ''}`}
          >
            {label}
          </Link>
        ))}
      </div>
    </nav>
  );
}

export function QuickStart() {
  const [open, setOpen] = useState(false);
  return (
    <section className="quick-start" aria-label="Quick start guide">
      <button type="button" className="quick-start-toggle" aria-expanded={open} onClick={() => setOpen(value => !value)}>
        <span className="quick-start-icon"><BookOpen size={16} /></span>
        <span className="quick-start-copy"><strong>Quick start</strong><span>What this dashboard controls and where to go next</span></span>
        <ChevronDown className={`quick-start-chevron ${open ? 'is-open' : ''}`} size={18} />
      </button>
      {open && (
        <div className="quick-start-content">
          <div className="quick-start-intro">
            <h2>One workspace for your content operation.</h2>
            <p>Monitor four channels, keep scheduled automation in view, and manually run an agent when you need a focused task.</p>
          </div>
          <div className="quick-start-grid">
            <div><span className="step-number">01</span><strong>Monitor</strong><p>Check channel health, scheduled jobs and performance from the dashboard.</p></div>
            <div><span className="step-number">02</span><strong>Unlock actions</strong><p>On Agents and Schedules, paste the API key configured as <code>AGENT_REACH_API_KEY</code> and save it for this browser session.</p></div>
            <div><span className="step-number">03</span><strong>Choose a workspace</strong><p>Use the tabs below for agents, tools, schedules, analytics and trends.</p></div>
          </div>
          <div className="quick-start-links" aria-label="Dashboard areas">
            {tabs.slice(1).map(([label, href, description]) => <Link key={href} href={href} title={description}>{label}</Link>)}
          </div>
        </div>
      )}
    </section>
  );
}

interface ChannelHealthRow {
  id: string;
  label: string;
  handle: string;
  state: 'ok' | 'failed' | 'not_wired' | 'no_data';
  lastPostDate: string;
  lastPostUrl: string | null;
  nextScheduled: string;
  authStatus: string;
  pendingDrafts: string;
  lastError: string;
  source: string;
}

const HEALTH_STATE_STYLE: Record<string, { label: string; className: string }> = {
  ok: { label: 'OK', className: 'border-emerald-300 bg-emerald-50 text-emerald-700' },
  failed: { label: 'FAILED', className: 'border-red-300 bg-red-50 text-red-700' },
  not_wired: { label: 'NOT WIRED', className: 'border-amber-300 bg-amber-50 text-amber-800' },
  no_data: { label: 'NO DATA', className: 'border-slate-300 bg-slate-50 text-slate-600' }
};

export function ChannelHealthStrip() {
  const [rows, setRows] = useState<ChannelHealthRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      try {
        const res = await fetch('/api/channel-health', { cache: 'no-store' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (!mounted) return;
        setRows(Array.isArray(data.channels) ? data.channels : []);
        setUpdatedAt(data.updatedAt || null);
        setError(null);
      } catch (err) {
        if (mounted) setError(err instanceof Error ? err.message : 'Health check failed');
      }
    };
    load();
    const timer = setInterval(load, 60000);
    return () => {
      mounted = false;
      clearInterval(timer);
    };
  }, []);

  return (
    <section aria-label="4-channel health" className="mb-6 rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800">
      <div className="flex items-center justify-between px-4 pt-3">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">4-Channel Health</h2>
        <span className="text-[11px] text-slate-500 dark:text-slate-400">
          {error ? `Unavailable: ${error}` : updatedAt ? `Updated ${new Date(updatedAt).toLocaleTimeString()}` : 'Loading…'}
        </span>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px bg-slate-100 dark:bg-slate-700 rounded-b-lg overflow-hidden mt-3">
        {(rows.length ? rows : Array.from({ length: 4 }, (_, i) => null)).map((row, index) => (
          <div key={row?.id || `skeleton-${index}`} className="bg-white dark:bg-slate-800 p-3 text-[11px] leading-5">
            {row ? (
              <>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{row.label}</p>
                  <span className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-semibold tracking-wide ${(HEALTH_STATE_STYLE[row.state] || HEALTH_STATE_STYLE.no_data).className}`}>
                    {(HEALTH_STATE_STYLE[row.state] || HEALTH_STATE_STYLE.no_data).label}
                  </span>
                </div>
                <p className="text-slate-500 dark:text-slate-400 mb-1">{row.handle}</p>
                <p className="text-slate-600 dark:text-slate-300">
                  <span className="text-slate-500">Last post:</span>{' '}
                  {row.lastPostUrl ? (
                    <a href={row.lastPostUrl} target="_blank" rel="noreferrer" className="text-blue-600 underline">{row.lastPostDate}</a>
                  ) : row.lastPostDate}
                </p>
                <p className="text-slate-600 dark:text-slate-300"><span className="text-slate-500">Next scheduled:</span> {row.nextScheduled}</p>
                <p className="text-slate-600 dark:text-slate-300"><span className="text-slate-500">Auth:</span> {row.authStatus}</p>
                <p className="text-slate-600 dark:text-slate-300"><span className="text-slate-500">Pending drafts:</span> {row.pendingDrafts}</p>
                <p className={row.lastError === '—' ? 'text-slate-400' : 'text-red-600 dark:text-red-400'}>
                  <span className="text-slate-500">Last error:</span> {row.lastError}
                </p>
              </>
            ) : (
              <p className="text-slate-400">Loading…</p>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}

export function HarmonicWave({ className = '' }: { className?: string }) {
  return (
    <svg className={`harmonic-wave ${className}`} viewBox="0 0 900 120" preserveAspectRatio="none" aria-hidden="true">
      <path className="wave-line wave-line-one" d="M0 62 C110 62 110 26 220 26 S330 98 450 62 560 26 675 62 790 98 900 54" />
      <path className="wave-line wave-line-two" d="M0 78 C110 78 130 45 235 48 S345 88 455 72 565 42 675 70 785 90 900 66" />
      <path className="wave-line wave-line-three" d="M0 45 C110 45 120 82 230 76 S350 36 460 50 570 82 680 52 790 35 900 58" />
    </svg>
  );
}

const flowSteps = [
  { label: 'Trend / Idea', href: '/trends', icon: Sparkles },
  { label: 'Planner & Script', href: '/agents', icon: NotebookPen },
  { label: 'Short / Reel / Asset', href: '/agents/plugins', icon: Clapperboard },
  { label: 'Schedule & Audit', href: '/schedules', icon: Gauge }
];

export function AgenticFlow() {
  return (
    <section className="agentic-flow" aria-label="Content workflow">
      <div className="agentic-flow-heading"><Waypoints size={15} /><span>Content flow</span><span className="flow-caption">from idea to review</span></div>
      <div className="flow-steps">
        {flowSteps.map(({ label, href, icon: Icon }, index) => (
          <div className="flow-step-wrap" key={label}>
            <Link className="flow-step" href={href}>
              <span className="flow-step-icon"><Icon size={15} /></span>
              <span>{label}</span>
            </Link>
            {index < flowSteps.length - 1 && <span className="flow-connector" aria-hidden="true"><ArrowDown size={14} /></span>}
          </div>
        ))}
      </div>
      <span className="sr-only">Workflow links lead to trends, agents, plugins and schedules.</span>
    </section>
  );
}

export function OperatorKeyPanel({
  value,
  saved,
  highlighted,
  inputRef,
  onChange,
  onSave,
  title = 'Operator key',
  help = 'Paste the AGENT_REACH_API_KEY from your Vercel project settings. It stays in this browser session.',
  savedLabel = 'Saved for this session',
  unsavedLabel = 'Needed only for protected actions',
  placeholder = 'Paste operator key',
  inputId = 'operator-key',
  compact = false
}: {
  value: string;
  saved: boolean;
  highlighted?: boolean;
  inputRef?: RefObject<HTMLInputElement>;
  onChange: (value: string) => void;
  onSave: () => void;
  title?: string;
  help?: React.ReactNode;
  savedLabel?: string;
  unsavedLabel?: string;
  placeholder?: string;
  inputId?: string;
  compact?: boolean;
}) {
  const panelId = `${inputId}-panel`;
  const helpId = `${inputId}-help`;
  return (
    <section id={panelId} className={`operator-key-panel ${compact ? 'compact' : ''} ${highlighted ? 'needs-attention' : ''}`} aria-label={title}>
      <div className="operator-key-heading">
        <strong>{title}</strong>
        {saved ? <span className="key-saved"><CheckCircle2 size={14} /> {savedLabel}</span> : <span className="key-unsaved">{unsavedLabel}</span>}
      </div>
      <p>{help}</p>
      <div className="operator-key-controls">
        <input
          ref={inputRef}
          id={inputId}
          type="password"
          autoComplete="current-password"
          value={value}
          onChange={event => onChange(event.target.value)}
          placeholder={placeholder}
          aria-label={title}
          aria-describedby={helpId}
        />
        <button type="button" onClick={onSave} className="warm-button">Save key</button>
      </div>
      <span id={helpId} className="sr-only">{typeof help === 'string' ? help : title}</span>
    </section>
  );
}

export function Toast({
  kind,
  message,
  onDismiss
}: {
  kind: 'success' | 'error';
  message: string;
  onDismiss: () => void;
}) {
  return (
    <div className="toast-stack" aria-live="polite">
      <div role={kind === 'error' ? 'alert' : 'status'} className={`toast ${kind === 'error' ? 'toast-error' : 'toast-success'}`}>
        <span>{message}</span>
        <button type="button" onClick={onDismiss} aria-label="Dismiss message"><X size={15} /></button>
      </div>
    </div>
  );
}
