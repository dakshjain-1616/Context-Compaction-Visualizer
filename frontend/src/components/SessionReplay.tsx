import { useState, useEffect } from 'react';
import type { ReplayResponse, Message } from '../types';
import { getReplay } from '../api/client';

interface SessionReplayProps {
  traceId: string;
}

export default function SessionReplay({ traceId }: SessionReplayProps) {
  const [currentTurn, setCurrentTurn] = useState(0);
  const [data, setData] = useState<ReplayResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    setLoading(true);
    setError(null);
    getReplay(traceId, currentTurn)
      .then((result) => { if (!cancelled) setData(result); })
      .catch((err) => { if (!cancelled) setError(err.message); })
      .finally(() => { if (!cancelled) setLoading(false); });

    return () => { cancelled = true; };
  }, [traceId, currentTurn]);

  if (loading) return <div className="text-gray-500 py-8 text-center">Loading turn {currentTurn}...</div>;
  if (error) return <div className="text-red-500 py-8 text-center">{error}</div>;
  if (!data) return <div className="text-gray-500 py-8 text-center">No data</div>;

  const { total_turns, current_turn } = data;
  const { compaction_event, context_tokens_before, context_tokens_after } = current_turn;

  return (
    <div>
      {/* Navigation */}
      <div className="flex items-center justify-between mb-6">
        <button
          onClick={() => setCurrentTurn((t) => Math.max(0, t - 1))}
          disabled={currentTurn <= 0}
          className="px-4 py-2 bg-blue-500 text-white rounded-md disabled:bg-gray-300 disabled:cursor-not-allowed hover:bg-blue-600 text-sm"
        >
          ← Previous
        </button>
        <div className="text-center">
          <span className="text-lg font-semibold">Turn {currentTurn}</span>
          <span className="text-gray-500"> / {total_turns - 1}</span>
          <div className="text-xs text-gray-400">
            Context: {context_tokens_before} tokens
            {context_tokens_after !== null && ` → ${context_tokens_after} tokens`}
          </div>
        </div>
        <button
          onClick={() => setCurrentTurn((t) => Math.min(total_turns - 1, t + 1))}
          disabled={currentTurn >= total_turns - 1}
          className="px-4 py-2 bg-blue-500 text-white rounded-md disabled:bg-gray-300 disabled:cursor-not-allowed hover:bg-blue-600 text-sm"
        >
          Next →
        </button>
      </div>

      {/* Compaction Event */}
      {compaction_event && (
        <div className="mb-6 p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
          <h3 className="text-sm font-semibold text-yellow-800 mb-2">⚡ Compaction Event at Turn {compaction_event.turn_number}</h3>
          <div className="grid grid-cols-3 gap-4 text-sm mb-2">
            <div><span className="text-gray-500">Before:</span> <strong>{compaction_event.tokens_before}</strong></div>
            <div><span className="text-gray-500">After:</span> <strong>{compaction_event.tokens_after}</strong></div>
            <div><span className="text-gray-500">Dropped:</span> <strong className="text-red-600">-{compaction_event.tokens_dropped}</strong></div>
          </div>
          {compaction_event.description && (
            <p className="text-sm text-gray-700 mb-1"><strong>Action:</strong> {compaction_event.description}</p>
          )}
          {compaction_event.summary && (
            <div className="mt-2 p-3 bg-white rounded border border-yellow-100">
              <p className="text-xs text-gray-400 mb-1">Compressed Summary:</p>
              <p className="text-sm text-gray-700">{compaction_event.summary}</p>
            </div>
          )}
        </div>
      )}

      {/* Messages */}
      <div className="space-y-4">
        <h3 className="text-sm font-semibold text-gray-700 mb-2">Messages at Turn {currentTurn}</h3>
        {current_turn.messages.length === 0 ? (
          <p className="text-gray-400 text-sm">No messages at this turn.</p>
        ) : (
          current_turn.messages.map((msg: Message) => (
            <div key={msg.id} className={`p-4 rounded-lg border ${
              msg.role === 'user' ? 'bg-blue-50 border-blue-200' :
              msg.role === 'assistant' ? 'bg-green-50 border-green-200' :
              msg.role === 'system' ? 'bg-gray-50 border-gray-200' :
              'bg-purple-50 border-purple-200'
            }`}>
              <div className="flex items-center justify-between mb-2">
                <span className={`text-xs font-semibold px-2 py-1 rounded ${
                  msg.role === 'user' ? 'bg-blue-200 text-blue-800' :
                  msg.role === 'assistant' ? 'bg-green-200 text-green-800' :
                  msg.role === 'system' ? 'bg-gray-200 text-gray-800' :
                  'bg-purple-200 text-purple-800'
                }`}>
                  {msg.role.toUpperCase()}
                </span>
                <span className="text-xs text-gray-400">{msg.token_count} tokens</span>
              </div>
              <p className="text-sm text-gray-800 whitespace-pre-wrap">{msg.content}</p>
            </div>
          ))
        )}
      </div>

      {/* Diff view when there's a compaction event */}
      {compaction_event && (
        <div className="mt-6 p-4 bg-red-50 border border-red-200 rounded-lg">
          <h3 className="text-sm font-semibold text-red-800 mb-2">📋 Context Window Diff</h3>
          <p className="text-sm text-gray-700">
            {compaction_event.tokens_dropped} tokens were removed during compaction at turn {compaction_event.turn_number}.
            The context was compressed from <strong>{compaction_event.tokens_before}</strong> to{' '}
            <strong>{compaction_event.tokens_after}</strong> tokens.
          </p>
          {compaction_event.summary && (
            <div className="mt-2 p-3 bg-white rounded border border-red-100">
              <p className="text-xs text-gray-400 mb-1">Retained as summary:</p>
              <p className="text-sm text-gray-700">{compaction_event.summary}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}