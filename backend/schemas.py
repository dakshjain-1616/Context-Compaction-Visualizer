"""Pydantic schemas for the Context Compaction Visualizer API."""

from datetime import datetime
from typing import Any, Optional
from pydantic import BaseModel, Field


# --- Trace Schemas ---

class TraceCreate(BaseModel):
    name: Optional[str] = None
    source_format: str = Field(..., pattern="^(langsmith|opentelemetry|agentops|custom)$")


class TraceSummary(BaseModel):
    id: str
    name: Optional[str] = None
    source_format: str
    total_turns: int
    total_tokens_input: int
    total_tokens_output: int
    total_compaction_events: int
    created_at: datetime

    model_config = {"from_attributes": True}


class TraceDetail(TraceSummary):
    raw_data: Optional[Any] = None


# --- Message Schemas ---

class MessageOut(BaseModel):
    id: str
    turn_number: int
    role: str
    content: str
    token_count: int
    timestamp: Optional[datetime] = None

    model_config = {"from_attributes": True}


# --- Compaction Event Schemas ---

class CompactionEventOut(BaseModel):
    id: str
    turn_number: int
    tokens_before: int
    tokens_after: int
    tokens_dropped: int
    description: Optional[str] = None
    summary: Optional[str] = None

    model_config = {"from_attributes": True}


# --- Timeline / Turn Schemas ---

class TurnData(BaseModel):
    turn_number: int
    system_tokens: int = 0
    context_tokens: int = 0
    new_tokens: int = 0
    total_tokens: int = 0
    dropped_tokens: int = 0
    retained_label: str = "retained"  # retained, summarized, dropped


class TimelineResponse(BaseModel):
    trace_id: str
    turns: list[TurnData]


class ReplayTurn(BaseModel):
    turn_number: int
    messages: list[MessageOut]
    context_tokens_before: int
    context_tokens_after: Optional[int] = None
    compaction_event: Optional[CompactionEventOut] = None


class ReplayResponse(BaseModel):
    trace_id: str
    total_turns: int
    current_turn: ReplayTurn


# --- Token Analysis Schemas ---

class TokenAnalysisResponse(BaseModel):
    trace_id: str
    total_tokens_input: int
    total_tokens_output: int
    total_compaction_events: int
    estimated_input_cost: float
    estimated_output_cost: float
    tokens_saved_by_compaction: int
    compression_ratio: float
    per_turn: list[dict]


# --- Info Loss Schemas ---

class InfoLossItem(BaseModel):
    risk_score: float = Field(..., ge=0.0, le=1.0)
    description: str = "No description provided"
    recommended_action: Optional[str] = None


class InfoLossResponse(BaseModel):
    trace_id: str
    analysis_available: bool = True
    overall_risk_score: float = 0.0
    items: list[InfoLossItem] = []
    message: Optional[str] = None


# --- Upload Trace Response Schema ---

class UploadTraceResponse(BaseModel):
    id: str
    name: str
    source_format: str
    total_turns: int
    total_messages: int
    total_compaction_events: int


# --- Compare Schemas ---

class CompareRequest(BaseModel):
    trace_id_a: str
    trace_id_b: str


class CompareResponse(BaseModel):
    trace_a: TraceDetail
    trace_b: TraceDetail
    differences: dict[str, Any]