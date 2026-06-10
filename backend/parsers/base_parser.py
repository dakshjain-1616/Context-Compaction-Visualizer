"""Base interface for trace parsers."""

from abc import ABC, abstractmethod
from typing import Any


class BaseParser(ABC):
    """All parsers inherit from this and implement parse()."""

    @abstractmethod
    def parse(self, raw_data: dict[str, Any]) -> dict[str, Any]:
        """Parse raw trace data into normalized format.

        Returns:
            dict with keys:
                - messages: list[dict] — each with role, content, tokens, timestamp
                - compaction_events: list[dict] — each with turn_number, tokens_before,
                  tokens_after, tokens_dropped, description, summary
                - tool_calls: list[dict] — each with turn_number, tool_name, arguments, result
        """
        ...