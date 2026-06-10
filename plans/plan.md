# Context Compaction Visualizer — Build Plan

## Goal
Build a fully functional, production-ready Context Compaction Visualizer platform with FastAPI backend + React/TypeScript/D3.js frontend, 4 trace format parsers, Claude-powered analysis, and Docker Compose deployment.

## Research Summary
- Claude claude-sonnet-4-20250514 pricing: $3/M input tokens, $15/M output tokens — confirmed via Anthropic docs
- Anthropic Python SDK: `anthropic` package, `client.messages.create()` with `model="claude-sonnet-4-20250514"`
- D3.js for timeline: bar chart stacking per turn, color-coded regions (green/yellow/red), hover tooltips via d3-tip or SVG title elements
- All 4 parsers (LangSmith, OTEL, AgentOps, Custom) have standard JSON export formats with messages, timestamps, token counts

## Approach
- Build backend first (models, parsers, services, API), then frontend (React components with D3.js), then Docker compose
- Each parser reads a standard JSON format and normalizes to a common `Trace` model
- Claude API called only for Info Loss Detection feature (not for every request)
- All data persisted in SQLite via SQLAlchemy
- D3.js timeline renders client-side from API response data

## Subtasks
1. **Create project structure and backend scaffolding** — Create all backend directories, `requirements.txt`, `database.py`, `models.py`, `schemas.py`, and stub `main.py`
2. **Build the 4 parsers** — Implement `langsmith_parser.py`, `otel_parser.py`, `agentops_parser.py`, `custom_parser.py` with realistic sample fixture files for each
3. **Build token counter service** — Implement `services/token_counter.py` with accurate counting logic
4. **Build Claude-powered context analyzer** — Implement `services/context_analyzer.py` using anthropic SDK for info loss detection
5. **Build FastAPI endpoints in main.py** — Upload, list traces, get timeline data, get session replay, get token analytics, info loss analysis, comparative evaluation
6. **Build backend tests** — pytest tests for all 4 parsers with their fixture files
7. **Build frontend scaffolding** — Vite + React + TypeScript + Tailwind setup with `package.json`, `vite.config.ts`, types, API client
8. **Build ContextTimeline D3.js component** — Interactive stacked bar chart with color-coded regions, hover tooltips, click-to-expand side panel
9. **Build TraceUploader component** — File upload/URL input with format selector
10. **Build SessionReplay component** — Turn-by-turn navigation with context window display and diff view
11. **Build TokenAnalytics component** — Summary stats, line chart, bar chart, cost estimate
12. **Build InfoLossDetector component** — Risk scores per compaction event with Claude analysis display
13. **Build ComparativeView component** — Side-by-side trace comparison
14. **Build App.tsx with routing** — Wire all components together, build nav layout
15. **Create Docker Compose configuration** — docker-compose.yml with backend + frontend services
16. **Create .env.example** — Document all environment variables

## Deliverables
| File Path | Description |
|-----------|-------------|
| backend/main.py | FastAPI application with all endpoints |
| backend/models.py | SQLAlchemy ORM models |
| backend/schemas.py | Pydantic request/response schemas |
| backend/database.py | SQLite database setup |
| backend/parsers/*.py | 4 trace format parsers |
| backend/services/context_analyzer.py | Claude-powered analysis |
| backend/services/token_counter.py | Token counting utility |
| backend/tests/test_parsers.py | Parser unit tests |
| backend/tests/fixtures/*.json | 4 realistic sample traces |
| backend/requirements.txt | Python dependencies |
| frontend/src/App.tsx | Main application |
| frontend/src/components/*.tsx | 6 React components |
| frontend/src/hooks/useD3.ts | D3.js integration hook |
| frontend/src/api/client.ts | Backend API client |
| frontend/src/types/index.ts | TypeScript types |
| frontend/package.json | Node dependencies |
| frontend/vite.config.ts | Vite config |
| docker-compose.yml | Multi-service orchestration |
| .env.example | Environment variables template |

## Evaluation Criteria
- All 4 parsers successfully parse their respective fixture files (verified by pytest)
- D3.js timeline renders with real data (not placeholder)
- Claude API analysis returns meaningful risk scores
- Frontend builds with `npm run build` (TypeScript compiles cleanly)
- Docker Compose starts both services
- Cost calculation uses accurate $3/$15 per M tokens pricing