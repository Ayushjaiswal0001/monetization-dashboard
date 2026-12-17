import { useState, type RefObject } from 'react';
import Link from 'next/link';
import { ArrowDown, BookOpen, CheckCircle2, ChevronDown, Clapperboard, Gauge, NotebookPen, Sparkles, Waypoints } from 'lucide-react';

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
        <span className="quick-start-icon"><BookOpen size={17} /></span>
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
            <div><span className="step-number">02</span><strong>Unlock actions</strong><p>On Agents, paste the operator key configured as <code>AGENT_REACH_API_KEY</code> and save it for this browser session.</p></div>
            <div><span className="step-number">03</span><strong>Choose a workspace</strong><p>Use the tabs below for agents, tools, schedules, analytics and trends.</p></div>
          </div>
          <div className="quick-start-links" aria-label="Dashboard areas">
            {tabs.slice(1).map(([label, href, description]) => <Link key={href} href={href} title={description}>{label}<span aria-hidden="true"> ↗</span></Link>)}
          </div>
        </div>
      )}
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
      <div className="agentic-flow-heading"><Waypoints size={16} /><span>Content flow</span><span className="flow-caption">from idea to review</span></div>
      <div className="flow-steps">
        {flowSteps.map(({ label, href, icon: Icon }, index) => (
          <div className="flow-step-wrap" key={label}>
            <Link className="flow-step" href={href}>
              <span className="flow-step-icon"><Icon size={16} /></span>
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
  onSave
}: {
  value: string;
  saved: boolean;
  highlighted?: boolean;
  inputRef?: RefObject<HTMLInputElement>;
  onChange: (value: string) => void;
  onSave: () => void;
}) {
  return (
    <section id="operator-key-panel" className={`operator-key-panel ${highlighted ? 'needs-attention' : ''}`} aria-label="Operator key">
      <div className="operator-key-heading">
        <strong>Operator key</strong>
        {saved ? <span className="key-saved"><CheckCircle2 size={14} /> Saved for this session</span> : <span className="key-unsaved">Needed only for Run and Pause</span>}
      </div>
      <p>Paste the <code>AGENT_REACH_API_KEY</code> from your Vercel project settings. It stays in this browser session.</p>
      <div className="operator-key-controls">
        <input
          ref={inputRef}
          id="operator-key"
          type="password"
          autoComplete="current-password"
          value={value}
          onChange={event => onChange(event.target.value)}
          placeholder="Paste operator key"
          aria-label="Operator key, AGENT_REACH_API_KEY"
          aria-describedby="operator-key-help"
        />
        <button type="button" onClick={onSave} className="warm-button">Save key</button>
      </div>
      <span id="operator-key-help" className="sr-only">Paste the AGENT_REACH_API_KEY configured in Vercel project settings.</span>
    </section>
  );
}
