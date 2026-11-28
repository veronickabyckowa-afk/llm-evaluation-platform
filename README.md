# LLM Evaluation Platform

A portfolio project for human-in-the-loop evaluation of language model responses. Compare two candidate answers, score them against a configurable rubric, record a preference and inspect aggregate quality metrics.

## Interactive demo

[Open the browser demo](https://veronickabyckowa-afk.github.io/llm-evaluation-platform/) (available after GitHub Pages is enabled). It runs locally in the visitor’s browser using localStorage, without a Python server. The full FastAPI/SQLite version below is separate. Use synthetic data and clear local reviews when finished.

## Features
- Side-by-side comparison with custom evaluation criteria (1–5 scale).
- Independent human preference, including ties and both-unacceptable outcomes.
- Persistent evaluation history in SQLite.
- Dashboard with average scores per model, preference counts and recent evaluations.
- JSON and CSV exports for downstream analysis.
- API validation and interactive OpenAPI documentation.

No model API key is required: paste candidate answers from any provider. The demo uses synthetic example text, not proprietary annotation data.

## Quick start

Requires Python 3.11+.

```bash
python -m venv .venv
# Linux/macOS:
source .venv/bin/activate
# Windows PowerShell: .venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload
```

Open http://localhost:8000. API docs: http://localhost:8000/docs.

### Docker
```bash
docker compose up --build
```
The database is persisted in a named volume.

### Tests
```bash
pip install -r requirements-dev.txt
python -m pytest -q
```

## Architecture

```mermaid
flowchart LR
    UI[Browser interface] --> API[FastAPI]
    API --> V[Pydantic validation]
    V --> DB[(SQLite)]
    API --> E[CSV / JSON export]
```

| Endpoint | Purpose |
| --- | --- |
| GET /api/evaluations | List saved comparisons |
| POST /api/evaluations | Validate and persist a comparison |
| GET /api/stats | Aggregate scores and preferences |
| GET /api/export?format=csv | Download CSV |
| GET /api/export?format=json | Download JSON |

## Scope and next steps

This is a local, single-user, AI-assisted portfolio project. It does not claim production deployment or automatic model judging. A multi-user version would require authentication, access control, database migrations, PostgreSQL, and a blind/randomized review workflow. A future adapter could fetch candidate responses from LLM APIs.

MIT licensed.
