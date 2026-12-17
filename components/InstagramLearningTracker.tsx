import { useState, useEffect } from 'react';
import {
  Brain,
  TrendingUp,
  Award,
  Clock,
  CheckCircle,
  AlertCircle,
  RefreshCw,
  BarChart3,
  LineChart,
  Activity,
  Lightbulb
} from 'lucide-react';

interface LearningSession {
  sessionId: string;
  skillId: string;
  startTime: string;
  endTime?: string;
  status: 'active' | 'completed' | 'failed';
  metrics?: {
    engagementRate: number;
    completionRate: number;
    errorRate: number;
  };
}

interface ImprovementRecord {
  timestamp: string;
  skillId: string;
  improvementType: string;
  previousScore: number;
  newScore: number;
  dataDriven: boolean;
}

interface Props {
  skillId: string;
  onImprovement?: (record: ImprovementRecord) => void;
}

export default function InstagramLearningTracker({ skillId, onImprovement }: Props) {
  const [sessions, setSessions] = useState<LearningSession[]>([]);
  const [improvements, setImprovements] = useState<ImprovementRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [sessionId, setSessionId] = useState<string | null>(null);

  useEffect(() => {
    fetchData();
  }, [skillId]);

  const fetchData = async () => {
    setLoading(true);
    try {
      // Fetch improvement history
      const response = await fetch(`/api/self-improving-instagram?type=history&skillId=${skillId}&limit=20`);
      const data = await response.json();
      setImprovements(data.history || []);

      // Start a new learning session if none active
      await startLearningSession();
    } catch (error) {
      console.error('Failed to fetch learning data:', error);
    } finally {
      setLoading(false);
    }
  };

  const startLearningSession = async () => {
    try {
      const response = await fetch('/api/self-improving-instagram', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'start_learning_session',
          skillId
        })
      });
      const data = await response.json();
      if (data.sessionId) {
        setSessionId(data.sessionId);
      }
    } catch (error) {
      console.error('Failed to start learning session:', error);
    }
  };

  const updateSessionMetrics = async (metrics: LearningSession['metrics']) => {
    if (!sessionId) return;

    try {
      await fetch('/api/self-improving-instagram', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update_session',
          sessionId,
          metrics
        })
      });
    } catch (error) {
      console.error('Failed to update session metrics:', error);
    }
  };

  const completeSession = async () => {
    if (!sessionId) return;

    try {
      const response = await fetch('/api/self-improving-instagram', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'complete_session',
          sessionId
        })
      });
      const data = await response.json();

      if (data.improvements?.length > 0) {
        setImprovements(prev => [...data.improvements, ...prev]);
        onImprovement?.(data.improvements[0]);
      }

      setSessionId(null);
      fetchData();
    } catch (error) {
      console.error('Failed to complete session:', error);
    }
  };

  const triggerSelfImprovement = async (currentScore: number, metrics: any) => {
    try {
      const response = await fetch('/api/self-improving-instagram', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'self_improve',
          skillId,
          currentScore,
          metrics
        })
      });
      const data = await response.json();

      if (data.record) {
        setImprovements(prev => [data.record, ...prev]);
        onImprovement?.(data.record);
        return data.record;
      }
    } catch (error) {
      console.error('Failed to trigger self-improvement:', error);
    }
    return null;
  };

  const getImprovementTypeIcon = (type: string) => {
    switch (type) {
      case 'performance': return <TrendingUp className="w-4 h-4" />;
      case 'accuracy': return <CheckCircle className="w-4 h-4" />;
      case 'pattern': return <Lightbulb className="w-4 h-4" />;
      case 'learning': return <Brain className="w-4 h-4" />;
      default: return <Award className="w-4 h-4" />;
    }
  };

  const getCurrentScore = () => {
    if (improvements.length === 0) return 0.85;
    const latest = improvements[0];
    return latest.newScore;
  };

  const getAverageImprovement = () => {
    if (improvements.length === 0) return 0;
    const total = improvements.reduce((sum, i) => sum + (i.newScore - i.previousScore), 0);
    return total / improvements.length;
  };

  if (loading) {
    return (
      <div className="bg-white dark:bg-slate-800 rounded-lg p-4 border border-slate-200 dark:border-slate-700">
        <div className="animate-pulse space-y-3">
          <div className="h-4 bg-slate-300 dark:bg-slate-600 rounded" />
          <div className="h-20 bg-slate-300 dark:bg-slate-600 rounded" />
        </div>
      </div>
    );
  }

  const currentScore = getCurrentScore();
  const averageImprovement = getAverageImprovement();

  return (
    <div className="bg-white dark:bg-slate-800 rounded-lg p-4 border border-slate-200 dark:border-slate-700">
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-medium text-slate-900 dark:text-slate-100 flex items-center gap-2">
          <Brain className="w-5 h-5 text-pink-500" />
          Learning Tracker
        </h3>
        <span className="text-2xl font-bold text-pink-600 dark:text-pink-400">
          {(currentScore * 100).toFixed(1)}%
        </span>
      </div>

      {/* Score Progress */}
      <div className="mb-4">
        <div className="flex items-center gap-2 mb-2">
          <span className="text-sm text-slate-600 dark:text-slate-300">Current Score</span>
          <span className="text-sm text-slate-400 dark:text-slate-500">vs 85% baseline</span>
        </div>
        <div className="h-2 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-pink-500 to-rose-500 rounded-full transition-all duration-500"
            style={{ width: `${(currentScore / 1) * 100}%` }}
          />
        </div>
        <div className="flex justify-between text-xs text-slate-400 dark:text-slate-500 mt-1">
          <span>85%</span>
          <span>Avg: +{(averageImprovement * 100).toFixed(1)}%</span>
          <span>100%</span>
        </div>
      </div>

      {/* Active Session */}
      {sessionId && (
        <div className="mb-4 p-3 bg-pink-50 dark:bg-pink-900/20 rounded-lg border border-pink-100 dark:border-pink-800">
          <div className="flex items-center gap-2 mb-2">
            <Activity className="w-4 h-4 text-pink-500 animate-pulse" />
            <span className="font-medium text-pink-900 dark:text-pink-300">Active Learning Session</span>
          </div>
          <p className="text-xs text-pink-700 dark:text-pink-400">
            The system is analyzing performance and improving the skill...
          </p>
        </div>
      )}

      {/* Recent Improvements */}
      <div className="space-y-2 max-h-60 overflow-y-auto">
        <h4 className="text-sm font-medium text-slate-700 dark:text-slate-300 mb-2 flex items-center gap-2">
          <Award className="w-4 h-4" />
          Recent Improvements ({improvements.length})
        </h4>

        {improvements.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            No improvements recorded yet. Run a skill execution to trigger self-improvement.
          </p>
        ) : (
          improvements.slice(0, 5).map((improvement, idx) => (
            <div key={idx} className="flex items-center gap-3 p-2 bg-slate-50 dark:bg-slate-700 rounded-lg">
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  {getImprovementTypeIcon(improvement.improvementType)}
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-200 capitalize">
                    {improvement.improvementType}
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {new Date(improvement.timestamp).toLocaleString()}
                </p>
              </div>
              <div className="text-right">
                <div className="text-xs text-slate-500 dark:text-slate-400">Score:</div>
                <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  {improvement.previousScore.toFixed(2)} → {improvement.newScore.toFixed(2)}
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Action Buttons */}
      <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-700 flex gap-2">
        <button type="button"
          onClick={fetchData}
          className="flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white rounded-lg bg-slate-500 hover:bg-slate-600"
        >
          <RefreshCw className="w-3 h-3" />
          Refresh
        </button>
        <button type="button"
          onClick={() => triggerSelfImprovement(currentScore, { engagementRate: 0.88 })}
          className="flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white rounded-lg bg-pink-500 hover:bg-pink-600"
        >
          <Lightbulb className="w-3 h-3" />
          Force Improve
        </button>
      </div>
    </div>
  );
}