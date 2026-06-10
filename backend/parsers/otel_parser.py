"""Parser for OpenTelemetry trace format."""

from datetime import datetime, timezone
from typing import Any

from backend.parsers.base_parser import BaseParser


class OTelParser(BaseParser):
    """Parses OpenTelemetry traces into a normalized format.

    OTel traces have spans with attributes, events, and parent/child relationships.
    """

    def parse(self, raw_data: dict[str, Any]) -> dict[str, Any]:
        messages = []
        compaction_events = []
        tool_calls = []

        # Check for direct "spans" array (simpler OTel format)
        if "spans" in raw_data and isinstance(raw_data["spans"], list):
            for span in raw_data["spans"]:
                self._process_span(span, messages, compaction_events, tool_calls)
            messages.sort(key=lambda m: m["turn_number"])
            return {
                "messages": messages,
                "compaction_events": compaction_events,
                "tool_calls": tool_calls,
            }

        # Standard OTel resource_spans format
        resource_spans_list = raw_data.get("resource_spans", [])
        for rs in resource_spans_list:
            if not isinstance(rs, dict):
                continue
            scope_spans_list = rs.get("scope_spans", [])
            for ss in scope_spans_list:
                if not isinstance(ss, dict):
                    continue
                for span in ss.get("spans", []):
                    self._process_span(span, messages, compaction_events, tool_calls)

        messages.sort(key=lambda m: m["turn_number"])
        return {
            "messages": messages,
            "compaction_events": compaction_events,
            "tool_calls": tool_calls,
        }

    def _process_span(
        self,
        span: dict[str, Any],
        messages: list,
        compaction_events: list,
        tool_calls: list,
    ) -> None:
        span_name = span.get("name", "unnamed")
        span_kind = span.get("kind", 0)
        attributes = span.get("attributes", {})
        if isinstance(attributes, list):
            attr_dict = {}
            for a in attributes:
                if isinstance(a, dict):
                    key = a.get("key", "")
                    value_obj = a.get("value", {})
                    # Try various OTel value types
                    val = (
                        value_obj.get("stringValue", "")
                        or value_obj.get("intValue", "")
                        or value_obj.get("doubleValue", "")
                        or str(value_obj)
                    )
                    attr_dict[key] = val
            attributes = attr_dict

        turn_number = self._safe_int(attributes.get("turn_number", attributes.get("turn", 0)))
        role = attributes.get("role", "")

        content = attributes.get("content", "") or attributes.get("message", "") or ""
        # Also check span events for content
        events = span.get("events", [])
        for event in events:
            if isinstance(event, dict):
                event_attrs = event.get("attributes", {})
                if isinstance(event_attrs, list):
                    ead = {}
                    for a in event_attrs:
                        if isinstance(a, dict):
                            ead[a.get("key", "")] = a.get("value", {}).get("stringValue", "")
                    event_attrs = ead
                ev_content = event_attrs.get("content", "") or event_attrs.get("message", "")
                if ev_content:
                    content = ev_content

        if not content and span.get("status", {}).get("code") == "OK":
            content = f"Tool {span_name} completed successfully"

        timestamp = None
        start_t = span.get("start_time")
        if isinstance(start_t, str):
            try:
                timestamp = datetime.fromisoformat(start_t.replace("Z", "+00:00")).isoformat()
            except (ValueError, TypeError):
                pass

        if content:
            if role in ("user", "assistant", "system"):
                messages.append({
                    "role": role,
                    "content": content,
                    "tokens": self._approx_tokens(content),
                    "timestamp": timestamp or datetime.now(timezone.utc).isoformat(),
                    "turn_number": turn_number,
                })
            elif span_kind == 2:  # INTERNAL = processing step
                messages.append({
                    "role": "assistant",
                    "content": content,
                    "tokens": self._approx_tokens(content),
                    "timestamp": timestamp or datetime.now(timezone.utc).isoformat(),
                    "turn_number": turn_number,
                })

        # Detect tool calls from attributes
        tool_name = attributes.get("tool_name", "")
        if tool_name:
            tool_calls.append({
                "turn_number": turn_number,
                "tool_name": tool_name,
                "arguments": attributes.get("arguments", {}),
                "result": attributes.get("result", content),
            })

        # Detect compaction events
        comp_data = attributes.get("compaction", attributes.get("context_compaction", ""))
        if comp_data:
            if isinstance(comp_data, dict):
                compaction_events.append({
                    "turn_number": turn_number,
                    "tokens_before": comp_data.get("tokens_before", 0),
                    "tokens_after": comp_data.get("tokens_after", 0),
                    "tokens_dropped": comp_data.get("tokens_dropped", 0),
                    "description": comp_data.get("description", "Context compaction applied"),
                    "summary": comp_data.get("summary", ""),
                })

        # Also check events for compaction data
        for event in events:
            if isinstance(event, dict):
                ev_name = event.get("name", "")
                if "compaction" in ev_name.lower():
                    event_attrs = event.get("attributes", {})
                    if isinstance(event_attrs, list):
                        ead = {}
                        for a in event_attrs:
                            if isinstance(a, dict):
                                value_obj = a.get("value", {})
                                val = (
                                    value_obj.get("stringValue", "")
                                    or value_obj.get("intValue", "")
                                    or value_obj.get("doubleValue", "")
                                    or ""
                                )
                                ead[a.get("key", "")] = val
                        event_attrs = ead
                    compaction_events.append({
                        "turn_number": turn_number,
                        "tokens_before": self._safe_int(event_attrs.get("tokens_before", 0)),
                        "tokens_after": self._safe_int(event_attrs.get("tokens_after", 0)),
                        "tokens_dropped": self._safe_int(event_attrs.get("tokens_dropped", 0)),
                        "description": event_attrs.get("description", ev_name),
                        "summary": event_attrs.get("summary", ""),
                    })

    @staticmethod
    def _safe_int(value: Any, default: int = 0) -> int:
        try:
            return int(value)
        except (ValueError, TypeError):
            return default

    @staticmethod
    def _approx_tokens(text: str) -> int:
        return max(1, len(text) // 4)