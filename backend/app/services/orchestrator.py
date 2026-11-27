"""LangGraph AI Orchestrator for Atom AI analytics workflows."""

import json
import re
import time
from typing import Any, Literal, Optional, TypedDict

import pandas as pd
from langgraph.graph import END, START, StateGraph

from ..config import get_settings
from ..schemas import ChartSeries, ChartSpec, DatasetProfile, WorkflowStep
from .chart_engine import PALETTE, build_chart_from_sql_result
from .duckdb_engine import execute_sql_query, load_table_dataframe
from .python_engine import (
    run_correlation_analysis,
    run_group_comparison,
    run_outlier_detection,
    run_trend_and_forecast,
)
from .domain_engine import (
    run_benford_audit,
    run_crm_retention_analysis,
    run_reconciliation_check,
    run_tax_compliance_scan,
)


# In-memory live workflow progress store for real-time Agent Activity Panel polling
JOB_PROGRESS: dict[str, list[dict[str, Any]]] = {}


def _init_steps(job_id: Optional[str]) -> list[dict[str, Any]]:
    steps = [
        {"id": "understand", "label": "Understanding question", "status": "running", "detail": None},
        {"id": "schema", "label": "Inspecting dataset schema", "status": "pending", "detail": None},
        {"id": "select", "label": "Selecting analytical operation", "status": "pending", "detail": None},
        {"id": "generate", "label": "Generating query & parameters", "status": "pending", "detail": None},
        {"id": "execute", "label": "Executing analysis", "status": "pending", "detail": None},
        {"id": "visualize", "label": "Generating visualisation", "status": "pending", "detail": None},
        {"id": "explain", "label": "Preparing explanation", "status": "pending", "detail": None},
    ]
    if job_id:
        JOB_PROGRESS[job_id] = [dict(s) for s in steps]
    return steps


def _update_step(
    steps: list[dict[str, Any]],
    job_id: Optional[str],
    step_id: str,
    status: Literal["pending", "running", "completed", "error"],
    detail: Optional[str] = None,
) -> None:
    for s in steps:
        if s["id"] == step_id:
            s["status"] = status
            if detail is not None:
                s["detail"] = detail
            break
    if job_id:
        JOB_PROGRESS[job_id] = [dict(s) for s in steps]


class AgentState(TypedDict):
    dataset_id: str
    table_name: str
    question: str
    persona: str
    profile: DatasetProfile
    history: list[dict[str, str]]
    job_id: Optional[str]
    steps: list[dict[str, Any]]
    operation_type: str
    sql_query: Optional[str]
    table_columns: list[str]
    table_data: list[dict[str, Any]]
    python_result: Optional[dict[str, Any]]
    chart: Optional[ChartSpec]
    answer: str
    insights: list[str]
    follow_up_questions: list[str]
    mode: str
    error: Optional[str]


def _get_llm():
    settings = get_settings()
    provider = settings.active_llm_provider
    if provider == "groq":
        from langchain_groq import ChatGroq

        return ChatGroq(
            api_key=settings.groq_api_key,
            model=settings.groq_model,
            temperature=0.1,
        ), "groq"
    if provider == "openai":
        from langchain_openai import ChatOpenAI

        return ChatOpenAI(
            api_key=settings.openai_api_key,
            model=settings.openai_model,
            temperature=0.1,
        ), "openai"
    if provider == "anthropic":
        from langchain_anthropic import ChatAnthropic

        return ChatAnthropic(
            api_key=settings.anthropic_api_key,
            model=settings.anthropic_model,
            temperature=0.1,
        ), "anthropic"
    return None, "demo"


def _pick_primary_metric(profile: DatasetProfile) -> Optional[str]:
    for pref in ("revenue", "sales", "amount", "total", "profit", "price", "value", "quantity"):
        for c in profile.numerical_columns:
            if pref in c.lower():
                return c
    return profile.numerical_columns[0] if profile.numerical_columns else None


def _pick_column_from_question(question: str, candidates: list[str], default: Optional[str] = None) -> Optional[str]:
    q_low = question.lower()
    for col in candidates:
        clean = col.replace("_", " ").lower()
        if col.lower() in q_low or clean in q_low:
            return col
    return default


