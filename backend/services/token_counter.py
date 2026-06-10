"""Token counting utility with approximate fallback and optional tiktoken."""

import os
import math
from typing import Optional


class TokenCounter:
    """Utility for counting tokens in text.

    Uses tiktoken if available, otherwise falls back to ~4 chars/token ratio.
    """

    def __init__(self, model: str = "claude-sonnet-4-20250514"):
        self.model = model
        self._tiktoken_available = False
        self._encoding = None
        self._init_tiktoken()

    def _init_tiktoken(self) -> None:
        """Try to initialize tiktoken for more accurate counts."""
        try:
            import tiktoken
            self._encoding = tiktoken.get_encoding("cl100k_base")
            self._tiktoken_available = True
        except (ImportError, Exception):
            self._tiktoken_available = False

    def count(self, text: str) -> int:
        """Count tokens in text. Uses tiktoken if available, else approximate."""
        if not text:
            return 0
        if self._tiktoken_available and self._encoding:
            try:
                return len(self._encoding.encode(text))
            except Exception:
                pass
        return self._approx_tokens(text)

    @staticmethod
    def _approx_tokens(text: str) -> int:
        """Approximate token count using ~4 characters per token."""
        return max(1, math.ceil(len(text) / 4))

    def count_message(self, role: str, content: str) -> int:
        """Count tokens for a message, adding overhead for role markers."""
        overhead = 4  # ~4 tokens for role formatting
        return self.count(content) + overhead

    def estimate_cost(
        self,
        input_tokens: int,
        output_tokens: int,
        input_rate_per_m: float = 3.0,
        output_rate_per_m: float = 15.0,
    ) -> dict[str, float]:
        """Estimate API cost based on token counts.

        Args:
            input_tokens: Total input tokens
            output_tokens: Total output tokens
            input_rate_per_m: Cost per million input tokens (default $3)
            output_rate_per_m: Cost per million output tokens (default $15)

        Returns:
            dict with input_cost, output_cost, total_cost
        """
        input_cost = (input_tokens / 1_000_000) * input_rate_per_m
        output_cost = (output_tokens / 1_000_000) * output_rate_per_m
        return {
            "input_cost": round(input_cost, 4),
            "output_cost": round(output_cost, 4),
            "total_cost": round(input_cost + output_cost, 4),
        }