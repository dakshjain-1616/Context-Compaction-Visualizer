"""Parser for AgentOps trace format."""

from datetime import datetime, timezone
from typing import Any

from backend.parsers.base_parser import BaseParser


class AgentOpsParser(BaseParser):
    """Parses AgentOps execution traces into normalized format.

    AgentOps traces contain sessions with events, each having an event_type,
    params, and results. Compaction events are embedded as special event types.
    """

    def parse(self, raw_data: dict[str, Any]) -> dict[str, Any]:
        messages = []
        compaction_events = []
        tool_calls = []

        # AgentOps can have sessions top-level or events directly
        sessions = raw_data.get("sessions", [raw_data])
        if isinstance(sessions, dict):
            sessions = [sessions]

        for session in sessions:
            events = session.get("events", session.get("data", []))
            if isinstance(events, dict):
                events = [events]

            for event in events:
                event_type = event.get("event_type", event.get("type", ""))
                params = event.get("params", {}) or event.get("parameters", {})
                results = event.get("results", {}) or event.get("result", {})
                turn_number = event.get("turn_number", event.get("turn", 0))
                timestamp = event.get("timestamp", event.get("created_at", ""))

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

                # Determine role from event_type
                role_map = {
                    "user_message": "user",
                    "user": "user",
                    "llm_response": "assistant",
                    "assistant": "assistant",
                    "assistant_message": "assistant",
                    "system_message": "system",
                    "system": "system",
                    "tool_execution": "tool",
                    "tool": "tool",
                    "function_call": "tool",
                }
                role = role_map.get(event_type.lower(), "assistant")

                # Extract content
                content = ""
                if isinstance(params, dict):
                    content = (
                        params.get("prompt", "")
                        or params.get("content", "")
                        or params.get("message", "")
                        or params.get("input", "")
                        or str(params)
                    )
                else:
                    content = str(params)

                if role == "assistant" and not content:
                    if isinstance(results, dict):
                        content = (
                            results.get("response", "")
                            or results.get("content", "")
                            or results.get("output", "")
                            or results.get("text", "")
                            or str(results)
                        )
                    else:
                        content = str(results)

                if content:
                    messages.append({
                        "role": role,
                        "content": content,
                        "tokens": self._approx_tokens(content),
                        "timestamp": timestamp,
                        "turn_number": turn_number,
                    })

                # Tool calls from tool_execution events
                if role == "tool" or "tool" in event_type.lower():
                    if isinstance(params, dict):
                        tool_name = params.get("name", params.get("tool_name", event_type))
                    else:
                        tool_name = event_type
                    tool_calls.append({
                        "turn_number": turn_number,
                        "tool_name": tool_name,
                        "arguments": params,
                        "result": results,
                    })

                # Compaction events
                if "compaction" in event_type.lower() or "summar" in event_type.lower():
                    if isinstance(params, dict):
                        compaction_events.append({
                            "turn_number": turn_number,
                            "tokens_before": int(params.get("tokens_before", params.get("before_tokens", 0))),
                            "tokens_after": int(params.get("tokens_after", params.get("after_tokens", 0))),
                            "tokens_dropped": int(params.get("tokens_dropped", params.get("dropped_tokens", 0))),
                            "description": params.get("description", f"Compaction event: {event_type}"),
                            "summary": params.get("summary", params.get("compressed_content", "")),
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