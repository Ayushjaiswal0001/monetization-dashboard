import { useState, useEffect } from 'react';
import type { GetStaticProps } from 'next';
import {
  ChannelHealthStrip,
  DashboardNav,
  EpisodeManifestCard,
  HarmonicWave,
  QuickStart,
  AgenticFlow,
  type ChannelHealthRow,
  type EpisodeManifest
} from '../components/dashboard-ui';
import {
  Activity,
  Users,
  TrendingUp,
  Brain,
  Video,
  Instagram,
  Youtube,
  BarChart3,
  Clock,
  CheckCircle,
  Filter
} from 'lucide-react';

interface Agent {
  id: string;
  name: string;
  type: string;
  status: 'online' | 'offline' | 'running' | 'working' | 'idle' | 'stopped' | 'paused';
  channel: string;
  platform: string;
  description?: string;
  tasks: number;
  successRate: number;
  lastActivity?: string;
  metrics?: {
    retention: number;
    hookScore: number;
    quality: number;
    viralMultiplier: number;
  };
}

interface ChannelAnalytics {
  watchTime?: number;
  avgViewDuration?: number;
  ctr?: number;
  engagementRate?: number;
  totalViews?: number;
  reach?: number;
  impressions?: number;
  engagement?: number;
  saves?: number;
  totalPosts?: number;
}

interface Channel {
  id: string;
  name: string;
  platform: string;
  url: string;
  followers: number | null;
  growth: number | null;
  revenue: number | null;
  views: number | null;
  videoCount: number | null;
  mediaCount: number | null;
  lastAudit: string | null;
  contentQuality: number | null;
  dataSource: 'youtube-data-api' | 'instagram-graph-api' | 'unavailable';
  updatedAt: string | null;
  analytics?: ChannelAnalytics;
}

interface Metrics {
  totalTasks: number | null;
  completedTasks: number | null;
  successRate: number | null;
  avgResponseTime: number | null;
  hnswSearchLatency: number | null;
  memoryUsage: number | null;
  cpuUsage: number | null;
  rufloVersion?: string;
  swarmTopology?: string;
}

interface SwarmState {
  agents: Agent[];
  channels: Channel[];
  metrics: Metrics;
}

const AGENT_STATUS_DOT: Record<string, string> = {
  online: 'agent-dot is-online',
  running: 'agent-dot is-online',
  working: 'agent-dot is-working',
  idle: 'agent-dot is-idle',
  stopped: 'agent-dot is-offline',
  paused: 'agent-dot is-working',
  offline: 'agent-dot is-offline'
};

const EMPTY_SWARM_STATE: SwarmState = {
  agents: [],
  channels: [],
  metrics: {
    totalTasks: null,
    completedTasks: null,
    successRate: null,
    avgResponseTime: null,
    hnswSearchLatency: null,
    memoryUsage: null,
    cpuUsage: null
  }
};

