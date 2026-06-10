"""Parser for LangSmith trace format."""

from datetime import datetime, timezone
from typing import Any

from backend.parsers.base_parser import BaseParser


class LangSmithParser(BaseParser):
    """Parses LangSmith execution traces into a normalized format.

    LangSmith traces have runs with inputs/outputs, start/end times,
    and optional parent/child relationships.
    """

    def parse(self, raw_data: dict[str, Any]) -> dict[str, Any]:
        messages = []
        compaction_events = []
        tool_calls = []

        runs = raw_data.get("runs", [])
        if not runs and "id" in raw_data:
            # Could be a single run at top level
            runs = [raw_data]

        for run in runs:
            run_type = run.get("run_type", "")
            turn_number = run.get("turn_number", run.get("run_order", 0))
            name = run.get("name", "unnamed")

            # Inputs
            inputs = run.get("inputs", {})
            if isinstance(inputs, dict):
                input_content = (
                    inputs.get("question", "") or inputs.get("input", "") or str(inputs)
                )
            else:
                input_content = str(inputs)

            output_data = run.get("outputs", {})
            if isinstance(output_data, dict):
                output_content = (
                    output_data.get("output", "") or output_data.get("answer", "") or str(output_data)
                )
            else:
                output_content = str(output_data)

            start_time = run.get("start_time")
            if start_time and isinstance(start_time, str):
                try:
                    start_dt = datetime.fromisoformat(start_time.replace("Z", "+00:00"))
                except (ValueError, TypeError):
                    start_dt = datetime.now(timezone.utc)
            else:
                start_dt = datetime.now(timezone.utc)

            # Add user input as a message
            if input_content:
                messages.append({
                    "role": "user",
                    "content": input_content,
                    "tokens": self._approx_tokens(input_content),
                    "timestamp": start_dt.isoformat(),
                    "turn_number": turn_number,
                })

            # Add assistant response
            if output_content:
                messages.append({
                    "role": "assistant",
                    "content": output_content,
                    "tokens": self._approx_tokens(output_content),
                    "timestamp": start_dt.isoformat(),
                    "turn_number": turn_number,
                })

            # Tool calls
            if run_type == "tool":
                tool_calls.append({
                    "turn_number": turn_number,
                    "tool_name": name,
                    "arguments": inputs,
                    "result": output_data,
                })

            # Check for extra metadata that might indicate compaction
            metadata = run.get("extra", {}) or run.get("metadata", {})
            if isinstance(metadata, dict):
                comp_event = metadata.get("compaction_event") or metadata.get("compaction")
                if comp_event:
                    compaction_events.append({
                        "turn_number": turn_number,
                        "tokens_before": comp_event.get("tokens_before", 0),
                        "tokens_after": comp_event.get("tokens_after", 0),
                        "tokens_dropped": comp_event.get("tokens_dropped", 0),
                        "description": comp_event.get("description", "Context compaction applied"),
                        "summary": comp_event.get("summary", ""),
                    })

        # Sort messages by turn_number
        messages.sort(key=lambda m: m["turn_number"])

        return {
            "messages": messages,
            "compaction_events": compaction_events,
            "tool_calls": tool_calls,
        }

    @staticmethod
    def _approx_tokens(text: str) -> int:
        """Approximate token count (~4 chars per token)."""
        return max(1, len(text) // 4)