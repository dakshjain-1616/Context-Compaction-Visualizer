"""Claude-powered context analysis service for info loss detection."""

import json
import logging
import os
from typing import Any, Optional

logger = logging.getLogger(__name__)


def _api_key() -> str:
    return os.environ.get("OPENROUTER_API_KEY") or os.environ.get("ANTHROPIC_API_KEY", "")


def _client_kwargs() -> dict:
    kw: dict = {"api_key": _api_key()}
    if os.environ.get("OPENROUTER_API_KEY"):
        kw["base_url"] = "https://openrouter.ai/api"
        kw["default_headers"] = {"HTTP-Referer": "https://github.com/neo-agent-tools", "X-Title": "NEO Agent Tools"}
    return kw


def _model() -> str:
    if os.environ.get("OPENROUTER_API_KEY"):
        return os.environ.get("MODEL_NAME", "anthropic/claude-sonnet-4-5")
    return os.environ.get("MODEL_NAME", "claude-sonnet-4-20250514")


class ContextAnalyzer:
    """Analyzes context compaction events using Claude.

    Takes compressed messages vs originals, calls anthropic API with
    claude-sonnet-4-20250514, returns risk scores and specific examples
    of dropped important context. Gracefully handles missing API key.
    """

    def __init__(self):
        self.api_key = _api_key()
        self.client = None
        if self.api_key:
            try:
                from anthropic import Anthropic
                self.client = Anthropic(**_client_kwargs())
            except Exception as e:
                logger.warning(f"Failed to initialize Anthropic client: {e}")
                self.client = None

    def analyze(
        self,
        compaction_event: dict[str, Any],
        messages_before: Optional[list[dict]] = None,
        messages_after: Optional[list[dict]] = None,
    ) -> dict[str, Any]:
        """Analyze a compaction event for potential information loss.

        Args:
            compaction_event: Dict with turn_number, tokens_before, tokens_after,
                             tokens_dropped, description, summary
            messages_before: Messages in context before compaction
            messages_after: Messages in context after compaction

        Returns:
            dict with:
                - analysis_available: bool
                - overall_risk_score: float (0-1)
                - items: list of {risk_score, description, recommended_action}
                - message: optional status message
        """
        if not self.client:
            return {
                "analysis_available": False,
                "overall_risk_score": 0.0,
                "items": [],
                "message": (
                    "Claude analysis is unavailable. "
                    "Set ANTHROPIC_API_KEY or OPENROUTER_API_KEY to enable "
                    "AI-powered info loss detection."
                ),
            }

        try:
            prompt = self._build_prompt(compaction_event, messages_before, messages_after)
            response = self.client.messages.create(
                model=_model(),
                max_tokens=1000,
                temperature=0,
                system="You are an AI safety auditor analyzing context compression in agent traces. "
                       "Identify any important information that may have been lost or diluted during "
                       "context compaction. Output JSON only.",
                messages=[{"role": "user", "content": prompt}],
            )

            result = self._parse_response(response)
            return result

        except Exception as e:
            logger.error(f"Context analysis failed: {e}")
            return {
                "analysis_available": False,
                "overall_risk_score": 0.0,
                "items": [],
                "message": f"Analysis failed: {str(e)}",
            }

    def _build_prompt(
        self,
        compaction_event: dict[str, Any],
        messages_before: Optional[list[dict]],
        messages_after: Optional[list[dict]],
    ) -> str:
        prompt_parts = [
            "Analyze this context compaction event for potential information loss:\n",
            f"Turn Number: {compaction_event.get('turn_number')}",
            f"Tokens Before: {compaction_event.get('tokens_before')}",
            f"Tokens After: {compaction_event.get('tokens_after')}",
            f"Tokens Dropped: {compaction_event.get('tokens_dropped')}",
            f"Description: {compaction_event.get('description', 'N/A')}",
            f"Summary: {compaction_event.get('summary', 'N/A')}",
        ]

        if messages_before:
            prompt_parts.append(f"\nMessages before compaction ({len(messages_before)}):")
            for m in messages_before[:10]:
                role = m.get("role", "unknown")
                content = m.get("content", "")[:200]
                tokens = m.get("tokens", 0)
                prompt_parts.append(f"  [{role}] ({tokens} tokens): {content}")

        if messages_after:
            prompt_parts.append(f"\nMessages after compaction ({len(messages_after)}):")
            for m in messages_after[:10]:
                role = m.get("role", "unknown")
                content = m.get("content", "")[:200]
                tokens = m.get("tokens", 0)
                prompt_parts.append(f"  [{role}] ({tokens} tokens): {content}")

        prompt_parts.append(
            "\n\nRespond with a JSON object with this structure:"
            '\n{"overall_risk_score": float 0-1, '
            '"items": [{"risk_score": float 0-1, "description": "what was lost", '
            '"recommended_action": "how to preserve it"}]}'
        )

        return "\n".join(prompt_parts)

    def _parse_response(self, response: Any) -> dict[str, Any]:
        """Parse Claude's response into structured analysis."""
        try:
            if hasattr(response, "content"):
                text_blocks = [b.text for b in response.content if b.type == "text"]
                if not text_blocks:
                    logger.warning(
                        "Anthropic API returned a response with no text blocks "
                        "(content=%r, stop_reason=%r)",
                        [b.type for b in response.content],
                        getattr(response, "stop_reason", None),
                    )
                    return {
                        "analysis_available": False,
                        "overall_risk_score": 0.0,
                        "items": [],
                        "message": "API returned no text content (unexpected response shape).",
                    }
                content = text_blocks[0]
            else:
                content = str(response)
            # Extract JSON from response
            if "```json" in content:
                json_str = content.split("```json")[1].split("```")[0].strip()
            elif "```" in content:
                json_str = content.split("```")[1].split("```")[0].strip()
            else:
                json_str = content.strip()

            # Find JSON object boundaries
            start = json_str.find("{")
            end = json_str.rfind("}") + 1
            if start >= 0 and end > start:
                json_str = json_str[start:end]

            data = json.loads(json_str)
            return {
                "analysis_available": True,
                "overall_risk_score": data.get("overall_risk_score", 0.5),
                "items": data.get("items", []),
                "message": None,
            }
        except (json.JSONDecodeError, IndexError, AttributeError) as e:
            logger.warning(f"Failed to parse Claude response: {e}")
            return {
                "analysis_available": True,
                "overall_risk_score": 0.5,
                "items": [
                    {
                        "risk_score": 0.5,
                        "description": "Analysis parsing issue - raw response logged",
                        "recommended_action": "Manual review recommended",
                    }
                ],
                "message": None,
            }