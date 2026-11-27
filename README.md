# Atom AI — Autonomous AI Data Analytics Agent

Atom AI is a full-stack, autonomous data analytics application that enables users to upload CSV or Excel datasets, automatically profile data quality and distributions, ask natural-language questions, inspect generated DuckDB SQL queries, explore interactive visualizations, and export executive PDF reports.

## Architecture

- **Frontend**: React, TypeScript, Vite, Tailwind CSS, Framer Motion, Recharts, Lucide React, Axios
- **Backend**: FastAPI, Pandas, NumPy, DuckDB, SQLAlchemy (SQLite), Pydantic, SciPy, scikit-learn, ReportLab, OpenPyXL
- **AI Orchestration**: LangGraph workflow (`understand_and_inspect` -> `select_and_generate` -> `execute_analysis` -> `visualize` -> `prepare_explanation`) with OpenAI / Anthropic support and a deterministic, schema-aware **Demo Mode** when no API key is configured.

## Key Features

1. **Data Ingestion & Profiling**: Drag-and-drop CSV/XLSX upload, automatic type detection (numerical, categorical, datetime), missingness & duplicate detection, data quality score, and per-column histograms/top-values.
2. **DuckDB Analytical Engine**: Local columnar query execution with strict read-only SQL validation.
3. **Python Statistical Engine**: Predefined analytical tools for Pearson correlations, IQR + Isolation Forest outlier detection, time-series trend & linear regression forecasting, and group comparisons.
4. **Conversational Analytics & Agent Activity Panel**: Context-aware Q&A with live backend step tracking, generated SQL inspection, interactive Recharts visualizations, CSV/SVG export, and follow-up suggestions.
5. **PDF Report Generation**: One-click ReportLab executive PDF reports with key metrics, statistical tables, charts, insights, and recommendations.
6. **Built-in Sample Dataset**: Automatically generates a 5,200-row e-commerce sales dataset (`Global E-Commerce Sales`) on startup with seasonal trends, category patterns, and anomalies.

## Quick Start

### 1. Environment Configuration

```bash
cp .env.example .env
```

Optionally add your `OPENAI_API_KEY` or `ANTHROPIC_API_KEY` in `.env`. Without an API key, Atom AI runs in **Demo Mode** using its deterministic schema-aware SQL & Python analytical engine.

### 2. Backend (FastAPI)

```bash
cd backend
.venv\Scripts\activate
uvicorn app.main:app --reload --port 8000
```

### 3. Frontend (Vite + React)

```bash
cd frontend
npm run dev
```

Open `http://localhost:5173` in your browser.
