"""SQLAlchemy ORM models for the Context Compaction Visualizer."""

import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, String, Integer, Float, Text, DateTime, ForeignKey, JSON
from sqlalchemy.orm import relationship

from backend.database import Base


def _utcnow():
    return datetime.now(timezone.utc)


def _uuid():
    return str(uuid.uuid4())


class Trace(Base):
    """Represents an ingested execution trace."""

    __tablename__ = "traces"

    id = Column(String, primary_key=True, default=_uuid)
    name = Column(String(255), nullable=True)
    source_format = Column(String(50), nullable=False)  # langsmith, opentelemetry, agentops, custom
    total_turns = Column(Integer, default=0)
    total_tokens_input = Column(Integer, default=0)
    total_tokens_output = Column(Integer, default=0)
    total_compaction_events = Column(Integer, default=0)
    raw_data = Column(JSON, nullable=True)
    created_at = Column(DateTime, default=_utcnow)

    messages = relationship("Message", back_populates="trace", cascade="all, delete-orphan")
    compaction_events = relationship("CompactionEvent", back_populates="trace", cascade="all, delete-orphan")


class Message(Base):
    """Individual message within a trace turn."""

    __tablename__ = "messages"

    id = Column(String, primary_key=True, default=_uuid)
    trace_id = Column(String, ForeignKey("traces.id"), nullable=False)
    turn_number = Column(Integer, nullable=False)
    role = Column(String(50), nullable=False)  # system, user, assistant, tool
    content = Column(Text, nullable=False)
    token_count = Column(Integer, default=0)
    timestamp = Column(DateTime, nullable=True)

    trace = relationship("Trace", back_populates="messages")


class CompactionEvent(Base):
    """Records a context compaction event during a trace."""

    __tablename__ = "compaction_events"

    id = Column(String, primary_key=True, default=_uuid)
    trace_id = Column(String, ForeignKey("traces.id"), nullable=False)
    turn_number = Column(Integer, nullable=False)
    tokens_before = Column(Integer, nullable=False)
    tokens_after = Column(Integer, nullable=False)
    tokens_dropped = Column(Integer, nullable=False)
    description = Column(Text, nullable=True)
    summary = Column(Text, nullable=True)

    trace = relationship("Trace", back_populates="compaction_events")