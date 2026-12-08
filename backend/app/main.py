import csv
import io
import json
from pathlib import Path
from typing import Any, Literal

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from pydantic import BaseModel, Field

from . import database
from .logic import advance_flow, calculate_analytics, search_guides


PROJECT_ROOT = Path(__file__).resolve().parents[2]
GUIDES_DIR = PROJECT_ROOT / "content" / "guides"
FLOWS_FILE = PROJECT_ROOT / "content" / "flows" / "flows.json"


def load_json(path: Path) -> Any:
    with path.open(encoding="utf-8") as content_file:
        return json.load(content_file)


def get_guides() -> list[dict[str, Any]]:
    return sorted(
        (load_json(path) for path in GUIDES_DIR.glob("*.json")),
        key=lambda guide: guide["title"].casefold(),
    )


def get_flows() -> list[dict[str, Any]]:
    return load_json(FLOWS_FILE)


class FeedbackInput(BaseModel):
    target_type: Literal["guide", "flow"]
    target_id: str = Field(min_length=1, max_length=100)
    rating: Literal["yes", "no"]
    comment: str = Field(default="", max_length=500)


class FlowAnswer(BaseModel):
    node_id: str
    answer: Literal["yes", "no"]


class AskInput(BaseModel):
    question: str = Field(min_length=1, max_length=500)


class EscalationInput(BaseModel):
    flow_id: str = Field(min_length=1, max_length=100)
    summary: str = Field(min_length=1, max_length=2000)


app = FastAPI(title="Self-Service IT Portal", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def startup() -> None:
    database.initialize_database()


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/guides")
def list_guides() -> list[dict[str, Any]]:
    return get_guides()


@app.get("/api/guides/{slug}")
def guide_detail(slug: str) -> dict[str, Any]:
    guide = next((item for item in get_guides() if item["slug"] == slug), None)
    if not guide:
        raise HTTPException(status_code=404, detail="Guide not found.")
    database.add_guide_view(slug)
    return guide


@app.get("/api/search")
def search(q: str = Query(default="", max_length=200)) -> dict[str, Any]:
    query = q.strip()
    if not query:
        return {"query": query, "results": []}
    results = search_guides(get_guides(), query)
    database.add_search(query, len(results))
    return {"query": query, "results": results}


@app.get("/api/flows")
def list_flows() -> list[dict[str, Any]]:
    return get_flows()


@app.post("/api/flows/{flow_id}/answer")
def answer_flow(flow_id: str, answer: FlowAnswer) -> dict[str, Any]:
    flow = next((item for item in get_flows() if item["id"] == flow_id), None)
    if not flow:
        raise HTTPException(status_code=404, detail="Troubleshooting flow not found.")
    try:
        return advance_flow(flow, answer.node_id, answer.answer)
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error)) from error


@app.post("/api/feedback", status_code=201)
def submit_feedback(feedback: FeedbackInput) -> dict[str, str]:
    known_ids = (
        {guide["slug"] for guide in get_guides()}
        if feedback.target_type == "guide"
        else {flow["id"] for flow in get_flows()}
    )
    if feedback.target_id not in known_ids:
        raise HTTPException(status_code=404, detail="Guide or flow not found.")
    database.add_feedback(
        feedback.target_type,
        feedback.target_id,
        feedback.rating,
        feedback.comment.strip(),
    )
    return {"status": "recorded"}


@app.post("/api/escalations", status_code=201)
def create_escalation(escalation: EscalationInput) -> dict[str, int]:
    if escalation.flow_id not in {flow["id"] for flow in get_flows()}:
        raise HTTPException(status_code=404, detail="Troubleshooting flow not found.")
    escalation_id = database.add_escalation(
        escalation.flow_id, escalation.summary.strip()
    )
    return {"id": escalation_id}


@app.post("/api/ask")
def ask_question(request: AskInput) -> dict[str, Any]:
    guides = get_guides()
    matches = search_guides(guides, request.question)
    if not matches:
        return {
            "answer": "I couldn't find a close match in the help guides. Try different words or browse the guides below.",
            "sources": [],
        }
    guide = matches[0]
    question_terms = set(request.question.casefold().split())
    relevant_steps = [
        step
        for step in guide.get("steps", [])
        if question_terms.intersection(
            f"{step.get('title', '')} {step.get('details', '')}".casefold().split()
        )
    ]
    answer = guide["summary"]
    if relevant_steps:
        answer += " " + " ".join(step["details"] for step in relevant_steps[:2])
    return {
        "answer": answer,
        "sources": [{"slug": guide["slug"], "title": guide["title"]}],
    }


def get_analytics() -> dict[str, Any]:
    rows = database.analytics_rows(get_guides())
    return calculate_analytics(*rows)


@app.get("/api/analytics")
def analytics() -> dict[str, Any]:
    return get_analytics()


@app.get("/api/analytics/export")
def export_analytics(format: Literal["markdown", "csv"] = "markdown") -> Response:
    report = get_analytics()
    if format == "csv":
        output = io.StringIO()
        writer = csv.writer(output)
        writer.writerow(["Metric", "Value"])
        writer.writerow(["Total guide views", report["total_views"]])
        writer.writerow(["Self-service resolutions", report["self_service_resolutions"]])
        writer.writerow(["Escalations", report["escalations"]])
        writer.writerow(["Estimated ticket deflection rate", report["deflection_rate"]])
        for guide in report["top_guides"]:
            writer.writerow([f"Top guide: {guide['title']}", guide["views"]])
        for guide in report["lowest_rated_guides"]:
            writer.writerow(
                [
                    f"Guide to review: {guide['title']}",
                    f"{guide['helpful_rate']:.0%} helpful from {guide['ratings']} ratings",
                ]
            )
        for query in report["unanswered_searches"]:
            writer.writerow([f"Unanswered search: {query['query']}", query["count"]])
        body = output.getvalue()
        media_type = "text/csv"
        filename = "quarterly-adoption-summary.csv"
    else:
        top_guides = "\n".join(
            f"- {item['title']}: {item['views']} views"
            for item in report["top_guides"]
        ) or "- No guide views recorded yet."
        low_rated = "\n".join(
            f"- {item['title']}: {item['helpful_rate']:.0%} helpful from {item['ratings']} ratings"
            for item in report["lowest_rated_guides"]
        ) or "- No guide feedback recorded yet."
        unanswered = "\n".join(
            f"- “{item['query']}” ({item['count']} searches)"
            for item in report["unanswered_searches"]
        ) or "- No unanswered searches recorded."
        body = f"""# Quarterly Adoption Summary

## Adoption & impact
- Guide views: {report['total_views']}
- Self-service resolutions: {report['self_service_resolutions']}
- Escalations: {report['escalations']}
- Estimated ticket deflection rate: {report['deflection_rate']:.0%}

## Most-viewed guides
{top_guides}

## Guides to review
{low_rated}

## Content opportunities
{unanswered}
"""
        media_type = "text/markdown"
        filename = "quarterly-adoption-summary.md"
    return Response(
        content=body,
        media_type=media_type,
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
