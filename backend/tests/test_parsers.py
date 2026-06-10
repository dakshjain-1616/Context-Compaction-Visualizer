"""Tests for all 4 trace parsers and token counter."""

import json
import os
import pytest

from backend.parsers.langsmith_parser import LangSmithParser
from backend.parsers.otel_parser import OTelParser
from backend.parsers.agentops_parser import AgentOpsParser
from backend.parsers.custom_parser import CustomParser
from backend.services.token_counter import TokenCounter

FIXTURE_DIR = os.path.join(os.path.dirname(__file__), "fixtures")


def _load_fixture(name: str) -> dict:
    path = os.path.join(FIXTURE_DIR, name)
    with open(path) as f:
        return json.load(f)


# ─── LangSmith Parser Tests ─────────────────────────────────────────────────


def test_langsmith_parser_returns_messages():
    data = _load_fixture("langsmith_trace.json")
    result = LangSmithParser().parse(data)
    assert len(result["messages"]) > 0


def test_langsmith_parser_message_structure():
    data = _load_fixture("langsmith_trace.json")
    result = LangSmithParser().parse(data)
    for msg in result["messages"]:
        assert "role" in msg
        assert "content" in msg
        assert "tokens" in msg
        assert "timestamp" in msg
        assert "turn_number" in msg
        assert msg["role"] in ("user", "assistant", "tool", "system")


def test_langsmith_parser_compaction_events():
    data = _load_fixture("langsmith_trace.json")
    result = LangSmithParser().parse(data)
    assert len(result["compaction_events"]) >= 2
    for ce in result["compaction_events"]:
        assert "turn_number" in ce
        assert "tokens_before" in ce
        assert "tokens_after" in ce
        assert "tokens_dropped" in ce


def test_langsmith_parser_tool_calls():
    data = _load_fixture("langsmith_trace.json")
    result = LangSmithParser().parse(data)
    assert len(result["tool_calls"]) >= 1
    for tc in result["tool_calls"]:
        assert "turn_number" in tc
        assert "tool_name" in tc
        assert "arguments" in tc or "result" in tc


def test_langsmith_parser_tokens_positive():
    data = _load_fixture("langsmith_trace.json")
    result = LangSmithParser().parse(data)
    for msg in result["messages"]:
        assert msg["tokens"] > 0


# ─── OTel Parser Tests ──────────────────────────────────────────────────────


def test_otel_parser_returns_messages():
    data = _load_fixture("otel_trace.json")
    result = OTelParser().parse(data)
    assert len(result["messages"]) > 0


def test_otel_parser_message_structure():
    data = _load_fixture("otel_trace.json")
    result = OTelParser().parse(data)
    for msg in result["messages"]:
        assert "role" in msg
        assert "content" in msg
        assert "tokens" in msg
        assert "timestamp" in msg
        assert "turn_number" in msg


def test_otel_parser_compaction_events():
    data = _load_fixture("otel_trace.json")
    result = OTelParser().parse(data)
    assert len(result["compaction_events"]) >= 1
    for ce in result["compaction_events"]:
        assert "turn_number" in ce
        assert "tokens_before" in ce
        assert "tokens_after" in ce
        assert "tokens_dropped" in ce


def test_otel_parser_tool_calls():
    data = _load_fixture("otel_trace.json")
    result = OTelParser().parse(data)
    assert len(result["tool_calls"]) >= 1
    for tc in result["tool_calls"]:
        assert "tool_name" in tc


def test_otel_parser_various_roles():
    data = _load_fixture("otel_trace.json")
    result = OTelParser().parse(data)
    roles = {m["role"] for m in result["messages"]}
    assert "user" in roles
    assert "assistant" in roles


# ─── AgentOps Parser Tests ──────────────────────────────────────────────────


def test_agentops_returns_messages():
    data = _load_fixture("agentops_trace.json")
    result = AgentOpsParser().parse(data)
    assert len(result["messages"]) > 0