def _deterministic_operation_and_sql(
    question: str, profile: DatasetProfile, persona: str = "general"
) -> tuple[str, Optional[str], dict[str, Any]]:
    """Schema-aware deterministic planner for Demo Mode (no API key required)."""
    q = question.lower()
    metric = _pick_column_from_question(question, profile.numerical_columns, _pick_primary_metric(profile))
    cat_col = _pick_column_from_question(
        question,
        profile.categorical_columns,
        profile.categorical_columns[0] if profile.categorical_columns else None,
    )
    date_col = profile.datetime_columns[0] if profile.datetime_columns else None

    if any(w in q for w in ("benford", "first digit", "digit audit", "fraud")):
        return "benford_audit", None, {"amount_col": metric}

    if any(w in q for w in ("reconcil", "mismatch", "duplicate invoice", "ledger", "round number", "audit")):
        return "reconciliation_check", None, {}

    if any(w in q for w in ("repeat customer", "retention", "crm", "customer tier", "top customer", "churn")):
        return "crm_retention", None, {}

    if any(w in q for w in ("tax", "gst", "vat", "jurisdiction", "place of supply", "compliance", "missing city")):
        return "tax_compliance", None, {}

    if any(w in q for w in ("correlat", "relationship between", "heatmap", "associated")):
        return "correlation_analysis", None, {"target_col": metric}

    if any(w in q for w in ("anomal", "outlier", "unusual", "spike", "extreme", "weird")):
        return "outlier_detection", None, {"metric_col": metric}

    if any(w in q for w in ("forecast", "predict", "projection", "next month")):
        return "trend_forecast", None, {"date_col": date_col, "metric_col": metric}

    if any(w in q for w in ("summary", "overview", "describe", "tell me about this dataset", "eda")):
        return "dataset_summary", None, {"metric_col": metric, "cat_col": cat_col}

    # Monthly / time trend SQL
    if date_col and metric and any(w in q for w in ("monthly", "trend", "over time", "by month", "by year", "timeline", "growth")):
        sql = (
            f"SELECT strftime({date_col}, '%Y-%m') AS month, "
            f"ROUND(SUM({metric}), 2) AS total_{metric}, "
            f"COUNT(*) AS record_count "
            f"FROM dataset "
            f"WHERE {date_col} IS NOT NULL "
            f"GROUP BY 1 "
            f"ORDER BY 1 ASC"
        )
        return "trend_analysis", sql, {}

    # Top products / items / customers
    if "product" in q and "product" in [c.lower() for c in profile.categorical_columns] and metric:
        pcol = next(c for c in profile.categorical_columns if c.lower() == "product")
        limit = 10
        sql = (
            f"SELECT {pcol}, ROUND(SUM({metric}), 2) AS total_{metric}, "
            f"COUNT(*) AS orders, ROUND(AVG({metric}), 2) AS avg_{metric} "
            f"FROM dataset "
            f"GROUP BY {pcol} "
            f"ORDER BY total_{metric} DESC "
            f"LIMIT {limit}"
        )
        return "sql_aggregation", sql, {}

    # Region / city / category breakdown
    if cat_col and metric:
        agg = "AVG" if any(w in q for w in ("average", "avg", "mean")) else "SUM"
        order_dir = "ASC" if any(w in q for w in ("lowest", "worst", "least", "bottom")) else "DESC"
        sql = (
            f"SELECT {cat_col}, "
            f"ROUND({agg}({metric}), 2) AS {agg.lower()}_{metric}, "
            f"COUNT(*) AS record_count "
            f"FROM dataset "
            f"WHERE {cat_col} IS NOT NULL "
            f"GROUP BY {cat_col} "
            f"ORDER BY {agg.lower()}_{metric} {order_dir} "
            f"LIMIT 12"
        )
        return "sql_aggregation", sql, {}

    # Fallback general query
    cols = ", ".join([c.name for c in profile.columns[:6]])
    return "sql_aggregation", f"SELECT {cols} FROM dataset LIMIT 25", {}


