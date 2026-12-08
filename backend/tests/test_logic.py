from app.logic import advance_flow, calculate_analytics, search_guides


def test_search_matches_symptoms_tags_and_ranks_title_matches():
    guides = [
        {
            "slug": "vpn",
            "title": "Connect to the VPN",
            "summary": "Secure access",
            "symptoms": ["connection drops"],
            "tags": ["remote"],
            "steps": [],
        },
        {
            "slug": "wifi",
            "title": "Fix office Wi-Fi",
            "summary": "Network access",
            "symptoms": ["vpn connection drops"],
            "tags": ["remote"],
            "steps": [],
        },
    ]

    results = search_guides(guides, "VPN")

    assert [guide["slug"] for guide in results] == ["vpn", "wifi"]
    assert search_guides(guides, "   ") == []


def test_flow_traversal_returns_selected_branch():
    flow = {
        "nodes": {
            "start": {"kind": "question", "yes": "fix", "no": "question"},
            "question": {"kind": "question", "yes": "fix", "no": "escalate"},
            "fix": {"kind": "fix", "title": "Try again"},
            "escalate": {"kind": "escalate", "title": "Ask for help"},
        }
    }

    assert advance_flow(flow, "start", "no") == {
        "id": "question",
        "kind": "question",
        "yes": "fix",
        "no": "escalate",
    }
    assert advance_flow(flow, "question", "no")["kind"] == "escalate"


def test_analytics_calculates_deflection_and_content_opportunities():
    report = calculate_analytics(
        [
            {"guide_slug": "setup", "title": "Account setup"},
            {"guide_slug": "setup", "title": "Account setup"},
        ],
        [
            {"target_type": "guide", "target_id": "setup", "rating": "yes", "title": "Account setup"},
            {"target_type": "guide", "target_id": "setup", "rating": "no", "title": "Account setup"},
            {"target_type": "flow", "target_id": "vpn", "rating": "yes"},
        ],
        [{"id": 1}],
        [
            {"query": "new app", "result_count": 0},
            {"query": "New App", "result_count": 0},
            {"query": "wifi", "result_count": 2},
        ],
    )

    assert report["total_views"] == 2
    assert report["self_service_resolutions"] == 2
    assert report["escalations"] == 1
    assert report["deflection_rate"] == 0.667
    assert report["lowest_rated_guides"][0]["helpful_rate"] == 0.5
    assert report["unanswered_searches"] == [{"query": "new app", "count": 2}]
