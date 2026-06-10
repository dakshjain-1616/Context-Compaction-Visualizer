import { useState } from 'react';
import type { TraceSummary } from '../types';
import { compareTraces } from '../api/client';
import type { CompareResponse } from '../types';

interface ComparativeViewProps {
  traces: TraceSummary[];
}

export default function ComparativeView({ traces }: ComparativeViewProps) {
  const [traceA, setTraceA] = useState<string>('');
  const [traceB, setTraceB] = useState<string>('');
  const [result, setResult] = useState<CompareResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showDiffs, setShowDiffs] = useState(true);

  const handleCompare = async () => {
    if (!traceA || !traceB) {
      setError('Please select two traces to compare');
      return;
    }
    if (traceA === traceB) {
      setError('Please select two different traces');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await compareTraces(traceA, traceB);
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Comparison failed');
    } finally {
      setLoading(false);
    }
  };

  const getWinColor = (val: number): string => {
    if (val > 0) return 'text-green-600';
    if (val < 0) return 'text-red-600';
    return 'text-gray-600';
  };

  const getWinLabel = (val: number, metric: string): string => {
    if (val === 0) return 'Tie';
    const better = val > 0 ? 'A' : 'B';
    const worse = val > 0 ? 'B' : 'A';
    if (metric === 'compression_ratio') {
      return val > 0 ? `A has better compression` : `B has better compression`;
    }
    if (metric === 'total_tokens') {
      return val > 0 ? `A uses more tokens` : `B uses more tokens`;
    }
    if (metric === 'info_loss_risk') {
      return val > 0 ? `B has less risk` : `A has less risk`;
    }
    return `Trace ${better} wins`;
  };

  return (
    <div className="space-y-6">
      {/* Trace Selection */}
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Trace A (Reference)
          </label>
          <select
            value={traceA}
            onChange={(e) => { setTraceA(e.target.value); setResult(null); }}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          >
            <option value="">-- Select trace --</option>
            {traces.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name || `Trace ${t.id.slice(0, 8)}`} ({t.source_format}, {t.total_turns} turns)
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Trace B (Comparison)
          </label>
          <select
            value={traceB}
            onChange={(e) => { setTraceB(e.target.value); setResult(null); }}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          >
            <option value="">-- Select trace --</option>
            {traces.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name || `Trace ${t.id.slice(0, 8)}`} ({t.source_format}, {t.total_turns} turns)
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Compare Button */}
      <div className="text-center">
        <button
          onClick={handleCompare}
          disabled={loading || !traceA || !traceB}
          className="px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:bg-gray-300 disabled:cursor-not-allowed transition-colors"
        >
          {loading ? (
            <span className="flex items-center gap-2">
              <div className="animate-spin h-4 w-4 border-2 border-white border-t-transparent rounded-full" />
              Comparing...
            </span>
          ) : (
            '📊 Compare Traces'
          )}
        </button>
      </div>

      {/* Error */}
      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">
          {error}
        </div>
      )}

      {/* Results */}
      {result && (
        <div className="space-y-6">
          {/* Side-by-side summary cards */}
          <div className="grid grid-cols-2 gap-6">
            {/* Trace A */}
            <div className="border border-blue-200 rounded-lg p-4 bg-blue-50">
              <h3 className="font-semibold text-blue-800 mb-3">Trace A</h3>
              <div className="text-sm space-y-2 text-blue-700">
                <p><strong>{result.trace_a.name || 'Unnamed'}</strong></p>
                <p>Format: {result.trace_a.source_format}</p>
                <p>Turns: {result.trace_a.total_turns}</p>
                <p>Input Tokens: {result.trace_a.total_tokens_input.toLocaleString()}</p>
                <p>Output Tokens: {result.trace_a.total_tokens_output.toLocaleString()}</p>
                <p>Compactions: {result.trace_a.total_compaction_events}</p>
              </div>
            </div>

            {/* Trace B */}
            <div className="border border-green-200 rounded-lg p-4 bg-green-50">
              <h3 className="font-semibold text-green-800 mb-3">Trace B</h3>
              <div className="text-sm space-y-2 text-green-700">
                <p><strong>{result.trace_b.name || 'Unnamed'}</strong></p>
                <p>Format: {result.trace_b.source_format}</p>
                <p>Turns: {result.trace_b.total_turns}</p>
                <p>Input Tokens: {result.trace_b.total_tokens_input.toLocaleString()}</p>
                <p>Output Tokens: {result.trace_b.total_tokens_output.toLocaleString()}</p>
                <p>Compactions: {result.trace_b.total_compaction_events}</p>
              </div>
            </div>
          </div>

          {/* Differences */}
          {Object.keys(result.differences).length > 0 && (
            <div className="bg-white border border-gray-200 rounded-lg p-4">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-semibold text-gray-700">Differences</h3>
                <button
                  onClick={() => setShowDiffs(!showDiffs)}
                  className="text-sm text-blue-600 hover:text-blue-800"
                >
                  {showDiffs ? 'Hide Details' : 'Show Details'}
                </button>
              </div>
              {showDiffs && (
                <div className="space-y-2">
                  {Object.entries(result.differences).map(([key, val]) => (
                    <div
                      key={key}
                      className="flex items-center justify-between p-3 bg-gray-50 rounded-lg"
                    >
                      <div>
                        <span className="text-sm font-medium text-gray-700">
                          {key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
                        </span>
                        <span className={`ml-3 text-xs font-medium ${getWinColor(val)}`}>
                          {getWinLabel(val, key)}
                        </span>
                      </div>
                      <span className={`text-sm font-mono ${getWinColor(val)}`}>
                        {val > 0 ? '+' : ''}{val.toFixed(2)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Comparative Visual Summary */}
          <div className="bg-white border border-gray-200 rounded-lg p-4">
            <h3 className="font-semibold text-gray-700 mb-4">Metric Comparison</h3>
            <div className="space-y-4">
              {/* Total Tokens */}
              {(() => {
                const totalA = result.trace_a.total_tokens_input + result.trace_a.total_tokens_output;
                const totalB = result.trace_b.total_tokens_input + result.trace_b.total_tokens_output;
                const max = Math.max(totalA, totalB, 1);
                return (
                  <div>
                    <div className="flex justify-between text-sm mb-1">
                      <span className="text-blue-700">A: {totalA.toLocaleString()} tokens</span>
                      <span className="text-gray-500 font-medium">Total Tokens</span>
                      <span className="text-green-700">B: {totalB.toLocaleString()} tokens</span>
                    </div>
                    <div className="h-4 bg-gray-200 rounded-full overflow-hidden flex">
                      <div
                        className="bg-blue-400 h-full transition-all"
                        style={{ width: `${(totalA / max) * 50}%` }}
                      />
                      <div
                        className="bg-green-400 h-full transition-all"
                        style={{ width: `${(totalB / max) * 50}%` }}
                      />
                    </div>
                  </div>
                );
              })()}

              {/* Compaction Events */}
              {(() => {
                const max = Math.max(result.trace_a.total_compaction_events, result.trace_b.total_compaction_events, 1);
                return (
                  <div>
                    <div className="flex justify-between text-sm mb-1">
                      <span className="text-blue-700">A: {result.trace_a.total_compaction_events}</span>
                      <span className="text-gray-500 font-medium">Compaction Events</span>
                      <span className="text-green-700">B: {result.trace_b.total_compaction_events}</span>
                    </div>
                    <div className="h-4 bg-gray-200 rounded-full overflow-hidden flex">
                      <div
                        className="bg-blue-400 h-full transition-all"
                        style={{ width: `${(result.trace_a.total_compaction_events / max) * 50}%` }}
                      />
                      <div
                        className="bg-green-400 h-full transition-all"
                        style={{ width: `${(result.trace_b.total_compaction_events / max) * 50}%` }}
                      />
                    </div>
                  </div>
                );
              })()}

              {/* Turns */}
              {(() => {
                const max = Math.max(result.trace_a.total_turns, result.trace_b.total_turns, 1);
                return (
                  <div>
                    <div className="flex justify-between text-sm mb-1">
                      <span className="text-blue-700">A: {result.trace_a.total_turns}</span>
                      <span className="text-gray-500 font-medium">Conversation Turns</span>
                      <span className="text-green-700">B: {result.trace_b.total_turns}</span>
                    </div>
                    <div className="h-4 bg-gray-200 rounded-full overflow-hidden flex">
                      <div
                        className="bg-blue-400 h-full transition-all"
                        style={{ width: `${(result.trace_a.total_turns / max) * 50}%` }}
                      />
                      <div
                        className="bg-green-400 h-full transition-all"
                        style={{ width: `${(result.trace_b.total_turns / max) * 50}%` }}
                      />
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* No traces message */}
      {traces.length === 0 && (
        <div className="text-center py-8 text-gray-500">
          <p>No traces available. Upload some traces first to compare them.</p>
        </div>
      )}
    </div>
  );
}