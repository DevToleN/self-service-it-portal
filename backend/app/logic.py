import re
from typing import Any


def _words(value: str) -> set[str]:
    return set(re.findall(r"[a-z0-9]+", value.casefold()))


def search_guides(guides: list[dict[str, Any]], query: str) -> list[dict[str, Any]]:
    """Rank guides using their titles, symptoms, tags, summaries, and steps."""
    terms = _words(query)
    if not terms:
        return []

    ranked = []
    for guide in guides:
        title = guide.get("title", "")
        tags = " ".join(guide.get("tags", []))
        symptoms = " ".join(guide.get("symptoms", []))
        summary = guide.get("summary", "")
        steps = " ".join(
            f"{step.get('title', '')} {step.get('details', '')}"
            for step in guide.get("steps", [])
        )
        fields = {
            "title": _words(title),
            "tags": _words(tags),
            "symptoms": _words(symptoms),
            "summary": _words(summary),
            "steps": _words(steps),
        }
        score = sum(
            5 * (term in fields["title"])
            + 4 * (term in fields["tags"])
            + 3 * (term in fields["symptoms"])
            + 2 * (term in fields["summary"])
            + (term in fields["steps"])
            for term in terms
        )
        if score:
            ranked.append((score, guide))

    ranked.sort(key=lambda item: (-item[0], item[1]["title"].casefold()))
    return [guide for _, guide in ranked]


def advance_flow(
    flow: dict[str, Any], node_id: str, answer: str
) -> dict[str, Any]:
    """Return the next troubleshooting node for a yes/no answer."""
    if answer not in {"yes", "no"}:
        raise ValueError("Answer must be 'yes' or 'no'.")
    node = flow.get("nodes", {}).get(node_id)
    if not node or node.get("kind") != "question":
        raise ValueError("The current troubleshooting question was not found.")
    next_id = node.get(answer)
    next_node = flow.get("nodes", {}).get(next_id)
    if not next_node:
        raise ValueError("The troubleshooting flow points to a missing step.")
    return {"id": next_id, **next_node}


def calculate_analytics(
    views: list[dict[str, Any]],
    feedback: list[dict[str, Any]],
    escalations: list[dict[str, Any]],
    searches: list[dict[str, Any]],
) -> dict[str, Any]:
    resolutions = sum(1 for item in feedback if item["rating"] == "yes")
    escalation_count = len(escalations)
    denominator = resolutions + escalation_count

    view_counts: dict[str, int] = {}
    for item in views:
        slug = item["guide_slug"]
        view_counts[slug] = view_counts.get(slug, 0) + 1
    title_by_slug = {item["guide_slug"]: item["title"] for item in views}
    top_guides = [
        {"slug": slug, "title": title_by_slug.get(slug, slug), "views": count}
        for slug, count in sorted(
            view_counts.items(), key=lambda item: (-item[1], item[0])
        )[:5]
    ]

    guide_feedback: dict[str, list[str]] = {}
    for item in feedback:
        if item.get("target_type") == "guide":
            guide_feedback.setdefault(item["target_id"], []).append(item["rating"])
    guide_titles = {
        item["target_id"]: item.get("title", item["target_id"])
        for item in feedback
        if item.get("target_type") == "guide"
    }
    low_rated = [
        {
            "slug": slug,
            "title": guide_titles.get(slug, slug),
            "ratings": len(ratings),
            "yes_count": sum(rating == "yes" for rating in ratings),
            "helpful_rate": round(
                sum(rating == "yes" for rating in ratings) / len(ratings), 3
            ),
        }
        for slug, ratings in guide_feedback.items()
        if ratings
    ]
    low_rated.sort(key=lambda item: (item["helpful_rate"], -item["ratings"], item["title"]))

    unanswered: dict[str, int] = {}
    for item in searches:
        if item.get("result_count", 0) == 0:
            query = item["query"].strip()
            normalized = query.casefold()
            unanswered[normalized] = unanswered.get(normalized, 0) + 1
    display_queries = {}
    for item in searches:
        normalized = item["query"].strip().casefold()
        if normalized in unanswered and normalized not in display_queries:
            display_queries[normalized] = item["query"].strip()
    unanswered_searches = [
        {"query": display_queries[query], "count": count}
        for query, count in sorted(unanswered.items(), key=lambda item: (-item[1], item[0]))[:5]
    ]

    return {
        "total_views": sum(view_counts.values()),
        "self_service_resolutions": resolutions,
        "escalations": escalation_count,
        "deflection_rate": round(resolutions / denominator, 3) if denominator else 0,
        "top_guides": top_guides,
        "lowest_rated_guides": low_rated[:5],
        "unanswered_searches": unanswered_searches,
    }
