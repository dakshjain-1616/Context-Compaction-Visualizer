/**
 * API client for the Context Compaction Visualizer backend.
 */
import type {
  TraceSummary,
  TraceDetail,
  TimelineResponse,
  ReplayResponse,
  TokenAnalysisResponse,
  InfoLossResponse,
  CompareResponse,
  UploadResponse,
} from '../types';

const API_BASE = '/api';

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${url}`, {
    headers: { 'Content-Type': 'application/json', ...options?.headers },
    ...options,
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`API error ${res.status}: ${err}`);
  }
  return res.json();
}

/** List all ingested traces. */
export async function listTraces(): Promise<TraceSummary[]> {
  return request<TraceSummary[]>('/traces/');
}

/** Get a single trace by ID. */
export async function getTrace(id: string): Promise<TraceDetail> {
  return request<TraceDetail>(`/traces/${id}`);
}

/** Upload a trace file. */
export async function uploadTrace(
  file: File,
  format: string,
  name?: string,
): Promise<UploadResponse> {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('format', format);
  if (name) formData.append('name', name);

  const res = await fetch(`${API_BASE}/traces/upload`, {
    method: 'POST',
    body: formData,
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Upload error ${res.status}: ${err}`);
  }
  return res.json();
}

/** Get timeline data for a trace. */
export async function getTimeline(traceId: string): Promise<TimelineResponse> {
  return request<TimelineResponse>(`/traces/${traceId}/timeline`);
}

/** Get replay data at a specific turn. */
export async function getReplay(traceId: string, turn: number): Promise<ReplayResponse> {
  return request<ReplayResponse>(`/traces/${traceId}/replay?turn=${turn}`);
}

/** Get token analysis for a trace. */
export async function getTokenAnalysis(traceId: string): Promise<TokenAnalysisResponse> {
  return request<TokenAnalysisResponse>(`/traces/${traceId}/token-analysis`);
}

/** Analyze info loss using Claude. */
export async function analyzeInfoLoss(traceId: string): Promise<InfoLossResponse> {
  return request<InfoLossResponse>(`/traces/${traceId}/analyze-info-loss`, {
    method: 'POST',
  });
}

/** Compare two traces. */
export async function compareTraces(
  traceIdA: string,
  traceIdB: string,
): Promise<CompareResponse> {
  return request<CompareResponse>('/traces/compare', {
    method: 'POST',
    body: JSON.stringify({ trace_id_a: traceIdA, trace_id_b: traceIdB }),
  });
}

/** Delete a trace. */
export async function deleteTrace(traceId: string): Promise<void> {
  await request<unknown>(`/traces/${traceId}`, { method: 'DELETE' });
}