def test_agentops_message_structure():
    data = _load_fixture("agentops_trace.json")
    result = AgentOpsParser().parse(data)
    for msg in result["messages"]:
        assert "role" in msg
        assert "content" in msg
        assert "tokens" in msg
        assert "turn_number" in msg


def test_agentops_compaction_events():
    data = _load_fixture("agentops_trace.json")
    result = AgentOpsParser().parse(data)
    assert len(result["compaction_events"]) >= 1
    for ce in result["compaction_events"]:
        assert "turn_number" in ce
        assert ce["tokens_dropped"] > 0


def test_agentops_tool_calls():
    data = _load_fixture("agentops_trace.json")
    result = AgentOpsParser().parse(data)
    assert len(result["tool_calls"]) >= 1
    for tc in result["tool_calls"]:
        assert "tool_name" in tc


def test_agentops_multiple_events():
    data = _load_fixture("agentops_trace.json")
    result = AgentOpsParser().parse(data)
    assert len(result["events"] if "events" in result else result["tool_calls"]) > 0


# ─── Custom Parser Tests ────────────────────────────────────────────────────


def test_custom_parser_returns_messages():
    data = _load_fixture("custom_trace.json")
    result = CustomParser().parse(data)
    assert len(result["messages"]) > 0


def test_custom_parser_message_structure():
    data = _load_fixture("custom_trace.json")
    result = CustomParser().parse(data)
    for msg in result["messages"]:
        assert "role" in msg
        assert "content" in msg
        assert "tokens" in msg
        assert "turn_number" in msg
        assert msg["tokens"] >= 0


def test_custom_parser_compaction_events():
    data = _load_fixture("custom_trace.json")
    result = CustomParser().parse(data)
    assert len(result["compaction_events"]) >= 1
    for ce in result["compaction_events"]:
        assert "tokens_before" in ce
        assert "tokens_after" in ce
        assert "tokens_dropped" in ce


def test_custom_parser_tool_calls():
    data = _load_fixture("custom_trace.json")
    result = CustomParser().parse(data)
    assert len(result["tool_calls"]) >= 1
    for tc in result["tool_calls"]:
        assert "tool_name" in tc
        assert "arguments" in tc
        assert "result" in tc


def test_custom_parser_turn_ordering():
    data = _load_fixture("custom_trace.json")
    result = CustomParser().parse(data)
    turns = [m["turn_number"] for m in result["messages"]]
    assert turns == sorted(turns), "Messages should be ordered by turn_number"


# ─── Token Counter Tests ────────────────────────────────────────────────────


def test_token_counter_empty():
    tc = TokenCounter()
    assert tc.count("") == 0


def test_token_counter_basic():
    tc = TokenCounter()
    assert tc.count("hello world") > 0


def test_token_counter_message():
    tc = TokenCounter()
    count = tc.count_message("user", "test")
    assert count > 0


def test_token_counter_cost_estimate():
    tc = TokenCounter()
    cost = tc.estimate_cost(1000000, 500000)
    assert cost["input_cost"] == 3.0
    assert cost["output_cost"] == 7.5
    assert cost["total_cost"] == 10.5


def test_token_counter_cost_custom_rates():
    tc = TokenCounter()
    cost = tc.estimate_cost(1_000_000, 1_000_000, input_rate_per_m=1.0, output_rate_per_m=10.0)
    assert cost["input_cost"] == 1.0
    assert cost["output_cost"] == 10.0


# ─── Edge Cases ─────────────────────────────────────────────────────────────


def test_langsmith_empty_runs():
    result = LangSmithParser().parse({})
    assert result["messages"] == []
    assert result["compaction_events"] == []
    assert result["tool_calls"] == []


def test_custom_parser_empty():
    result = CustomParser().parse({})
    assert result["messages"] == []
    assert result["compaction_events"] == []


def test_otel_parser_no_spans():
    result = OTelParser().parse({"resource_spans": []})
    assert result["messages"] == []


def test_agentops_parser_empty():
    result = AgentOpsParser().parse({})
    assert result["messages"] == []