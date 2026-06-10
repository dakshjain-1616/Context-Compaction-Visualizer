"""FastAPI application for the Context Compaction Visualizer."""

import json
import logging
import os
from datetime import datetime, timezone
from typing import Any, Optional

from fastapi import FastAPI, File, Form, HTTPException, Depends, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session

from backend.database import engine, Base, get_db
from backend.models import Trace, Message, CompactionEvent
from backend.schemas import (
    TraceSummary,
    TraceDetail,
    TurnData,
    TimelineResponse,
    ReplayResponse,
    ReplayTurn,
    TokenAnalysisResponse,
    InfoLossResponse,
    InfoLossItem,
    CompareRequest,
    CompareResponse,
    MessageOut,
    CompactionEventOut,
    UploadTraceResponse,
)
from backend.parsers.langsmith_parser import LangSmithParser
from backend.parsers.otel_parser import OTelParser
from backend.parsers.agentops_parser import AgentOpsParser
from backend.parsers.custom_parser import CustomParser
from backend.services.token_counter import TokenCounter
from backend.services.context_analyzer import ContextAnalyzer

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

Base.metadata.create_all(bind=engine)

app = FastAPI(title="Context Compaction Visualizer API", version="1.0.0")

_raw_origins = os.environ.get(
    "CORS_ORIGINS", "http://localhost:5173,http://localhost:3000"
)
allow_origins = [o.strip() for o in _raw_origins.split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allow_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Parser registry
PARSERS = {
    "langsmith": LangSmithParser(),
    "opentelemetry": OTelParser(),
    "agentops": AgentOpsParser(),
    "custom": CustomParser(),
}

token_counter = TokenCounter()
context_analyzer = ContextAnalyzer()


@app.get("/api/health")
def health_check():
    return {"status": "ok", "service": "context-compaction-visualizer"}


# ── Trace CRUD ──────────────────────────────────────────────────────────────


def _store_trace(db: Session, parsed: dict, name: str, source_format: str) -> Trace:
    """Store a parsed trace into the database."""
    messages_data = parsed.get("messages", [])
    compaction_data = parsed.get("compaction_events", [])
    tool_calls_data = parsed.get("tool_calls", [])

    total_input = sum(m.get("tokens", 0) for m in messages_data if m.get("role") in ("user", "system"))
    total_output = sum(m.get("tokens", 0) for m in messages_data if m.get("role") == "assistant")
    total_turns = max((m.get("turn_number", 0) for m in messages_data), default=0) + 1

    trace = Trace(
        name=name or f"Trace - {source_format}",
        source_format=source_format,
        total_turns=total_turns,
        total_tokens_input=total_input,
        total_tokens_output=total_output,
        total_compaction_events=len(compaction_data),
    )
    db.add(trace)
    db.flush()

    for msg in messages_data:
        timestamp_val = msg.get("timestamp")
        if isinstance(timestamp_val, str):
            try:
                timestamp_val = datetime.fromisoformat(timestamp_val.replace("Z", "+00:00"))
            except (ValueError, TypeError):
                timestamp_val = None
        db_message = Message(
            trace_id=trace.id,
            turn_number=msg.get("turn_number", 0),
            role=msg.get("role", "user"),
            content=msg.get("content", ""),
            token_count=msg.get("tokens", 0),
            timestamp=timestamp_val,
        )
        db.add(db_message)

    for ce in compaction_data:
        db_ce = CompactionEvent(
            trace_id=trace.id,
            turn_number=ce.get("turn_number", 0),
            tokens_before=ce.get("tokens_before", 0),
            tokens_after=ce.get("tokens_after", 0),
            tokens_dropped=ce.get("tokens_dropped", 0),
            description=ce.get("description", ""),
            summary=ce.get("summary", ""),
        )
        db.add(db_ce)

    db.commit()
    db.refresh(trace)
    return trace


@app.post("/api/traces/upload", response_model=UploadTraceResponse)
def upload_trace(
    file: UploadFile = File(...),
    format: str = Form(...),
    name: Optional[str] = Form(None),
    db: Session = Depends(get_db),
):
    """Upload a trace file in one of the supported formats."""
    if format not in PARSERS:
        raise HTTPException(status_code=400, detail=f"Unsupported format: {format}. Use one of: {list(PARSERS.keys())}")

    try:
        raw_content = file.file.read()
        raw_data = json.loads(raw_content)
    except json.JSONDecodeError as e:
        raise HTTPException(status_code=400, detail=f"Invalid JSON file: {e}")
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Failed to read file: {e}")

    try:
        parser = PARSERS[format]
        parsed = parser.parse(raw_data)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Failed to parse trace: {e}")

    if not parsed.get("messages"):
        raise HTTPException(status_code=400, detail="No messages found in trace data")

    try:
        trace = _store_trace(db, parsed, name or file.filename, format)
    except Exception:
        logger.exception("Failed to store trace")
        raise HTTPException(status_code=500, detail="Failed to store trace in database")

    return {
        "id": trace.id,
        "name": trace.name,
        "source_format": trace.source_format,
        "total_turns": trace.total_turns,
        "total_messages": len(parsed["messages"]),
        "total_compaction_events": trace.total_compaction_events,
    }


@app.get("/api/traces/")
def list_traces(db: Session = Depends(get_db)):
    """List all ingested traces."""
    traces = db.query(Trace).order_by(Trace.created_at.desc()).all()
    return [TraceSummary.model_validate(t) for t in traces]


@app.get("/api/traces/{trace_id}")
def get_trace(trace_id: str, db: Session = Depends(get_db)):
    """Get detailed information about a specific trace."""
    trace = db.query(Trace).filter(Trace.id == trace_id).first()
    if not trace:
        raise HTTPException(status_code=404, detail="Trace not found")
    return TraceDetail.model_validate(trace)


# ── Timeline ────────────────────────────────────────────────────────────────


@app.get("/api/traces/{trace_id}/timeline")
def get_timeline(trace_id: str, db: Session = Depends(get_db)):
    """Get context evolution timeline data for a trace."""
    trace = db.query(Trace).filter(Trace.id == trace_id).first()
    if not trace:
        raise HTTPException(status_code=404, detail="Trace not found")

    messages = db.query(Message).filter(Message.trace_id == trace_id).order_by(Message.turn_number).all()
    compactions = db.query(CompactionEvent).filter(CompactionEvent.trace_id == trace_id).all()

    # Build compaction lookup per turn
    comp_by_turn = {ce.turn_number: ce for ce in compactions}

    # Group messages by turn
    turns: dict[int, dict] = {}
    for msg in messages:
        tn = msg.turn_number
        if tn not in turns:
            turns[tn] = {"system": 0, "user": 0, "assistant": 0, "tool": 0}
        turns[tn][msg.role] = turns[tn].get(msg.role, 0) + msg.token_count

    max_turn = max(turns.keys()) if turns else 0
    turn_data_list = []
    accumulated = 0

    for tn in range(max_turn + 1):
        t = turns.get(tn, {})
        new_tokens = t.get("user", 0) + t.get("assistant", 0) + t.get("tool", 0)
        system_tokens = t.get("system", 0)

        # Determine if compaction happened at this turn
        ce = comp_by_turn.get(tn)
        if ce:
            # After compaction, recalculate context
            accumulated = ce.tokens_after
            retained_label = "summarized"
            dropped = ce.tokens_dropped
        else:
            accumulated += new_tokens
            retained_label = "retained"
            dropped = 0

        # If this turn drops everything (red zone indicator)
        if ce and dropped > ce.tokens_before * 0.5:
            retained_label = "dropped"

        turn_data_list.append(
            TurnData(
                turn_number=tn,
                system_tokens=system_tokens,
                context_tokens=accumulated - new_tokens if not ce else accumulated,
                new_tokens=new_tokens,
                total_tokens=accumulated,
                dropped_tokens=dropped,
                retained_label=retained_label,
            )
        )

    return TimelineResponse(trace_id=trace_id, turns=turn_data_list)


# ── Replay ──────────────────────────────────────────────────────────────────


@app.get("/api/traces/{trace_id}/replay")
def get_replay(trace_id: str, turn: int = Query(0, ge=0), db: Session = Depends(get_db)):
    """Get context window state at a specific turn."""
    trace = db.query(Trace).filter(Trace.id == trace_id).first()
    if not trace:
        raise HTTPException(status_code=404, detail="Trace not found")

    messages = (
        db.query(Message)
        .filter(Message.trace_id == trace_id, Message.turn_number == turn)
        .order_by(Message.id)
        .all()
    )

    compaction = (
        db.query(CompactionEvent)
        .filter(CompactionEvent.trace_id == trace_id, CompactionEvent.turn_number == turn)
        .first()
    )

    # Calculate context tokens before this turn
    all_messages_before = (
        db.query(Message)
        .filter(Message.trace_id == trace_id, Message.turn_number < turn)
        .all()
    )
    context_before = sum(m.token_count for m in all_messages_before)

    replay_turn = ReplayTurn(
        turn_number=turn,
        messages=[MessageOut.model_validate(m) for m in messages],
        context_tokens_before=context_before,
        context_tokens_after=compaction.tokens_after if compaction else None,
        compaction_event=CompactionEventOut.model_validate(compaction) if compaction else None,
    )

    return ReplayResponse(
        trace_id=trace_id,
        total_turns=trace.total_turns,
        current_turn=replay_turn,
    )


# ── Token Analysis ──────────────────────────────────────────────────────────


@app.get("/api/traces/{trace_id}/token-analysis")
def get_token_analysis(trace_id: str, db: Session = Depends(get_db)):
    """Get token usage analysis and cost estimates."""
    trace = db.query(Trace).filter(Trace.id == trace_id).first()
    if not trace:
        raise HTTPException(status_code=404, detail="Trace not found")

    messages = db.query(Message).filter(Message.trace_id == trace_id).order_by(Message.turn_number).all()
    compactions = db.query(CompactionEvent).filter(CompactionEvent.trace_id == trace_id).all()

    tokens_saved = sum(ce.tokens_dropped for ce in compactions)

    # Per-turn breakdown
    turn_data: dict = {}
    for msg in messages:
        tn = msg.turn_number
        if tn not in turn_data:
            turn_data[tn] = {"turn": tn, "input": 0, "output": 0, "total": 0}
        if msg.role in ("user", "system"):
            turn_data[tn]["input"] += msg.token_count
        else:
            turn_data[tn]["output"] += msg.token_count
        turn_data[tn]["total"] += msg.token_count

    per_turn = sorted(turn_data.values(), key=lambda x: x["turn"])

    total_input = trace.total_tokens_input
    total_output = trace.total_tokens_output
    total_all = total_input + total_output
    costs = token_counter.estimate_cost(total_input, total_output)
    compression_ratio = round(tokens_saved / max(total_all, 1), 4)

    return TokenAnalysisResponse(
        trace_id=trace_id,
        total_tokens_input=total_input,
        total_tokens_output=total_output,
        total_compaction_events=trace.total_compaction_events,
        estimated_input_cost=costs["input_cost"],
        estimated_output_cost=costs["output_cost"],
        tokens_saved_by_compaction=tokens_saved,
        compression_ratio=compression_ratio,
        per_turn=per_turn,
    )


# ── Info Loss Detection ──────────────────────────────────────────────────────


@app.post("/api/traces/{trace_id}/analyze-info-loss")
def analyze_info_loss(trace_id: str, db: Session = Depends(get_db)):
    """Analyze compaction events for potential information loss using Claude."""
    trace = db.query(Trace).filter(Trace.id == trace_id).first()
    if not trace:
        raise HTTPException(status_code=404, detail="Trace not found")

    compactions = (
        db.query(CompactionEvent)
        .filter(CompactionEvent.trace_id == trace_id)
        .order_by(CompactionEvent.turn_number)
        .all()
    )

    if not compactions:
        return InfoLossResponse(
            trace_id=trace_id,
            analysis_available=False,
            overall_risk_score=0.0,
            items=[],
            message="No compaction events found to analyze",
        )

    all_items = []
    overall_risk = 0.0

    all_messages = (
        db.query(Message)
        .filter(Message.trace_id == trace_id)
        .order_by(Message.turn_number)
        .all()
    )

    for ce in compactions:
        messages_before = [m for m in all_messages if m.turn_number <= ce.turn_number]
        messages_after = [m for m in all_messages if m.turn_number > ce.turn_number][:5]

        ce_dict = {
            "turn_number": ce.turn_number,
            "tokens_before": ce.tokens_before,
            "tokens_after": ce.tokens_after,
            "tokens_dropped": ce.tokens_dropped,
            "description": ce.description,
            "summary": ce.summary,
        }

        mb_list = [{"role": m.role, "content": m.content, "tokens": m.token_count} for m in messages_before[-5:]]
        ma_list = [{"role": m.role, "content": m.content, "tokens": m.token_count} for m in messages_after]

        result = context_analyzer.analyze(ce_dict, mb_list, ma_list)

        if result.get("analysis_available"):
            all_items.extend(result.get("items", []))

    if all_items:
        overall_risk = max(item.get("risk_score", 0) for item in all_items)

    return InfoLossResponse(
        trace_id=trace_id,
        analysis_available=bool(all_items) or context_analyzer.client is not None,
        overall_risk_score=overall_risk,
        items=[InfoLossItem(**item) for item in all_items],
        message=None if all_items else "No risk items identified",
    )


# ── Compare ──────────────────────────────────────────────────────────────────


@app.post("/api/traces/compare")
def compare_traces(req: CompareRequest, db: Session = Depends(get_db)):
    """Compare two traces side by side."""
    trace_a = db.query(Trace).filter(Trace.id == req.trace_id_a).first()
    trace_b = db.query(Trace).filter(Trace.id == req.trace_id_b).first()

    if not trace_a:
        raise HTTPException(status_code=404, detail=f"Trace {req.trace_id_a} not found")
    if not trace_b:
        raise HTTPException(status_code=404, detail=f"Trace {req.trace_id_b} not found")

    differences = {
        "tokens_input_diff": trace_a.total_tokens_input - trace_b.total_tokens_input,
        "tokens_output_diff": trace_a.total_tokens_output - trace_b.total_tokens_output,
        "compaction_events_diff": trace_a.total_compaction_events - trace_b.total_compaction_events,
        "turns_diff": trace_a.total_turns - trace_b.total_turns,
    }

    return CompareResponse(
        trace_a=TraceDetail.model_validate(trace_a),
        trace_b=TraceDetail.model_validate(trace_b),
        differences=differences,
    )


# ── Delete (for cleanup) ─────────────────────────────────────────────────────

@app.delete("/api/traces/{trace_id}")
def delete_trace(trace_id: str, db: Session = Depends(get_db)):
    """Delete a trace and its associated data."""
    trace = db.query(Trace).filter(Trace.id == trace_id).first()
    if not trace:
        raise HTTPException(status_code=404, detail="Trace not found")
    db.delete(trace)
    db.commit()
    return {"status": "deleted", "id": trace_id}