export default function Home({ manifest }: { manifest: EpisodeManifest | null }) {
  const [swarmState, setSwarmState] = useState<SwarmState>(EMPTY_SWARM_STATE);
  const [loading, setLoading] = useState(true);
  const [swarmError, setSwarmError] = useState<string | null>(null);
  const [selectedPlatform, setSelectedPlatform] = useState<'all' | 'youtube' | 'instagram' | 'cross'>('all');
  const [autoRefresh] = useState(true);
  const [wsConnected, setWsConnected] = useState(false);
  const [wsError, setWsError] = useState(false);
  const [healthRows, setHealthRows] = useState<ChannelHealthRow[]>([]);

  useEffect(() => {
    let mounted = true;
    // Fetch initial state with enhanced data
    const fetchSwarmState = async () => {
      try {
        const response = await fetch('/api/swarm');
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = await response.json();
        if (mounted) {
          setSwarmState({ ...EMPTY_SWARM_STATE, ...data, metrics: { ...EMPTY_SWARM_STATE.metrics, ...(data.metrics || {}) } });
          setSwarmError(null);
          setLoading(false);
        }
      } catch (error) {
        console.error('Failed to fetch swarm state:', error);
        if (mounted) {
          setSwarmError(error instanceof Error ? error.message : 'Request failed');
          setLoading(false);
        }
      }
    };

    fetchSwarmState();

    // Only connect when a deployed runtime explicitly configures a public WebSocket URL.
    const socketUrl = process.env.NEXT_PUBLIC_WS_URL;
    if (!socketUrl) return;

    const ws = new WebSocket(socketUrl);

    ws.onopen = () => {
      console.log('Connected to swarm dashboard WebSocket');
      setWsConnected(true);
      setWsError(false);
    };

    ws.onerror = (error: Event) => {
      console.log('WebSocket connection error (falling back to polling):', error);
      setWsConnected(false);
      setWsError(true);
    };

    ws.onclose = () => {
      setWsConnected(false);
      // WebSocket disconnected - rely on polling
    };

    ws.onmessage = (event: MessageEvent) => {
      try {
        const data = JSON.parse(event.data);

        switch (data.type) {
          case 'connected':
            // Initial state from server includes agentState as object with agent IDs as keys
            console.log('WebSocket connected, initial state received');
            if (data.agents) {
              const agentList = Object.entries(data.agents).map(([id, agent]: [string, any]) => ({
                id,
                ...agent
              }));
              setSwarmState(prev => ({
                ...prev,
                agents: agentList
              }));
            }
            if (data.queue) {
              setSwarmState(prev => ({
                ...prev,
                metrics: {
                  ...prev.metrics,
                  totalTasks: data.queue.pending + data.queue.completed,
                  completedTasks: data.queue.completed
                }
              }));
            }
            break;

          case 'agentStatus':
            // Server sends agentStatus with agentId, status, and metrics
            setSwarmState(prev => ({
              ...prev,
              agents: prev.agents.map(a => a.id === data.agent ? { ...a, status: data.status, metrics: data.metrics } : a)
            }));
            break;

          case 'metricsSnapshot':
            // Server sends nested metrics object with metrics and taskQueue
            setSwarmState(prev => ({
              ...prev,
              metrics: {
                ...prev.metrics,
                ...data.metrics,
                totalTasks: (data.taskQueue?.pending || 0) + (data.taskQueue?.completed || 0),
                completedTasks: data.taskQueue?.completed || 0
              }
            }));
            break;

          case 'taskQueueUpdate':
            setSwarmState(prev => ({
              ...prev,
              metrics: {
                ...prev.metrics,
                totalTasks: data.pending + data.completed,
                completedTasks: data.completed
              }
            }));
            break;

          case 'skillExecutionStarted':
          case 'agentExecutionStarted':
          case 'skillExecutionComplete':
          case 'agentExecutionComplete':
          case 'skillExecutionRunning':
            console.log(`Skill execution event:`, data.type, data);
            break;

          default:
            console.log('WebSocket message received:', data.type, data);
            break;
        }
      } catch (e) {
        console.error('Error processing WebSocket message:', e);
      }
    };

    return () => {
      mounted = false;
      ws?.close();
    };
  }, []);

  // Auto-refresh polling for backup
  useEffect(() => {
    if (!autoRefresh) return;

    const interval = setInterval(() => {
      fetch('/api/swarm')
        .then(res => res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`)))
        .then(data => {
          setSwarmState({ ...EMPTY_SWARM_STATE, ...data, metrics: { ...EMPTY_SWARM_STATE.metrics, ...(data.metrics || {}) } });
          setSwarmError(null);
        })
        .catch(err => console.error('Polling error:', err));
    }, 60000);

    return () => clearInterval(interval);
  }, [autoRefresh]);

  const agents = Array.isArray(swarmState.agents) ? swarmState.agents : [];
  const channels = Array.isArray(swarmState.channels) ? swarmState.channels : [];
  const filteredAgents = selectedPlatform === 'all'
    ? agents
    : agents.filter(a => a.platform === selectedPlatform || a.channel === 'both');
  const activeAgents = agents.filter(agent => ['online', 'running', 'working'].includes(agent.status)).length;
  const natkhatRow = healthRows.find(row => row.id === 'natkhat-toons') || null;

  const getAgentIcon = (channel: string, platform: string) => {
    if (platform === 'youtube' || channel === 'NatkhatToons-n5' || channel === 'academicbiohacker' || channel === 'nexusnode012') return <Youtube className="agent-icon is-youtube" aria-hidden="true" />;
    if (platform === 'instagram' || channel === 'clipnest7876') return <Instagram className="agent-icon is-instagram" aria-hidden="true" />;
    if (platform === 'cross' || channel === 'both') return <Video className="agent-icon is-cross" aria-hidden="true" />;
    return <Brain className="agent-icon" aria-hidden="true" />;
  };

  const platformLabels = {
    all: 'All platforms',
    youtube: 'YouTube',
    instagram: 'Instagram',
    cross: 'Cross-platform'
  };

  const runtimeLine = swarmState.metrics.cpuUsage == null || swarmState.metrics.memoryUsage == null
    ? 'No agent runtime is connected. Runtime metrics stay empty until one reports.'
    : `CPU ${Math.round(swarmState.metrics.cpuUsage * 100)}% · Memory ${Math.round(swarmState.metrics.memoryUsage * 100)}%`;

  return (
    <div className="studio">
      <header className="studio-header">
        <div className="studio-shell">
          <HarmonicWave />
          <div className="studio-masthead">
            <div className="studio-heading">
              <p className="studio-eyebrow">Multi-channel studio console</p>
              <h1>Studio Desk</h1>
              <p className="studio-sub">Channel health, automation agents and the current episode queue in one calm view.</p>
            </div>
            <div className="studio-status" aria-label="Connection status">
              <span className="studio-status-pill">
                <span className={`agent-dot ${wsConnected ? 'is-online' : wsError ? 'is-failed' : 'is-working'}`} aria-hidden="true" />
                {wsConnected ? 'Live (WebSocket)' : wsError ? 'WebSocket unavailable · polling' : 'Polling every 60s'}
              </span>
              <span className="studio-status-meta tnum">{activeAgents} agents active</span>
              <span className="studio-status-meta">{loading ? 'Loading…' : swarmError ? 'Swarm API unavailable' : 'Ready'}</span>
            </div>
          </div>
        </div>
      </header>

      <a href="#episode-manifest" className="studio-jump-link">Jump to episode manifest</a>

      <DashboardNav active="/" />

      <main className="studio-shell studio-main">
        <ChannelHealthStrip onRowsChange={setHealthRows} />

        <div className="studio-bento">
          <div className="studio-col-main">
            <section className="studio-card" aria-label="Runtime metrics">
              <div className="studio-card-head">
                <h2><Activity size={16} aria-hidden="true" /> Runtime at a glance</h2>
                <span className="studio-card-note">Latest snapshot from /api/swarm</span>
              </div>
              <div className="studio-metrics">
                <MetricTile
                  title="Total tasks"
                  value={swarmState.metrics.totalTasks?.toString() ?? '—'}
                  note={swarmState.metrics.totalTasks == null ? 'No runtime data' : `${swarmState.metrics.completedTasks ?? 0} completed`}
                  icon={<Activity size={16} />}
                />
                <MetricTile
                  title="Success rate"
                  value={swarmState.metrics.successRate == null ? '—' : `${Math.round(swarmState.metrics.successRate * 100)}%`}
                  note={swarmState.metrics.successRate == null ? 'No runtime data' : 'Completed tasks'}
                  icon={<CheckCircle size={16} />}
                />
                <MetricTile
                  title="Avg response"
                  value={swarmState.metrics.avgResponseTime == null ? '—' : `${swarmState.metrics.avgResponseTime} ms`}
                  note={swarmState.metrics.avgResponseTime == null ? 'No runtime data' : 'Per task'}
                  icon={<Clock size={16} />}
                />
                <MetricTile
                  title="Search latency"
                  value={swarmState.metrics.hnswSearchLatency == null ? '—' : `${swarmState.metrics.hnswSearchLatency} ms`}
                  note={swarmState.metrics.hnswSearchLatency == null ? 'No runtime data' : 'HNSW index'}
                  icon={<BarChart3 size={16} />}
                />
              </div>
              <p className="studio-footline">{runtimeLine}</p>
            </section>

            <section className="studio-card" aria-label="Active agents">
              <div className="studio-card-head">
                <h2><Users size={16} aria-hidden="true" /> Active agents <span className="count-chip tnum">{filteredAgents.length}</span></h2>
                <div className="studio-filter" role="group" aria-label="Filter agents by platform">
                  <Filter size={14} aria-hidden="true" />
                  {Object.entries(platformLabels).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={selectedPlatform === key}
                      onClick={() => setSelectedPlatform(key as typeof selectedPlatform)}
                      className="studio-filter-pill"
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              {swarmError && (
                <p className="studio-inline-error" role="alert">Could not load agents from /api/swarm ({swarmError}).</p>
              )}
              {filteredAgents.length ? (
                <div className="agent-grid">
                  {filteredAgents.map(agent => (
                    <AgentCard key={agent.id} agent={agent} getIcon={getAgentIcon} />
                  ))}
                </div>
              ) : (
                <p className="studio-empty">
                  {loading ? 'Loading agents…' : swarmError ? 'Agent list is unavailable right now.' : 'No agents reported for this filter yet.'}
                </p>
              )}
            </section>

            <section className="studio-card" aria-label="Content channels">
              <div className="studio-card-head">
                <h2><TrendingUp size={16} aria-hidden="true" /> Content channels <span className="count-chip tnum">{channels.length}</span></h2>
                <span className="studio-card-note">Public channel statistics</span>
              </div>
              {channels.length ? (
                <div className="channel-grid">
                  {channels.map(channel => (
                    <ChannelCard key={channel.id} channel={channel} />
                  ))}
                </div>
              ) : (
                <p className="studio-empty">
                  {loading ? 'Loading channels…' : swarmError ? 'Channel stats are unavailable right now.' : 'No channel statistics are reported yet.'}
                </p>
              )}
            </section>
          </div>

          <aside className="studio-col-side" aria-label="Workspace panels">
            <EpisodeManifestCard manifest={manifest} healthRow={natkhatRow} />
            <AgenticFlow />
            <QuickStart />
          </aside>
        </div>
      </main>
    </div>
  );
}

export const getStaticProps: GetStaticProps<{ manifest: EpisodeManifest | null }> = async () => {
  let manifest: EpisodeManifest | null = null;
  try {
    manifest = JSON.parse(process.env.MOMO_MANIFEST_SNAPSHOT || 'null') as EpisodeManifest | null;
  } catch {
    manifest = null;
  }
  return { props: { manifest } };
};

function MetricTile({ title, value, note, icon }: { title: string; value: string; note: string; icon: React.ReactNode }) {
  return (
    <div className="metric-tile">
      <span className="metric-tile-icon" aria-hidden="true">{icon}</span>
      <p className="metric-tile-label">{title}</p>
      <p className="metric-tile-value tnum">{value}</p>
      <p className="metric-tile-note">{note}</p>
    </div>
  );
}

function AgentCard({ agent, getIcon }: {
  agent: Agent;
  getIcon: (channel: string, platform: string) => React.ReactNode;
}) {
  return (
    <article className="agent-card">
      <div className="agent-card-head">
        <div className="agent-card-id">
          {getIcon(agent.channel, agent.platform)}
          <h3 className="agent-card-title">{agent.name}</h3>
        </div>
        <span className="agent-status">
          <span className={AGENT_STATUS_DOT[agent.status] || 'agent-dot is-idle'} title={agent.status} aria-label={`Status: ${agent.status}`} />
          <span className="agent-status-word">{agent.status}</span>
        </span>
      </div>
      <p className="agent-card-description">{agent.description || agent.channel}</p>
      <div className="agent-card-meta tnum">
        <span>Tasks: {Number.isFinite(agent.tasks) ? agent.tasks : '—'}</span>
        <span>Success: {Number.isFinite(agent.successRate) ? `${Math.round(agent.successRate * 100)}%` : '—'}</span>
      </div>
    </article>
  );
}

function ChannelCard({ channel }: { channel: Channel }) {
  const isYouTube = channel.platform === 'youtube';
  return (
    <article className="channel-card">
      <div className="channel-card-head">
        <span className={`channel-platform ${isYouTube ? 'is-youtube' : 'is-instagram'}`} aria-hidden="true">
          {isYouTube ? <Youtube size={15} /> : <Instagram size={15} />}
        </span>
        <div className="channel-card-id">
          <h3>{channel.name}</h3>
          <p>{isYouTube ? 'YouTube' : channel.platform} · {channel.dataSource !== 'unavailable' ? 'live public stats' : 'stats unavailable'}</p>
        </div>
      </div>
      <div className={`channel-stats ${isYouTube ? 'cols-3' : 'cols-2'}`}>
        <div>
          <p className="channel-stat-value tnum">{channel.followers?.toLocaleString() ?? '—'}</p>
          <p className="channel-stat-label">{isYouTube ? 'Subscribers' : 'Followers'}</p>
        </div>
        <div>
          <p className="channel-stat-value tnum">{isYouTube ? (channel.views?.toLocaleString() ?? '—') : (channel.mediaCount?.toLocaleString() ?? '—')}</p>
          <p className="channel-stat-label">{isYouTube ? 'Lifetime views' : 'Media'}</p>
        </div>
        {isYouTube && (
          <div>
            <p className="channel-stat-value tnum">{channel.videoCount?.toLocaleString() ?? '—'}</p>
            <p className="channel-stat-label">Videos</p>
          </div>
        )}
      </div>
    </article>
  );
}
