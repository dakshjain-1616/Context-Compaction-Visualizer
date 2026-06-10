/** TypeScript interfaces matching backend Pydantic schemas. */

export interface TraceSummary {
  id: string;
  name: string | null;
  source_format: string;
  total_turns: number;
  total_tokens_input: number;
  total_tokens_output: number;
  total_compaction_events: number;
  created_at: string;
}

export interface TraceDetail extends TraceSummary {
  raw_data: unknown | null;
}

export interface Message {
  id: string;
  turn_number: number;
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  token_count: number;
  timestamp: string | null;
}

export interface CompactionEvent {
  id: string;
  turn_number: number;
  tokens_before: number;
  tokens_after: number;
  tokens_dropped: number;
  description: string | null;
  summary: string | null;
}

export interface TurnData {
  turn_number: number;
  system_tokens: number;
  context_tokens: number;
  new_tokens: number;
  total_tokens: number;
  dropped_tokens: number;
  retained_label: 'retained' | 'summarized' | 'dropped';
}

export interface TimelineResponse {
  trace_id: string;
  turns: TurnData[];
}

export interface ReplayTurn {
  turn_number: number;
  messages: Message[];
  context_tokens_before: number;
  context_tokens_after: number | null;
  compaction_event: CompactionEvent | null;
}

export interface ReplayResponse {
  trace_id: string;
  total_turns: number;
  current_turn: ReplayTurn;
}

export interface TokenAnalysisResponse {
  trace_id: string;
  total_tokens_input: number;
  total_tokens_output: number;
  total_compaction_events: number;
  estimated_input_cost: number;
  estimated_output_cost: number;
  tokens_saved_by_compaction: number;
  compression_ratio: number;
  per_turn: Array<{
    turn: number;
    input: number;
    output: number;
    total: number;
  }>;
}

export interface InfoLossItem {
  risk_score: number;
  description: string;
  recommended_action: string | null;
}

export interface InfoLossResponse {
  trace_id: string;
  analysis_available: boolean;
  overall_risk_score: number;
  items: InfoLossItem[];
  message: string | null;
}

export interface CompareResponse {
  trace_a: TraceDetail;
  trace_b: TraceDetail;
  differences: Record<string, number>;
}

export interface UploadResponse {
  id: string;
  name: string;
  source_format: string;
  total_turns: number;
  total_messages: number;
  total_compaction_events: number;
}