"""Parser for Custom JSON trace format."""

from datetime import datetime, timezone
from typing import Any

from backend.parsers.base_parser import BaseParser


class CustomParser(BaseParser):
    """Parses custom JSON trace data into normalized format.

    Expected format:
    {
      "trace_name": "...",
      "messages": [{ "role": "user|assistant|system|tool", "content": "...", ... }],
      "compaction_events": [{ "turn_number": N, "tokens_before": ..., ... }],
      "tool_calls": [{ "turn_number": N, "tool_name": "...", ... }]
    }
    """

    def parse(self, raw_data: dict[str, Any]) -> dict[str, Any]:
        messages = []
        compaction_events = []
        tool_calls = []

        # Direct messages array
        raw_messages = raw_data.get("messages", [])
        if isinstance(raw_messages, dict):
            raw_messages = [raw_messages]

        for msg in raw_messages:
            if not isinstance(msg, dict):
                continue
            role = msg.get("role", "user")
            content = msg.get("content", "")
            if not content:
                continue

            turn_number = msg.get("turn_number", msg.get("turn", 0))
            timestamp = msg.get("timestamp", msg.get("created_at", ""))

            if isinstance(timestamp, (int, float)):
                try:
                    dt = datetime.fromtimestamp(timestamp, tz=timezone.utc)
                    timestamp = dt.isoformat()
                except (OSError, ValueError, OverflowError):
                    timestamp = datetime.now(timezone.utc).isoformat()
            elif isinstance(timestamp, str):
                try:
                    dt = datetime.fromisoformat(timestamp.replace("Z", "+00:00"))
                    timestamp = dt.isoformat()
                except (ValueError, TypeError):
                    timestamp = datetime.now(timezone.utc).isoformat()
            else:
                timestamp = datetime.now(timezone.utc).isoformat()

            token_count = msg.get("tokens", msg.get("token_count", 0))
            if not token_count:
                token_count = self._approx_tokens(content)

            messages.append({
                "role": role,
                "content": content,
                "tokens": token_count,
                "timestamp": timestamp,
                "turn_number": turn_number,
            })

        # Compaction events array
        raw_compaction = raw_data.get("compaction_events", [])
        if isinstance(raw_compaction, dict):
            raw_compaction = [raw_compaction]

        for ce in raw_compaction:
            if not isinstance(ce, dict):
                continue
            compaction_events.append({
                "turn_number": ce.get("turn_number", 0),
                "tokens_before": ce.get("tokens_before", 0),
                "tokens_after": ce.get("tokens_after", 0),
                "tokens_dropped": ce.get("tokens_dropped", 0),
                "description": ce.get("description", "Context compaction applied"),
                "summary": ce.get("summary", ""),
            })

        # Tool calls array
        raw_tool_calls = raw_data.get("tool_calls", [])
        if isinstance(raw_tool_calls, dict):
            raw_tool_calls = [raw_tool_calls]

        for tc in raw_tool_calls:
            if not isinstance(tc, dict):
                continue
            tool_calls.append({
                "turn_number": tc.get("turn_number", 0),
                "tool_name": tc.get("tool_name", tc.get("name", "unknown_tool")),
                "arguments": tc.get("arguments", {}),
                "result": tc.get("result", tc.get("output", "")),
            })

        messages.sort(key=lambda m: m["turn_number"])
        return {
            "messages": messages,
            "compaction_events": compaction_events,
            "tool_calls": tool_calls,
        }

    @staticmethod
    def _approx_tokens(text: str) -> int:
        return max(1, len(text) // 4)