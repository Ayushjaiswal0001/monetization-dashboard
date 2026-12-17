/**
 * ExecutionMonitor component for real-time execution tracking
 * Features:
   1) Progress bar
   2) Live log stream
   3) Cancel/stop controls
   4) Result display on completion
 */

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import {
  BarChart3,
  Loader2,
  PauseCircle,
  XCircle,
  CheckCircle,
  Clipboard,
  Activity,
  AlertCircle,
} from 'lucide-react';
import { ResponsiveContainer, AreaChart, Area, CartesianGrid, XAxis, YAxis, Tooltip, Legend, Cell } from 'recharts';

interface ExecutionStatus {
  id: string;
  skillId: string;
  agentId: string;
  status: 'queued' | 'running' | 'completed' | 'failed';
  input: any;
  output?: any;
  error?: string;
  startTime: string;
  endTime?: string;
  progress: number;
  logs: Array<{ timestamp: string; level: string; message: string }>;
}

interface ExecutionMonitorProps {
  executionId: string;
}

export default function ExecutionMonitor({ executionId }: ExecutionMonitorProps) {
  const [execution, setExecution] = useState<ExecutionStatus | null>(null);
  const [isCancelled, setIsCancelled] = useState(false);
  const pollInterval = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (!executionId) return;

    async function fetchExecution() {
      try {
        const response = await fetch(`/api/ruflo/executions?executionId=${executionId}`, {
          headers: {
            'Cache-Control': 'no-cache',
            'Pragma': 'no-cache',
          },
        });
        if (!response.ok) throw new Error('Network response was not ok');
        const data = await response.json();
        setExecution(data.data);
      } catch (error) {
        console.error('Failed to fetch execution status:', error);
      }
    }

    // Initial fetch
    fetchExecution();

    // Poll every 2 seconds for live updates
    pollInterval.current = setInterval(fetchExecution, 2000);

    return () => {
      if (pollInterval.current) {
        clearInterval(pollInterval.current);
      }
    };
  }, [executionId]);

  const handleCancel = async () => {
    setIsCancelled(true);
    try {
      const response = await fetch(`/api/ruflo/executions?executionId=${executionId}`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
        },
      });
      if (response.ok) {
        const data = await response.json();
        setExecution(data.data);
      }
    } catch (error) {
      console.error('Failed to cancel execution:', error);
    }
  };

  if (!executionId) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-900 p-8">
        <p className="text-slate-600">Please provide an executionId</p>
      </div>
    );
  }

  if (!execution) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-900 p-8">
        <div className="flex items-center justify-center h-64">
          <Loader2 className="w-16 h-16 text-blue-500" />
          <p className="ml-4 text-slate-500">Loading execution status...</p>
        </div>
      </div>
    );
  }

  // Determine status styling
  const statusColor = execution.status === 'completed'
    ? 'text-green-500'
    : execution.status === 'failed'
      ? 'text-red-500'
      : execution.status === 'running'
        ? 'text-yellow-500'
        : 'text-slate-500';

  const statusText = execution.status
    .split('-')
    .map((part: string) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');

  // Progress bar color based on status
  const progressColor = execution.status === 'running'
    ? 'bg-yellow-500'
    : execution.status === 'completed'
      ? 'bg-green-500'
      : 'bg-slate-300';

  // Log entries display - show last 20 logs
  const recentLogs = execution.logs.slice(-20);

  // Result display on completion
  const resultSection = execution.status === 'completed' ? (
    <div className="mt-8 p-6 bg-green-50 dark:bg-green-900 rounded-lg border border-green-200 dark:border-green-400">
      <h3 className="text-xl font-semibold text-green-800 mb-4">
        <CheckCircle className="w-5 h-5 text-green-500 mr-2" />
        Execution Completed
      </h3>
      <div className="grid grid-cols-1 gap-4">
        <div>
          <p className="text-sm text-slate-500 dark:text-slate-400">Output</p>
          <pre className="mt-2 rounded bg-white dark:bg-slate-800 p-4 text-sm overflow-x-auto"><code>{JSON.stringify(execution.output, null, 2)}</code></pre>
        </div>
        {execution.error && (
          <div>
            <p className="text-sm text-slate-500 dark:text-slate-400">Error</p>
            <pre className="mt-2 rounded bg-white dark:bg-slate-800 p-2 text-xs overflow-x-auto text-red-600">{execution.error}</pre>
          </div>
        )}
      </div>
    </div>
  ) : null;

  // Progress bar percentage text
  const progressText = `${Math.round(execution.progress)}%`;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-900">
      {/* Header */}
      <header className="bg-white dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700">
        <div className="max-w-7xl mx-auto px-4 py-4">
          <div className="flex items-center gap-3">
            <Link href="/" className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-700">
              <BarChart3 className="w-5 h-5 text-blue-500" />
            </Link>
            <div className="flex-1 flex items-center gap-2">
              <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
                <BarChart3 className="w-6 h-6 text-blue-500" />
                Execution Monitor
              </h1>
              <span className={`inline-flex items-center px-2.5 py-0.5 text-xs rounded ${
                execution.status === 'running' ? 'bg-yellow-100 text-yellow-800' :
                execution.status === 'completed' ? 'bg-green-100 text-green-800' :
                execution.status === 'failed' ? 'bg-red-100 text-red-800' :
                'bg-slate-100 text-slate-700'
              }`}>
                {statusText}
              </span>
            </div>
            {!execution.status?.includes('completed') && !execution.status?.includes('failed') && (
              <div className="ml-4">
                <button type="button"
                  onClick={handleCancel}
                  className="px-3 py-1 text-sm font-medium text-red-600 hover:text-red-800 rounded-lg hover:bg-red-50 dark:hover:bg-red-900 dark:text-red-400 dark:hover:bg-red-800"
                  disabled={isCancelled}
                >
                  <XCircle className="w-4 h-4 mr-1" />
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-4 py-6">

        {/* Progress Section */}
        <div className="bg-white dark:bg-slate-800 rounded-lg p-6 border border-slate-200 dark:border-slate-700 mb-6">
          <h2 className="font-semibold text-slate-900 dark:text-slate-100 mb-4 flex items-center gap-2">
            <Loader2 className="w-5 h-5 text-blue-500" />
            Progress
          </h2>

          <div className="space-y-4">
            {/* Progress Bar */}
            <div>
              <div className="flex justify-between text-xs text-slate-500 dark:text-slate-400 mb-2">
                <span>Overall Progress</span>
                <span>{progressText}</span>
              </div>
              <div className="bg-slate-200 dark:bg-slate-700 rounded-full h-4 w-full">
                <div
                  className={`h-full rounded-full transition-colors duration-300 ${
                    progressColor === 'bg-yellow-500' ? 'bg-yellow-500' :
                    progressColor === 'bg-green-500' ? 'bg-green-500' :
                    'bg-slate-300'
                  }`}
                  style={{ width: `${execution.progress}%` }}
                ></div>
              </div>
            </div>

            {/* Progress Details */}
            <div className="grid grid-cols-2 gap-2 text-sm">
              <div>
                <p className="text-slate-500 dark:text-slate-400">Started</p>
                <p className="font-medium text-slate-900 dark:text-slate-100">{new Date(execution.startTime).toLocaleString()}</p>
              </div>
              {execution.endTime && (
                <div>
                  <p className="text-slate-500 dark:text-slate-400">Completed</p>
                  <p className="font-medium text-slate-900 dark:text-slate-100">{new Date(execution.endTime).toLocaleString()}</p>
                </div>
              )}
              <div>
                <p className="text-slate-500 dark:text-slate-400">Progress</p>
                <p className="font-medium text-slate-900 dark:text-slate-100">{execution.progress.toFixed(1)}%</p>
              </div>
            </div>
          </div>
        </div>

        {/* Live Log Stream */}
        <div className="bg-white dark:bg-slate-800 rounded-lg p-6 border border-slate-200 dark:border-slate-700 mb-6">
          <h2 className="font-semibold text-slate-900 dark:text-slate-100 mb-4 flex items-center gap-2">
            <Activity className="w-5 h-5 text-blue-500" />
            Live Log Stream
          </h2>

          <div className="h-96 bg-black dark:bg-slate-900 rounded overflow-auto">
            {recentLogs.map((log, index) => {
              const levelColor = log.level === 'error' ? 'text-red-400' :
                        log.level === 'warn' ? 'text-yellow-400' :
                        log.level === 'info' ? 'text-blue-400' :
                        'text-slate-400';

              return (
                <div key={index} className="p-3 border-b border-slate-800 dark:border-slate-600 flex items-start gap-3">
                  <span className={`w-2 h-2 rounded-full mr-3 ${
                    log.level === 'error' ? 'bg-red-500' :
                    log.level === 'warn' ? 'bg-yellow-500' :
                    log.level === 'info' ? 'bg-blue-500' :
                    'bg-slate-500'
                  }`}></span>
                  <div className="flex-1 min-w-0">
                    <p className={`text-slate-400 dark:text-slate-500 text-xs ${
                      log.level === 'error' ? 'font-medium' :
                      log.level === 'warn' ? 'medium' :
                      log.level === 'info' ? 'medium' :
                      'normal'
                    }`}>
                      {log.message}
                    </p>
                    <p className="text-slate-500 dark:text-slate-400 text-xs">{log.timestamp}</p>
                  </div>
                </div>
              );
            })}
            {recentLogs.length === 0 && (
              <div className="h-32 flex items-center justify-center text-slate-500 dark:text-slate-400">
                No logs yet...
              </div>
            )}
          </div>
        </div>

        {/* Cancel Control */}
        {!execution.status?.includes('completed') && !execution.status?.includes('failed') && (
          <div className="bg-white dark:bg-slate-800 rounded-lg p-6 border border-slate-200 dark:border-slate-700">
            <h2 className="font-semibold text-slate-900 dark:text-slate-100 mb-4 flex items-center gap-2">
              <PauseCircle className="w-5 h-5 text-blue-500" />
              Cancel Execution
            </h2>
            <p className="text-slate-500 dark:text-slate-400 mb-4">
              Stop the currently running execution. This will mark it as failed with a cancellation message.
            </p>
            <button type="button"
              onClick={handleCancel}
              className="w-full px-6 py-3 text-lg font-medium text-red-600 bg-red-100 rounded-lg hover:bg-red-200 focus:outline-none focus:ring-2 focus:ring-red-500 focus:ring-offset-2 dark:text-red-400 dark:bg-red-900 dark:hover:bg-red-800"
            >
              <XCircle className="w-5 h-5 mr-2 inline-block" />
              Cancel Execution
            </button>
          </div>
        )}

        {resultSection}

      </div>
    </div>
  );
}