import { useState, useEffect, useCallback } from 'react';
import type { TraceSummary } from './types';
import { listTraces, uploadTrace, deleteTrace } from './api/client';
import TraceUploader from './components/TraceUploader';
import ContextTimeline from './components/ContextTimeline';
import SessionReplay from './components/SessionReplay';
import TokenAnalytics from './components/TokenAnalytics';
import InfoLossDetector from './components/InfoLossDetector';
import ComparativeView from './components/ComparativeView';

type TabId = 'upload' | 'timeline' | 'replay' | 'analytics' | 'info-loss' | 'compare';

const TABS: { id: TabId; label: string }[] = [
  { id: 'upload', label: 'Upload' },
  { id: 'timeline', label: 'Timeline' },
  { id: 'replay', label: 'Replay' },
  { id: 'analytics', label: 'Analytics' },
  { id: 'info-loss', label: 'Info Loss' },
  { id: 'compare', label: 'Compare' },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('upload');
  const [traces, setTraces] = useState<TraceSummary[]>([]);
  const [selectedTraceId, setSelectedTraceId] = useState<string | null>(null);

  const fetchTraces = useCallback(async () => {
    try {
      const data = await listTraces();
      setTraces(data);
    } catch (err) {
      console.error('Failed to fetch traces:', err);
    }
  }, []);

  useEffect(() => {
    fetchTraces();
  }, [fetchTraces]);

  const handleUpload = async (file: File, format: string) => {
    const result = await uploadTrace(file, format);
    await fetchTraces();
    setSelectedTraceId(result.id);
    setActiveTab('timeline');
  };

  const handleDelete = async (id: string) => {
    await deleteTrace(id);
    await fetchTraces();
    if (selectedTraceId === id) setSelectedTraceId(null);
  };

  const selectedTrace = traces.find((t) => t.id === selectedTraceId) ?? null;

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white border-b border-gray-200 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 py-4 flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold text-gray-900">Context Compaction Visualizer</h1>
            <p className="text-sm text-gray-500">Understand how AI agents manage context over time</p>
          </div>
          <div className="flex items-center gap-4">
            {selectedTrace && (
              <span className="text-sm text-gray-600">
                Active: <strong>{selectedTrace.name}</strong>
              </span>
            )}
          </div>
        </div>
      </header>

      {/* Tab Navigation */}
      <nav className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4">
          <div className="flex space-x-1">
            {TABS.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`px-4 py-3 text-sm font-medium border-b-2 transition-colors ${
                  activeTab === tab.id
                    ? 'border-blue-500 text-blue-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </nav>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 py-6">
        {activeTab === 'upload' && (
          <div className="space-y-6">
            <TraceUploader onUpload={handleUpload} />
            {/* Traces list */}
            {traces.length > 0 && (
              <div className="bg-white rounded-lg shadow p-6">
                <h2 className="text-lg font-semibold mb-4">Ingested Traces</h2>
                <div className="space-y-3">
                  {traces.map((t) => (
                    <div
                      key={t.id}
                      className={`p-4 rounded-lg border cursor-pointer transition-colors ${
                        selectedTraceId === t.id
                          ? 'border-blue-500 bg-blue-50'
                          : 'border-gray-200 hover:border-blue-300'
                      }`}
                      onClick={() => setSelectedTraceId(t.id)}
                    >
                      <div className="flex items-center justify-between">
                        <div>
                          <h3 className="font-medium">{t.name || 'Unnamed Trace'}</h3>
                          <p className="text-sm text-gray-500">
                            {t.source_format} &middot; {t.total_turns} turns &middot;{' '}
                            {t.total_tokens_input + t.total_tokens_output} tokens &middot;{' '}
                            {t.total_compaction_events} compactions
                          </p>
                        </div>
                        <button
                          onClick={(e) => { e.stopPropagation(); handleDelete(t.id); }}
                          className="text-red-500 hover:text-red-700 text-sm"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'timeline' && (
          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-lg font-semibold mb-4">Context Evolution Timeline</h2>
            {selectedTraceId ? (
              <ContextTimeline traceId={selectedTraceId} />
            ) : (
              <p className="text-gray-500">Select a trace from the Upload tab first.</p>
            )}
          </div>
        )}

        {activeTab === 'replay' && (
          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-lg font-semibold mb-4">Session Replay</h2>
            {selectedTraceId ? (
              <SessionReplay traceId={selectedTraceId} />
            ) : (
              <p className="text-gray-500">Select a trace from the Upload tab first.</p>
            )}
          </div>
        )}

        {activeTab === 'analytics' && (
          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-lg font-semibold mb-4">Token Analysis</h2>
            {selectedTraceId ? (
              <TokenAnalytics traceId={selectedTraceId} />
            ) : (
              <p className="text-gray-500">Select a trace from the Upload tab first.</p>
            )}
          </div>
        )}

        {activeTab === 'info-loss' && (
          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-lg font-semibold mb-4">Info Loss Detection</h2>
            {selectedTraceId ? (
              <InfoLossDetector traceId={selectedTraceId} />
            ) : (
              <p className="text-gray-500">Select a trace from the Upload tab first.</p>
            )}
          </div>
        )}

        {activeTab === 'compare' && (
          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-lg font-semibold mb-4">Comparative Evaluation</h2>
            <ComparativeView traces={traces} />
          </div>
        )}
      </main>
    </div>
  );
}