def build_analytics_graph():
    """Construct the compiled LangGraph workflow."""

    def node_understand_and_inspect(state: AgentState) -> AgentState:
        steps = state["steps"]
        job_id = state.get("job_id")
        _update_step(steps, job_id, "understand", "completed", "Parsed natural-language intent")
        _update_step(steps, job_id, "schema", "running", "Inspecting columns and types")
        profile = state["profile"]
        _update_step(
            steps,
            job_id,
            "schema",
            "completed",
            f"{profile.column_count} columns, {profile.row_count:,} rows",
        )
        _update_step(steps, job_id, "select", "running")
        return state

    def node_select_and_generate(state: AgentState) -> AgentState:
        steps = state["steps"]
        job_id = state.get("job_id")
        profile = state["profile"]
        question = state["question"]
        llm, mode = _get_llm()
        state["mode"] = mode

        if llm is None:
            op, sql, params = _deterministic_operation_and_sql(question, profile, state.get("persona", "general"))
            state["operation_type"] = op
            state["sql_query"] = sql
            state["python_result"] = params
            _update_step(steps, job_id, "select", "completed", op.replace("_", " ").title())
            _update_step(steps, job_id, "generate", "completed", "Built query in Demo Mode")
            _update_step(steps, job_id, "execute", "running")
            return state

        # LLM-powered routing & SQL generation
        schema_lines = [
            f"- {c.name} ({c.semantic_type}, dtype={c.dtype}, unique={c.unique_count})"
            for c in profile.columns
        ]
        history_text = "\n".join(
            f"{m['role'].upper()}: {m['content'][:300]}" for m in state["history"][-6:]
        )
        persona_map = {
            "general": "an expert data analyst",
            "business": "a senior Business Analyst focusing on margins, KPIs, and revenue drivers",
            "crm": "a CRM Analyst focusing on customer retention, repeat purchase rate, and top accounts",
            "accounting": "a Chartered Accountant (CA) & Auditor focusing on ledger reconciliation, Benford's Law, duplicates, and round-number flags",
            "tax": "a Sales Tax / GST / VAT Practitioner focusing on taxable values, jurisdiction/place-of-supply completeness, and rate anomalies",
        }
        role_desc = persona_map.get(state.get("persona", "general"), persona_map["general"])
        prompt = f"""You are Atom AI, acting as {role_desc}.
Dataset: {profile.name} ({profile.row_count} rows, table name is `dataset`)
Schema:
{chr(10).join(schema_lines)}

Recent conversation:
{history_text or 'None'}

User question: "{question}"

Choose ONE operation_type from:
- sql_aggregation (for grouping, filtering, ranking, totals, averages, comparisons, monthly SQL trends)
- correlation_analysis (for relationships/correlations between numeric variables)
- outlier_detection (for anomalies, unusual values, outliers)
- trend_forecast (for time-series trend + future forecast)
- benford_audit (for Benford's Law first-digit audit on financial/invoice amounts)
- reconciliation_check (for duplicate IDs, arithmetic reconciliation, and round-number audit flags)
- crm_retention (for customer repeat rate, order frequency, and top customer tiers)
- tax_compliance (for jurisdiction/region taxable breakdown and missing place-of-supply checks)
- dataset_summary (for overall dataset summary/EDA)

Respond strictly in valid JSON with keys:
{{
  "operation_type": "...",
  "sql": "SELECT ... FROM dataset ... (only if operation_type is sql_aggregation, else null)",
  "metric_col": "best numerical column name or null",
  "cat_col": "best categorical column name or null",
  "date_col": "best datetime column name or null"
}}
Rules for DuckDB SQL:
- Table name MUST be `dataset`.
- Use DuckDB syntax (e.g., strftime(date_col, '%Y-%m') for monthly grouping).
- Only read-only SELECT or WITH queries.
- Limit results to <= 50 rows unless aggregating.
"""
        try:
            resp = llm.invoke(prompt)
            raw = resp.content if isinstance(resp.content, str) else str(resp.content)
            json_match = re.search(r"\{.*\}", raw, flags=re.DOTALL)
            parsed = json.loads(json_match.group(0)) if json_match else {}
            op = parsed.get("operation_type", "sql_aggregation")
            sql = parsed.get("sql")
            state["operation_type"] = op
            state["sql_query"] = sql
            state["python_result"] = {
                "metric_col": parsed.get("metric_col"),
                "cat_col": parsed.get("cat_col"),
                "date_col": parsed.get("date_col"),
            }
            _update_step(steps, job_id, "select", "completed", op.replace("_", " ").title())
            _update_step(steps, job_id, "generate", "completed", f"Generated via {mode.upper()}")
        except Exception:
            op, sql, params = _deterministic_operation_and_sql(question, profile)
            state["operation_type"] = op
            state["sql_query"] = sql
            state["python_result"] = params
            _update_step(steps, job_id, "select", "completed", op.replace("_", " ").title())
            _update_step(steps, job_id, "generate", "completed", "Fallback query builder")

        _update_step(steps, job_id, "execute", "running")
        return state

    def node_execute_analysis(state: AgentState) -> AgentState:
        steps = state["steps"]
        job_id = state.get("job_id")
        op = state["operation_type"]
        table_name = state["table_name"]
        profile = state["profile"]
        params = state.get("python_result") or {}

        try:
            if op in ("sql_aggregation", "trend_analysis") and state.get("sql_query"):
                try:
                    res = execute_sql_query(state["sql_query"], table_name)
                except ValueError as sql_err:
                    # Fallback to deterministic SQL if LLM SQL had a syntax/column issue
                    _, fallback_sql, _ = _deterministic_operation_and_sql(state["question"], profile)
                    if fallback_sql:
                        res = execute_sql_query(fallback_sql, table_name)
                        state["sql_query"] = fallback_sql
                    else:
                        raise sql_err
                state["sql_query"] = res["sql"]
                state["table_columns"] = res["columns"]
                state["table_data"] = res["rows"]
                state["python_result"] = {"row_count": res["row_count"], "execution_ms": res["execution_ms"]}
            else:
                df = load_table_dataframe(table_name)
                if op == "correlation_analysis":
                    corr_res = run_correlation_analysis(df, target_col=params.get("metric_col"))
                    state["python_result"] = corr_res
                    pairs = corr_res.get("pairs", [])
                    state["table_columns"] = ["column_a", "column_b", "correlation", "strength", "p_value"]
                    state["table_data"] = [
                        {k: p.get(k) for k in state["table_columns"]} for p in pairs[:12]
                    ]
                elif op == "outlier_detection":
                    out_res = run_outlier_detection(df, metric_col=params.get("metric_col"))
                    state["python_result"] = out_res
                    samples = out_res.get("sample_outliers", [])
                    if samples:
                        cols = list(samples[0].keys())[:7]
                        state["table_columns"] = cols
                        state["table_data"] = [{c: r.get(c) for c in cols} for r in samples[:15]]
                elif op == "trend_forecast":
                    tf_res = run_trend_and_forecast(
                        df,
                        date_col=params.get("date_col"),
                        metric_col=params.get("metric_col"),
                    )
                    state["python_result"] = tf_res
                    series = tf_res.get("series", [])
                    state["table_columns"] = ["period", "actual", "trend", "forecast"]
                    state["table_data"] = series
                elif op == "benford_audit":
                    ben = run_benford_audit(df, amount_col=params.get("amount_col") or params.get("metric_col"))
                    state["python_result"] = ben
                    rows_b = ben.get("rows", [])
                    if rows_b:
                        state["table_columns"] = ["digit", "actual_pct", "expected_pct", "deviation_pct", "count"]
                        state["table_data"] = rows_b
                elif op == "reconciliation_check":
                    rec = run_reconciliation_check(df)
                    state["python_result"] = rec
                    state["table_columns"] = ["check", "count"]
                    state["table_data"] = [
                        {"check": "Total Rows Audited", "count": rec["total_rows"]},
                        {"check": "Duplicate IDs", "count": rec["duplicate_ids"]},
                        {"check": "Arithmetic Mismatches", "count": rec["arithmetic_mismatches"]},
                        {"check": "Round-Number Entries", "count": rec["round_number_entries"]},
                    ]
                elif op == "crm_retention":
                    crm = run_crm_retention_analysis(df)
                    state["python_result"] = crm
                    top_c = crm.get("top_customers", [])
                    if top_c:
                        state["table_columns"] = list(top_c[0].keys())
                        state["table_data"] = top_c
                elif op == "tax_compliance":
                    tax = run_tax_compliance_scan(df)
                    state["python_result"] = tax
                    bd = tax.get("breakdown", [])
                    if bd:
                        state["table_columns"] = ["jurisdiction", "transactions", "taxable_total", "share_pct"]
                        state["table_data"] = bd
                else:
                    # dataset_summary
                    metric = params.get("metric_col") or _pick_primary_metric(profile)
                    cat = params.get("cat_col") or (profile.categorical_columns[0] if profile.categorical_columns else None)
                    if cat and metric:
                        cmp = run_group_comparison(df, cat, metric)
                        state["python_result"] = cmp
                        groups = cmp.get("groups", [])
                        if groups:
                            state["table_columns"] = list(groups[0].keys())
                            state["table_data"] = groups
                    else:
                        state["python_result"] = {"summary": "Profile overview"}

            _update_step(steps, job_id, "execute", "completed", "Analysis completed")
        except Exception as exc:
            state["error"] = str(exc)
            _update_step(steps, job_id, "execute", "error", str(exc)[:120])

        _update_step(steps, job_id, "visualize", "running")
        return state

    def node_visualize(state: AgentState) -> AgentState:
        steps = state["steps"]
        job_id = state.get("job_id")
        op = state["operation_type"]
        py_res = state.get("python_result") or {}
        chart: Optional[ChartSpec] = None

        if not state.get("error"):
            if op == "correlation_analysis" and py_res.get("heatmap"):
                chart = ChartSpec(
                    chart_type="heatmap",
                    title="Numerical Correlation Matrix",
                    x_key="x",
                    y_keys=[ChartSeries(key="value", label="Correlation", color=PALETTE[1])],
                    data=py_res["heatmap"],
                )
            elif op == "trend_forecast" and py_res.get("series"):
                mcol = py_res.get("metric_column", "metric")
                chart = ChartSpec(
                    chart_type="line",
                    title=f"{mcol.replace('_', ' ').title()} Trend & 3-Month Forecast",
                    x_key="period",
                    y_keys=[
                        ChartSeries(key="actual", label="Actual", color=PALETTE[0]),
                        ChartSeries(key="forecast", label="Forecast", color=PALETTE[2]),
                    ],
                    data=py_res["series"],
                    x_label="Period",
                    y_label=mcol.replace("_", " ").title(),
                )
            elif op == "outlier_detection" and state["table_data"]:
                target = py_res.get("target_column", "value")
                rows = [
                    {"row": f"#{i+1}", target: r.get(target), "z_score": abs(float(r.get("_z_score") or 0))}
                    for i, r in enumerate(state["table_data"][:12])
                    if r.get(target) is not None
                ]
                if rows:
                    chart = ChartSpec(
                        chart_type="bar",
                        title=f"Top Detected Outliers ({target.replace('_', ' ').title()})",
                        x_key="row",
                        y_keys=[ChartSeries(key=target, label=target.replace("_", " ").title(), color=PALETTE[4])],
                        data=rows,
                    )
            elif op == "benford_audit" and py_res.get("rows"):
                chart = ChartSpec(
                    chart_type="bar",
                    title=f"Benford's Law Audit ({py_res.get('target_column', 'amount')})",
                    x_key="digit",
                    y_keys=[
                        ChartSeries(key="actual_pct", label="Actual %", color=PALETTE[1]),
                        ChartSeries(key="expected_pct", label="Benford Expected %", color=PALETTE[0]),
                    ],
                    data=py_res["rows"],
                )
            elif op == "tax_compliance" and py_res.get("breakdown"):
                chart = ChartSpec(
                    chart_type="bar",
                    title="Taxable Value by Jurisdiction",
                    x_key="jurisdiction",
                    y_keys=[ChartSeries(key="taxable_total", label="Taxable Total", color=PALETTE[1])],
                    data=py_res["breakdown"],
                )
            elif op == "crm_retention" and py_res.get("top_customers"):
                ccol = py_res.get("customer_column", "customer_id")
                chart = ChartSpec(
                    chart_type="bar",
                    title="Top Customers by Total Spend",
                    x_key=ccol,
                    y_keys=[ChartSeries(key="total_spend", label="Total Spend", color=PALETTE[2])],
                    data=py_res["top_customers"],
                )
            elif state["table_data"] and state["table_columns"]:
                chart = build_chart_from_sql_result(
                    state["table_columns"],
                    state["table_data"],
                    question=state["question"],
                )

        state["chart"] = chart
        _update_step(
            steps,
            job_id,
            "visualize",
            "completed",
            f"Prepared {chart.chart_type} chart" if chart else "Tabular view ready",
        )
        _update_step(steps, job_id, "explain", "running")
        return state

    def node_prepare_explanation(state: AgentState) -> AgentState:
        steps = state["steps"]
        job_id = state.get("job_id")
        profile = state["profile"]
        op = state["operation_type"]
        py_res = state.get("python_result") or {}

        if state.get("error"):
            state["answer"] = (
                f"I encountered an issue while running that analysis: {state['error']}. "
                "Please try rephrasing your question or referencing one of the dataset's column names."
            )
            state["follow_up_questions"] = [
                "Give me a summary of this dataset",
                "What are the strongest correlations?",
                "Identify unusual values",
            ]
            _update_step(steps, job_id, "explain", "completed")
            return state

        llm, _ = _get_llm()
        if llm is not None:
            try:
                sample_rows = state["table_data"][:12]
                prompt = f"""You are Atom AI, a precise, executive-ready data analyst.
User question: "{state['question']}"
Operation performed: {op}
SQL used: {state.get('sql_query') or 'Python statistical engine'}
Calculated results (JSON):
{json.dumps({'python_summary': {k: v for k, v in py_res.items() if k not in ('heatmap', 'series', 'sample_outliers')}, 'rows': sample_rows}, default=str)}

Write a clear, concise 2-4 sentence explanation strictly grounded in these calculated results.
Rules:
- Cite exact numbers and categories from the results.
- Never invent numbers or claim causation from correlation.
- Also provide 2 short bullet insights and 3 relevant follow-up questions.
Respond in JSON:
{{
  "answer": "...",
  "insights": ["...", "..."],
  "follow_up_questions": ["...", "...", "..."]
}}"""
                resp = llm.invoke(prompt)
                raw = resp.content if isinstance(resp.content, str) else str(resp.content)
                jm = re.search(r"\{.*\}", raw, flags=re.DOTALL)
                if jm:
                    parsed = json.loads(jm.group(0))
                    state["answer"] = parsed.get("answer", "")
                    state["insights"] = parsed.get("insights", [])
                    state["follow_up_questions"] = parsed.get("follow_up_questions", [])
                    _update_step(steps, job_id, "explain", "completed")
                    return state
            except Exception:
                pass

        # Deterministic grounded explanation (Demo Mode or LLM fallback)
        answer, insights, followups = _build_deterministic_explanation(
            state["question"], op, profile, py_res, state["table_columns"], state["table_data"]
        )
        state["answer"] = answer
        state["insights"] = insights
        state["follow_up_questions"] = followups
        _update_step(steps, job_id, "explain", "completed")
        return state

    graph = StateGraph(AgentState)
    graph.add_node("understand_and_inspect", node_understand_and_inspect)
    graph.add_node("select_and_generate", node_select_and_generate)
    graph.add_node("execute_analysis", node_execute_analysis)
    graph.add_node("visualize", node_visualize)
    graph.add_node("prepare_explanation", node_prepare_explanation)

    graph.add_edge(START, "understand_and_inspect")
    graph.add_edge("understand_and_inspect", "select_and_generate")
    graph.add_edge("select_and_generate", "execute_analysis")
    graph.add_edge("execute_analysis", "visualize")
    graph.add_edge("visualize", "prepare_explanation")
    graph.add_edge("prepare_explanation", END)

    return graph.compile()


