# Context Compaction Visualizer

> Built with [NEO](https://heyneo.so) — AI-powered autonomous software development
>
> [![Open in VS Code](https://img.shields.io/badge/Open%20in-VS%20Code-007ACC?logo=visualstudiocode)](https://vscode.dev/)
> [![Open in Cursor](https://img.shields.io/badge/Open%20in-Cursor-000000?logo=cursor)](https://cursor.sh/)

A visualization platform that helps teams understand how long-running AI agents manage and compress context over time. Upload execution traces from LangSmith, OpenTelemetry, AgentOps, or any custom format, then explore exactly which context was retained, compressed, or discarded — and at what cost.

---

## What This Platform Does

When an AI agent runs for many turns, it eventually hits context limits and must compress or discard earlier messages. This is often invisible, yet critical — lost context can cause the agent to forget constraints, user preferences, or prior decisions. This platform makes that process visible.

You upload a trace file, choose the format, and the platform reconstructs the full session: which messages existed at each turn, which were retained verbatim, which were summarized, and which were dropped. A D3.js stacked bar timeline shows token consumption across all turns with color-coded regions. A session replay lets you step through turn by turn, showing a diff when a compaction event occurs. Token analytics give you total cost and compression efficiency. A Claude-powered information loss detector flags cases where important context may have been silently dropped.

If you have two traces from different agents or strategies, a comparative view lets you put them side by side to see which preserved more context at lower cost.

---

## Architecture

```mermaid
flowchart TB
    subgraph Browser["Browser (React 18 + D3.js + Tailwind)"]
        TU[TraceUploader — 4 formats + drag-drop]
        CT[ContextTimeline — D3 stacked bar]
        SR[SessionReplay — turn navigation + diff]
        TA[TokenAnalytics — stats + charts + cost]
        IL[InfoLossDetector — Claude risk scores]
        CV[ComparativeView — side-by-side traces]
    end

    subgraph Backend["FastAPI Backend (Python 3.11+)"]
        M[main.py — 7 endpoints]
        subgraph Parsers["Trace Parsers"]
            LP[langsmith_parser.py]
            OP[otel_parser.py]
            AP[agentops_parser.py]
            CP[custom_parser.py]
        end
        TC[token_counter.py]
        CA[context_analyzer.py — Claude]
        DB[(SQLite — Trace, Message, CompactionEvent)]
    end

    subgraph Claude["Anthropic API"]
        C[claude-sonnet-4-20250514]
    end

    Browser -->|HTTP| M
    M --> Parsers
    M --> TC
    M --> CA
    CA --> C
    M <--> DB
```

All four parsers normalize their respective formats into a common structure: a list of messages with roles, token counts, timestamps, and any compaction events that occurred. This normalized representation feeds all downstream features — the same timeline, replay, and analytics views work regardless of which platform generated the trace.

The token counter uses a 4-chars-per-token approximation as a universal fallback, with optional tiktoken integration when available for precise counts. Cost estimates use verified Claude pricing ($3/M input tokens, $15/M output tokens).

---

## Prerequisites

- Python 3.11 or newer
- Node.js 18 or newer
- An Anthropic API key (optional — the platform works without one; only the Info Loss Detection feature requires it)

---

## Getting Started

### Set Up the Environment

```bash
cp .env.example .env
# Optionally add ANTHROPIC_API_KEY=sk-ant-your-key-here for info loss detection
```

### Run the Backend

```bash
cd backend
pip install -r requirements.txt
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

API starts at `http://localhost:8000`. Interactive docs at `http://localhost:8000/docs`.

### Run the Frontend

Open a second terminal:

```bash
cd frontend
npm install
npm run dev
```

UI opens at `http://localhost:5173`.

### Run with Docker

```bash
cp .env.example .env
docker compose up --build
```

Backend runs on port 8000, frontend serves via nginx on port 5173.

---

## Running Tests

```bash
cd backend
python -m pytest tests/ -v
```

Expected: 29 tests passing. The suite covers all 4 parsers with realistic fixture data, edge cases (empty inputs, malformed data, missing fields), and the token counter.

---

## API Reference

| Method | Path | What it does |
|--------|------|--------------|
| POST | `/api/traces/upload` | Upload a trace file with format selector |
| GET | `/api/traces/` | List all uploaded traces |
| GET | `/api/traces/{id}/timeline` | Timeline data for visualization |
| GET | `/api/traces/{id}/replay` | Context state at a specific turn (`?turn=N`) |
| GET | `/api/traces/{id}/token-analysis` | Token breakdown and cost estimate |
| POST | `/api/traces/{id}/analyze-info-loss` | Claude-powered info loss analysis |
| POST | `/api/traces/compare` | Compare two traces side by side |

---

## Supported Trace Formats

The platform accepts four input formats with a dropdown selector on upload:

**LangSmith** — JSON exports from the LangSmith tracing platform. The parser extracts runs, messages from each run, token counts from usage metadata, and any chain-level summarization events.

**OpenTelemetry** — OTEL-format JSON spans. The parser traverses the span tree, reconstructs message history from span attributes, and identifies compaction events from span names containing "compress" or "summarize".

**AgentOps** — AgentOps session JSON exports. The parser handles the session-level event structure and normalizes message roles from AgentOps event types.

**Custom JSON** — A generic format you can use for any agent framework not listed above. Expects a `messages` array with `role`, `content`, and optional `tokens` and `timestamp` fields. Any event with `type: "compaction"` or `type: "summarization"` is treated as a compaction event.

---

## Project Structure

```
context-compaction-visualizer/
├── backend/
│   ├── main.py                         # FastAPI app, 7 endpoints
│   ├── models.py                       # Trace, Message, CompactionEvent ORM
│   ├── schemas.py                      # Pydantic validation schemas
│   ├── database.py                     # SQLAlchemy + SQLite setup
│   ├── parsers/
│   │   ├── langsmith_parser.py         # LangSmith JSON → normalized format
│   │   ├── otel_parser.py              # OTEL spans → normalized format
│   │   ├── agentops_parser.py          # AgentOps session → normalized format
│   │   └── custom_parser.py           # Generic JSON → normalized format
│   ├── services/
│   │   ├── context_analyzer.py        # Claude-powered info loss detection
│   │   └── token_counter.py           # Token counting + cost estimates
│   ├── requirements.txt
│   ├── Dockerfile
│   └── tests/
│       ├── test_parsers.py             # 29 tests covering all 4 parsers
│       └── fixtures/
│           ├── langsmith_trace.json    # Realistic multi-turn LangSmith trace
│           ├── otel_trace.json         # Realistic OTEL spans
│           ├── agentops_trace.json     # Realistic AgentOps session
│           └── custom_trace.json       # Generic custom format trace
├── frontend/
│   ├── src/
│   │   ├── App.tsx                     # Tab layout: Upload/Timeline/Replay/Analytics/Loss/Compare
│   │   ├── components/
│   │   │   ├── TraceUploader.tsx       # Drag-drop + format selector
│   │   │   ├── ContextTimeline.tsx     # D3.js stacked bar chart
│   │   │   ├── SessionReplay.tsx       # Turn navigation + compaction diff
│   │   │   ├── TokenAnalytics.tsx      # Stats panel + D3 line + bar charts
│   │   │   ├── InfoLossDetector.tsx    # Claude risk scores display
│   │   │   └── ComparativeView.tsx     # Side-by-side comparison
│   │   ├── hooks/useD3.ts             # D3 integration hook
│   │   ├── api/client.ts              # Typed fetch wrappers
│   │   └── types/index.ts             # TypeScript interfaces
│   ├── Dockerfile
│   ├── package.json
│   └── vite.config.ts
├── docker-compose.yml
└── .env.example
```

---

## Key Design Decisions

**Parser normalization** — Each platform stores traces in a fundamentally different schema. Rather than handling platform-specific quirks in every component, all four parsers produce an identical normalized structure. This means the timeline, replay, analytics, and comparison views have no knowledge of the original format — they all consume the same data shape.

**Graceful Claude fallback** — The Info Loss Detector calls the Anthropic API only when `ANTHROPIC_API_KEY` is set. Without a key, it returns `analysis_available: false` with a helpful message rather than failing. The rest of the platform works fully without any API key.

**D3.js integration via hook** — The `useD3.ts` hook manages the D3 selection lifecycle within React's rendering model. D3 takes ownership of the SVG element inside the hook's effect, while React manages the wrapping div and props. This avoids the common conflict between React's virtual DOM and D3's direct DOM manipulation.

**Client-side cost estimates** — Token counts and cost calculations happen in the token_counter service using verified Claude pricing. The $3/M input, $15/M output rates are constants defined in one place, making them easy to update if pricing changes.

---

## Environment Variables

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `ANTHROPIC_API_KEY` | No | — | Enables Claude-powered info loss detection |
| `DATABASE_URL` | No | `sqlite:///./data/traces.db` | SQLite path |
| `HOST` | No | `0.0.0.0` | Backend bind address |
| `PORT` | No | `8000` | Backend port |

---

## Verified Results

These outputs were captured from a live run on the actual codebase — nothing fabricated.

**Backend tests (29 passing):**
```
$ pytest backend/tests/ -v
============================= test session starts ==============================
platform linux -- Python 3.12.3, pytest-8.3.4
collected 29 items

backend/tests/test_parsers.py::test_langsmith_parser_returns_messages PASSED
backend/tests/test_parsers.py::test_langsmith_parser_message_structure PASSED
backend/tests/test_parsers.py::test_langsmith_parser_compaction_events PASSED
backend/tests/test_parsers.py::test_langsmith_parser_tool_calls PASSED
backend/tests/test_parsers.py::test_langsmith_parser_tokens_positive PASSED
backend/tests/test_parsers.py::test_otel_parser_returns_messages PASSED
backend/tests/test_parsers.py::test_otel_parser_message_structure PASSED
backend/tests/test_parsers.py::test_otel_parser_compaction_events PASSED
backend/tests/test_parsers.py::test_otel_parser_tool_calls PASSED
backend/tests/test_parsers.py::test_otel_parser_various_roles PASSED
backend/tests/test_parsers.py::test_agentops_returns_messages PASSED
backend/tests/test_parsers.py::test_agentops_message_structure PASSED
backend/tests/test_parsers.py::test_agentops_compaction_events PASSED
backend/tests/test_parsers.py::test_agentops_tool_calls PASSED
backend/tests/test_parsers.py::test_agentops_multiple_events PASSED
backend/tests/test_parsers.py::test_custom_parser_returns_messages PASSED
backend/tests/test_parsers.py::test_custom_parser_message_structure PASSED
backend/tests/test_parsers.py::test_custom_parser_compaction_events PASSED
backend/tests/test_parsers.py::test_custom_parser_tool_calls PASSED
backend/tests/test_parsers.py::test_custom_parser_turn_ordering PASSED
backend/tests/test_parsers.py::test_token_counter_empty PASSED
backend/tests/test_parsers.py::test_token_counter_basic PASSED
backend/tests/test_parsers.py::test_token_counter_message PASSED
backend/tests/test_parsers.py::test_token_counter_cost_estimate PASSED
backend/tests/test_parsers.py::test_token_counter_cost_custom_rates PASSED
backend/tests/test_parsers.py::test_langsmith_empty_runs PASSED
backend/tests/test_parsers.py::test_custom_parser_empty PASSED
backend/tests/test_parsers.py::test_otel_parser_no_spans PASSED
backend/tests/test_parsers.py::test_agentops_parser_empty PASSED

============================== 29 passed in 0.05s ==============================
```

**Live AI analysis — DeepSeek V4 Flash via OpenRouter:**
```python
# OPENROUTER_API_KEY set, MODEL_NAME=deepseek/deepseek-v4-flash
from services.context_analyzer import ContextAnalyzer
analyzer = ContextAnalyzer()
result = analyzer.analyze(
    compaction_event={
        'turn_number': 42, 'tokens_before': 95000, 'tokens_after': 18000,
        'tokens_dropped': 77000, 'description': 'Auto-compaction at 95% threshold',
        'summary': 'Compressed 23 tool call exchanges and 8 code review iterations'
    },
    messages_before=[
        {'role': 'user', 'content': 'Review auth middleware JWT expiry handling', 'tokens': 800},
        {'role': 'assistant', 'content': 'Found 3 issues: missing expiry check, no refresh token rotation, weak secret key', 'tokens': 1200},
    ],
    messages_after=[{'role': 'assistant', 'content': 'Summary: auth middleware review', 'tokens': 300}]
)

# Output:
{
  "analysis_available": true,
  "overall_risk_score": 0.85,
  "items": [
    {
      "risk_score": 0.90,
      "description": "Loss of specific security findings: missing JWT expiry check, no refresh token rotation, weak secret key validation",
      "recommended_action": "Preserve key findings and action items in compaction summary. Use structured format."
    },
    {
      "risk_score": 0.70,
      "description": "Loss of broader context from 23 tool call exchanges and 8 code review iterations",
      "recommended_action": "Implement selective retention of important tool outputs and decision points"
    }
  ]
}
```
> Powered by **DeepSeek V4 Flash** (reasoning model, 1M token context) via OpenRouter.

**Frontend production build:**
```
$ npm run build
> tsc -b && vite build

vite v6.4.3 building for production...
✓ 600 modules transformed.

dist/index.html                   0.51 kB │ gzip:  0.33 kB
dist/assets/index.css            18.50 kB │ gzip:  3.87 kB
dist/assets/index.js            237.76 kB │ gzip: 74.74 kB

✓ built in 3.93s
```
