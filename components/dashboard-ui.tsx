import { useEffect, useRef, useState, type RefObject } from 'react';
import Link from 'next/link';
import {
  ArrowDown,
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  Clapperboard,
  FileText,
  Gauge,
  NotebookPen,
  Sparkles,
  Waypoints,
  X
} from 'lucide-react';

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
            <div><span className="step-number">03</span><strong>Choose a workspace</strong><p>Use the tabs above for agents, tools, schedules, analytics and trends.</p></div>
          </div>
          <div className="quick-start-links" aria-label="Dashboard areas">
            {tabs.slice(1).map(([label, href, description]) => <Link key={href} href={href} title={description}>{label}</Link>)}
          </div>
        </div>
      )}
    </section>
  );
}

export interface ChannelHealthRow {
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
  ok: { label: 'OK', className: 'health-badge is-ok' },
  failed: { label: 'FAILED', className: 'health-badge is-failed' },
  not_wired: { label: 'NOT WIRED', className: 'health-badge is-not-wired' },
  no_data: { label: 'NO DATA', className: 'health-badge is-no-data' }
};

function healthStyle(state: string) {
  return HEALTH_STATE_STYLE[state] || HEALTH_STATE_STYLE.no_data;
}

export function ChannelHealthStrip({ onRowsChange }: { onRowsChange?: (rows: ChannelHealthRow[]) => void } = {}) {
  const [rows, setRows] = useState<ChannelHealthRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const rowsCb = useRef(onRowsChange);
  rowsCb.current = onRowsChange;

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      try {
        const res = await fetch('/api/channel-health', { cache: 'no-store' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (!mounted) return;
        const nextRows: ChannelHealthRow[] = Array.isArray(data.channels) ? data.channels : [];
        setRows(nextRows);
        setUpdatedAt(data.updatedAt || null);
        setError(null);
        setLoaded(true);
        rowsCb.current?.(nextRows);
      } catch (err) {
        if (mounted) {
          setError(err instanceof Error ? err.message : 'Health check failed');
          setLoaded(true);
        }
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
    <section aria-label="4-channel health" className="health-strip">
      <div className="health-strip-head">
        <div>
          <h2>Channel health</h2>
          <p>Live check of all four channels. Each row reads the recorded publish state.</p>
        </div>
        <span className="health-updated tnum">
          {error ? `Unavailable: ${error}` : updatedAt ? `Updated ${new Date(updatedAt).toISOString().slice(0, 16).replace('T', ' ')} UTC` : 'Loading…'}
        </span>
      </div>
      {error && (
        <p className="health-error" role="alert">Could not load channel health. Retrying every 60s. ({error})</p>
      )}
      <div className="health-grid">
        {(rows.length ? rows : Array.from({ length: 4 }, (_, i) => null)).map((row, index) => {
          if (!row) {
            return (
              <article key={`skeleton-${index}`} className="health-card is-loading" aria-hidden={loaded ? undefined : true}>
                <p className="health-skeleton-line skeleton-title" />
                <p className="health-skeleton-line skeleton-short" />
                <p className="health-skeleton-line" />
                <p className="health-skeleton-line" />
                <p className="health-skeleton-line skeleton-short" />
              </article>
            );
          }
          const style = healthStyle(row.state);
          return (
            <article key={row.id} className={`health-card state-${row.state}`}>
              <header className="health-card-head">
                <h3>{row.label}</h3>
                <span className={style.className}>{style.label}</span>
              </header>
              <p className="health-handle">{row.handle}</p>
              <dl className="health-fields">
                <div>
                  <dt>Last post</dt>
                  <dd className="tnum">
                    {row.lastPostUrl ? (
                      <a href={row.lastPostUrl} target="_blank" rel="noreferrer" className="health-watch-link">
                        {row.lastPostDate}
                        <ArrowUpRight size={12} aria-hidden="true" />
                        <span className="sr-only"> (opens watch page in a new tab)</span>
                      </a>
                    ) : row.lastPostDate}
                  </dd>
                </div>
                <div>
                  <dt>Next scheduled</dt>
                  <dd className="tnum">{row.nextScheduled}</dd>
                </div>
                <div>
                  <dt>Auth status</dt>
                  <dd>{row.authStatus}</dd>
                </div>
                <div>
                  <dt>Drafts</dt>
                  <dd>{row.pendingDrafts}</dd>
                </div>
                <div className="health-fields-wide">
                  <dt>Last error</dt>
                  <dd className={row.lastError === '—' ? 'health-no-error' : 'health-has-error'}>{row.lastError}</dd>
                </div>
              </dl>
            </article>
          );
        })}
      </div>
    </section>
  );
}

export interface EpisodeManifest {
  available: boolean;
  error?: string;
  manifestPath: string;
  episode?: string;
  title?: string;
  channel?: string;
  language?: string;
  clipCount?: number;
  totalDurationSec?: number;
  wordCount?: number;
  voice?: { name: string; rate: string; pitch: string } | null;
  characters?: { id: string; move: string }[];
  clips?: { sceneId: number; durationSec: number; narration: string }[];
  renderSpec?: { loudnessLufs: number; truePeakDb: number; sampleRate: number; channels: number; codec: string; bitrateKbps: number } | null;
}

function formatRuntime(totalSeconds: number): string {
  const secs = Math.max(0, Math.round(totalSeconds));
  const mins = Math.floor(secs / 60);
  const rest = secs % 60;
  return `${mins}:${String(rest).padStart(2, '0')}`;
}

function manifestStatus(healthRow?: ChannelHealthRow | null): { label: string; tone: string; detail: string; url: string | null } {
  if (!healthRow) {
    return { label: 'LOADING', tone: 'is-no-data', detail: 'Waiting for channel health.', url: null };
  }
  if (healthRow.state === 'ok') {
    return {
      label: 'PUBLISHED',
      tone: 'is-ok',
      detail: healthRow.lastPostDate,
      url: healthRow.lastPostUrl
    };
  }
  if (healthRow.state === 'failed') {
    return {
      label: 'BLOCKED',
      tone: 'is-failed',
      detail: healthRow.authStatus && healthRow.authStatus !== '—' ? healthRow.authStatus : 'Publish failed',
      url: null
    };
  }
  return { label: 'NOT PUBLISHED', tone: 'is-no-data', detail: 'No confirmed post recorded yet.', url: null };
}

export function EpisodeManifestCard({
  manifest,
  healthRow
}: {
  manifest: EpisodeManifest | null;
  healthRow?: ChannelHealthRow | null;
}) {
  const [open, setOpen] = useState(false);
  const status = manifestStatus(healthRow);
  const voice = manifest?.voice;
  const duration = manifest?.totalDurationSec || 0;

  if (!manifest || !manifest.available) {
    return (
      <section id="episode-manifest" className="studio-card manifest-card" aria-label="Episode manifest">
        <div className="studio-card-head">
          <h2><FileText size={16} aria-hidden="true" /> Episode manifest</h2>
        </div>
        <p className="studio-muted">Manifest is not available in this build.</p>
      </section>
    );
  }

  return (
    <>
      <section id="episode-manifest" className="studio-card manifest-card" aria-label="Episode manifest">
        <div className="studio-card-head">
          <h2><FileText size={16} aria-hidden="true" /> Episode manifest</h2>
          <span className={`health-badge ${status.tone}`}>{status.label}</span>
        </div>
        <p className="manifest-title">{manifest.title}</p>
        <p className="manifest-path mono">{manifest.manifestPath}</p>
        <dl className="manifest-facts">
          <div><dt>Clips</dt><dd className="tnum">{manifest.clipCount}</dd></div>
          <div><dt>Runtime</dt><dd className="tnum">{formatRuntime(duration)} <span className="manifest-unit">({duration}s)</span></dd></div>
          <div><dt>Words</dt><dd className="tnum">{manifest.wordCount}</dd></div>
          <div><dt>Voice</dt><dd>{voice ? `${voice.name} · ${voice.rate} · ${voice.pitch}` : '—'}</dd></div>
        </dl>
        {healthRow?.state === 'failed' && (
          <p className="manifest-blocker" role="status">
            <strong>Upload blocked.</strong> {healthRow.authStatus}. {healthRow.lastError}
          </p>
        )}
        {status.url && (
          <a className="health-watch-link manifest-watch" href={status.url} target="_blank" rel="noreferrer">
            Watch on YouTube <ArrowUpRight size={12} aria-hidden="true" />
          </a>
        )}
        <button type="button" className="btn btn-secondary manifest-open" onClick={() => setOpen(true)}>
          Open manifest inspector
        </button>
      </section>
      {open && <ManifestDrawer manifest={manifest} status={status} onClose={() => setOpen(false)} />}
    </>
  );
}

function ManifestDrawer({
  manifest,
  status,
  onClose
}: {
  manifest: EpisodeManifest;
  status: { label: string; tone: string; detail: string; url: string | null };
  onClose: () => void;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose]);

  const spec = manifest.renderSpec;
  const voice = manifest.voice;

  return (
    <div className="drawer-root">
      <div className="drawer-backdrop" onClick={onClose} aria-hidden="true" />
      <aside className="drawer-panel" role="dialog" aria-modal="true" aria-labelledby="manifest-drawer-title">
        <header className="drawer-head">
          <div>
            <p className="studio-eyebrow">Read-only inspector</p>
            <h2 id="manifest-drawer-title">{manifest.title}</h2>
          </div>
          <button ref={closeRef} type="button" className="drawer-close" onClick={onClose} aria-label="Close manifest inspector">
            <X size={18} />
          </button>
        </header>
        <div className="drawer-body">
          <div className="drawer-status">
            <span className={`health-badge ${status.tone}`}>{status.label}</span>
            <span className="studio-muted">{status.detail}</span>
          </div>
          {status.url && (
            <a className="health-watch-link" href={status.url} target="_blank" rel="noreferrer">
              {status.url} <ArrowUpRight size={12} aria-hidden="true" />
            </a>
          )}
          <dl className="drawer-facts">
            <div><dt>File</dt><dd className="mono">{manifest.manifestPath}</dd></div>
            <div><dt>Channel</dt><dd>{manifest.channel} · {manifest.language}</dd></div>
            <div><dt>Clips</dt><dd className="tnum">{manifest.clipCount}</dd></div>
            <div><dt>Runtime</dt><dd className="tnum">{formatRuntime(manifest.totalDurationSec || 0)} ({manifest.totalDurationSec}s)</dd></div>
            <div><dt>Words</dt><dd className="tnum">{manifest.wordCount}</dd></div>
            <div><dt>Voice</dt><dd>{voice ? voice.name : '—'}</dd></div>
            <div><dt>Voice rate</dt><dd>{voice ? `${voice.rate}, ${voice.pitch}` : '—'}</dd></div>
            {spec && (
              <div>
                <dt>Audio target</dt>
                <dd className="tnum">
                  {spec.loudnessLufs} LUFS, peak {spec.truePeakDb} dB, {spec.sampleRate / 1000} kHz stereo {spec.codec} {spec.bitrateKbps}k
                </dd>
              </div>
            )}
          </dl>
          {(manifest.characters?.length ?? 0) > 0 && (
            <section className="drawer-section">
              <h3>Characters</h3>
              <ul className="drawer-characters">
                {manifest.characters!.map((character) => (
                  <li key={character.id}>
                    <strong className="mono">{character.id}</strong>
                    <span>{character.move}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <section className="drawer-section">
            <h3>Clips</h3>
            <ol className="drawer-clips">
              {manifest.clips!.map((clip) => (
                <li key={clip.sceneId}>
                  <div className="drawer-clip-head">
                    <span className="tnum">Scene {String(clip.sceneId).padStart(2, '0')}</span>
                    <span className="tnum studio-muted">{clip.durationSec}s</span>
                  </div>
                  <p>{clip.narration}</p>
                </li>
              ))}
            </ol>
          </section>
        </div>
      </aside>
    </div>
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