def _build_deterministic_explanation(
    question: str,
    op: str,
    profile: DatasetProfile,
    py_res: dict[str, Any],
    columns: list[str],
    rows: list[dict[str, Any]],
) -> tuple[str, list[str], list[str]]:
    """Produce accurate, data-grounded explanations without hardcoded numbers."""
    insights: list[str] = []
    followups = [
        "Show monthly trends over time",
        "Identify unusual values",
        "What are the strongest correlations?",
    ]

    if op == "correlation_analysis":
        pairs = py_res.get("pairs", [])
        if pairs:
            top = pairs[0]
            answer = (
                f"Across the numerical columns in {profile.name}, the strongest linear association is between "
                f"{top['column_a']} and {top['column_b']} (r = {top['correlation']:+.3f}, {top['strength']} correlation). "
                "Note that correlation measures statistical association and does not imply causation."
            )
            insights = [
                f"{p['column_a']} vs. {p['column_b']}: r = {p['correlation']:+.3f} ({p['strength']})"
                for p in pairs[:3]
            ]
        else:
            answer = "No strong numerical correlations were found in this dataset."
        return answer, insights, followups

    if op == "outlier_detection":
        cnt = py_res.get("outlier_count", 0)
        pct = py_res.get("outlier_pct", 0)
        target = py_res.get("target_column", "metric")
        answer = (
            f"Outlier detection on '{target}' flagged {cnt:,} unusual records ({pct}% of {py_res.get('total_rows', 0):,} rows) "
            f"using IQR bounds (upper threshold: {py_res.get('iqr_upper', 0):,.2f}) and multivariate Isolation Forest. "
            f"The dataset median for {target} is {py_res.get('median', 0):,.2f} compared to a mean of {py_res.get('mean', 0):,.2f}."
        )
        insights = [
            f"Upper IQR threshold: {py_res.get('iqr_upper', 0):,.2f}",
            f"Mean ({py_res.get('mean', 0):,.2f}) vs. Median ({py_res.get('median', 0):,.2f})",
        ]
        return answer, insights, followups

    if op == "trend_forecast":
        if "error" in py_res:
            return py_res["error"], [], followups
        mcol = py_res.get("metric_column", "metric")
        chg = py_res.get("overall_change_pct", 0)
        answer = (
            f"Over {py_res.get('periods', 0)} monthly periods, {mcol} changed by {chg:+.1f}% overall, "
            f"peaking in {py_res.get('peak_period')} ({py_res.get('peak_value'):,.2f}) and dipping in "
            f"{py_res.get('low_period')} ({py_res.get('low_value'):,.2f}). "
            f"A linear trend projection (R² = {py_res.get('r_squared', 0):.2f}) is plotted for the next 3 months."
        )
        insights = [
            f"Peak period: {py_res.get('peak_period')} ({py_res.get('peak_value'):,.2f})",
            f"Monthly linear slope: {py_res.get('slope_per_month', 0):+,.2f}",
        ]
        return answer, insights, followups

    if op == "benford_audit":
        if "error" in py_res:
            return py_res["error"], [], followups
        flag = "Deviations exceed 5%, warranting closer voucher review." if py_res.get("audit_flag") else "Digit distribution aligns closely with Benford's Law."
        answer = (
            f"Benford's Law first-digit audit on '{py_res.get('target_column')}' ({py_res.get('sample_size', 0):,} records) "
            f"found max deviation at digit {py_res.get('max_deviation_digit')} ({py_res.get('max_deviation_pct'):+.2f}%). {flag}"
        )
        return answer, [f"Max deviation: digit {py_res.get('max_deviation_digit')} ({py_res.get('max_deviation_pct'):+.2f}%)"], followups

    if op == "reconciliation_check":
        answer = (
            f"Audit across {py_res.get('total_rows', 0):,} rows found {py_res.get('duplicate_ids', 0):,} duplicate IDs, "
            f"{py_res.get('arithmetic_mismatches', 0):,} line-item calculation mismatches, and "
            f"{py_res.get('round_number_entries', 0):,} exact round-hundred entries."
        )
        return answer, [f"Duplicate IDs: {py_res.get('duplicate_ids', 0)}", f"Arithmetic mismatches: {py_res.get('arithmetic_mismatches', 0)}"], followups

    if op == "crm_retention":
        if "error" in py_res:
            return py_res["error"], [], followups
        answer = (
            f"Analyzed {py_res.get('total_customers', 0):,} unique accounts: {py_res.get('repeat_customers', 0):,} "
            f"are repeat customers ({py_res.get('repeat_rate_pct', 0)}% repeat rate), averaging "
            f"{py_res.get('avg_orders_per_customer', 0)} orders per customer."
        )
        return answer, [f"Repeat rate: {py_res.get('repeat_rate_pct', 0)}%", f"Avg orders/customer: {py_res.get('avg_orders_per_customer', 0)}"], followups

    if op == "tax_compliance":
        answer = (
            f"Place-of-supply compliance scan across {py_res.get('total_rows', 0):,} records detected "
            f"{py_res.get('missing_region_rows', 0):,} rows missing region/state and "
            f"{py_res.get('missing_city_rows', 0):,} rows missing city."
        )
        return answer, [f"Missing city: {py_res.get('missing_city_rows', 0)} rows", f"Missing region: {py_res.get('missing_region_rows', 0)} rows"], followups

    if op == "dataset_summary":
        answer = (
            f"{profile.name} contains {profile.row_count:,} rows and {profile.column_count} columns "
            f"({len(profile.numerical_columns)} numerical, {len(profile.categorical_columns)} categorical, "
            f"{len(profile.datetime_columns)} date/time). Data quality score is {profile.data_quality_score}/100 "
            f"with {profile.missing_values:,} missing cells ({profile.missing_pct}%) and {profile.duplicate_rows:,} duplicate rows."
        )
        if rows and len(columns) >= 3:
            top = rows[0]
            insights.append(f"Top segment in {columns[0]}: {top.get(columns[0])} (sum: {top.get('sum', 0):,.2f})")
        return answer, insights, followups

    # SQL Aggregation / Trend
    if rows and len(columns) >= 2:
        x_col = columns[0]
        y_col = columns[1]
        top_row = rows[0]
        numeric_vals = [float(r[y_col]) for r in rows if isinstance(r.get(y_col), (int, float))]
        total_sum = sum(numeric_vals) if numeric_vals else 0
        top_val = top_row.get(y_col)
        share_str = ""
        if isinstance(top_val, (int, float)) and total_sum > 0 and op != "trend_analysis":
            share_str = f" ({(top_val / total_sum) * 100:.1f}% of the displayed total)"

        if op == "trend_analysis":
            first_r, last_r = rows[0], rows[-1]
            answer = (
                f"Analyzed {len(rows)} time periods from {first_r.get(x_col)} to {last_r.get(x_col)}. "
                f"In the latest period ({last_r.get(x_col)}), {y_col.replace('_', ' ')} reached {last_r.get(y_col):,.2f}."
            )
            max_r = max(rows, key=lambda r: r.get(y_col) or 0)
            insights = [
                f"Peak {x_col}: {max_r.get(x_col)} ({max_r.get(y_col):,.2f})",
                f"Latest {x_col}: {last_r.get(x_col)} ({last_r.get(y_col):,.2f})",
            ]
        else:
            val_fmt = f"{top_val:,.2f}" if isinstance(top_val, (int, float)) else str(top_val)
            answer = (
                f"Based on the query across {profile.row_count:,} records, '{top_row.get(x_col)}' ranks highest "
                f"for {y_col.replace('_', ' ')} at {val_fmt}{share_str}."
            )
            if len(rows) > 1:
                second = rows[1]
                s_val = second.get(y_col)
                s_fmt = f"{s_val:,.2f}" if isinstance(s_val, (int, float)) else str(s_val)
                insights = [
                    f"#1 {top_row.get(x_col)}: {val_fmt}",
                    f"#2 {second.get(x_col)}: {s_fmt}",
                ]
    else:
        answer = f"Query executed successfully and returned {len(rows)} rows."

    return answer, insights, followups


