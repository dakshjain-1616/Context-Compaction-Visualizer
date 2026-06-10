import { useState } from 'react';
import type { InfoLossResponse } from '../types';
import { analyzeInfoLoss } from '../api/client';

interface InfoLossDetectorProps {
  traceId: string;
}

export default function InfoLossDetector({ traceId }: InfoLossDetectorProps) {
  const [result, setResult] = useState<InfoLossResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [analyzed, setAnalyzed] = useState(false);

  const handleAnalyze = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await analyzeInfoLoss(traceId);
      setResult(data);
      setAnalyzed(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Analysis failed');
    } finally {
      setLoading(false);
    }
  };

  const getRiskColor = (score: number): string => {
    if (score >= 0.7) return 'text-red-600 bg-red-50 border-red-200';
    if (score >= 0.4) return 'text-yellow-600 bg-yellow-50 border-yellow-200';
    return 'text-green-600 bg-green-50 border-green-200';
  };

  const getRiskLabel = (score: number): string => {
    if (score >= 0.7) return 'High';
    if (score >= 0.4) return 'Medium';
    return 'Low';
  };

  return (
    <div>
      {!analyzed ? (
        <div className="text-center py-8">
          <p className="text-gray-600 mb-4">
            Analyze compaction events in this trace for potential information loss using Claude AI.
          </p>
          <button
            onClick={handleAnalyze}
            disabled={loading}
            className="px-6 py-3 bg-purple-600 text-white rounded-lg hover:bg-purple-700 disabled:bg-gray-300 disabled:cursor-not-allowed transition-colors"
          >
            {loading ? (
              <span className="flex items-center gap-2">
                <div className="animate-spin h-4 w-4 border-2 border-white border-t-transparent rounded-full" />
                Analyzing...
              </span>
            ) : (
              '🔍 Analyze Info Loss'
            )}
          </button>
        </div>
      ) : loading ? (
        <div className="text-center py-8">
          <div className="animate-spin h-8 w-8 border-2 border-purple-500 border-t-transparent rounded-full mx-auto mb-4" />
          <p className="text-gray-600">Running Claude analysis...</p>
        </div>
      ) : error ? (
        <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-red-700">
          {error}
        </div>
      ) : result ? (
        <div className="space-y-6">
          {/* Claude Unavailable Message */}
          {!result.analysis_available && result.message && (
            <div className="p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
              <div className="flex items-start gap-3">
                <span className="text-xl">⚠️</span>
                <div>
                  <h3 className="font-semibold text-yellow-800">Claude Analysis Unavailable</h3>
                  <p className="text-sm text-yellow-700 mt-1">{result.message}</p>
                  <p className="text-xs text-yellow-600 mt-2">
                    Info loss detection requires an API key to analyze context differences.
                    Without it, automated risk scoring is not available.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Overall Risk Score */}
          {result.analysis_available && (
            <>
              <div className={`p-6 rounded-lg border ${getRiskColor(result.overall_risk_score)}`}>
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-semibold">Overall Risk Score</h3>
                    <p className="text-sm opacity-75">Across all compaction events</p>
                  </div>
                  <div className="text-right">
                    <span className="text-3xl font-bold">{(result.overall_risk_score * 100).toFixed(0)}%</span>
                    <span className="ml-2 text-sm font-medium">{getRiskLabel(result.overall_risk_score)}</span>
                  </div>
                </div>
                {/* Risk bar */}
                <div className="mt-3 h-2 bg-gray-200 rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${result.overall_risk_score * 100}%`,
                      backgroundColor: result.overall_risk_score >= 0.7 ? '#ef4444' : result.overall_risk_score >= 0.4 ? '#eab308' : '#22c55e',
                    }}
                  />
                </div>
              </div>

              {/* Risk Items */}
              {result.items.length > 0 ? (
                <div className="space-y-4">
                  <h3 className="font-semibold text-gray-700">Detected Issues ({result.items.length})</h3>
                  {result.items.map((item, idx) => (
                    <div key={idx} className={`p-4 rounded-lg border ${getRiskColor(item.risk_score)}`}>
                      <div className="flex items-start justify-between mb-2">
                        <span className="text-xs font-semibold uppercase px-2 py-1 rounded bg-white bg-opacity-60">
                          Risk: {getRiskLabel(item.risk_score)} ({(item.risk_score * 100).toFixed(0)}%)
                        </span>
                      </div>
                      <p className="text-sm mb-2">{item.description}</p>
                      {item.recommended_action && (
                        <div className="mt-2 p-2 bg-white bg-opacity-50 rounded">
                          <span className="text-xs font-medium">Recommended: </span>
                          <span className="text-xs">{item.recommended_action}</span>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-4 bg-green-50 border border-green-200 rounded-lg text-center">
                  <p className="text-green-700">No significant information loss detected.</p>
                </div>
              )}
            </>
          )}

          {/* Re-analyze button */}
          <div className="text-center">
            <button
              onClick={handleAnalyze}
              disabled={loading}
              className="px-4 py-2 text-sm text-purple-600 border border-purple-300 rounded-lg hover:bg-purple-50 disabled:opacity-50"
            >
              Re-analyze
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}