ANALYTICS_GRAPH = build_analytics_graph()


def run_analytics_workflow(
    dataset_id: str,
    table_name: str,
    question: str,
    profile: DatasetProfile,
    history: list[dict[str, str]],
    job_id: Optional[str] = None,
    persona: str = "general",
) -> dict[str, Any]:
    """Execute the LangGraph analytics workflow end-to-end."""
    start = time.perf_counter()
    steps = _init_steps(job_id)

    initial_state: AgentState = {
        "dataset_id": dataset_id,
        "table_name": table_name,
        "question": question,
        "persona": persona,
        "profile": profile,
        "history": history,
        "job_id": job_id,
        "steps": steps,
        "operation_type": "sql_aggregation",
        "sql_query": None,
        "table_columns": [],
        "table_data": [],
        "python_result": None,
        "chart": None,
        "answer": "",
        "insights": [],
        "follow_up_questions": [],
        "mode": get_settings().active_llm_provider,
        "error": None,
    }

    final_state = ANALYTICS_GRAPH.invoke(initial_state)
    elapsed_ms = int((time.perf_counter() - start) * 1000)

    return {
        "answer": final_state["answer"],
        "operation_type": final_state["operation_type"],
        "sql_query": final_state.get("sql_query"),
        "chart": final_state.get("chart"),
        "table_columns": final_state.get("table_columns", []),
        "table_data": final_state.get("table_data", []),
        "insights": final_state.get("insights", []),
        "follow_up_questions": final_state.get("follow_up_questions", []),
        "workflow_steps": [WorkflowStep(**s) for s in final_state["steps"]],
        "execution_ms": elapsed_ms,
        "mode": final_state["mode"],
    }
