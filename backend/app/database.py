import os
import sqlite3
from contextlib import contextmanager
from pathlib import Path
from typing import Any, Iterator


PROJECT_ROOT = Path(__file__).resolve().parents[2]
DATABASE_PATH = Path(
    os.environ.get("PORTAL_DB_PATH", PROJECT_ROOT / "backend" / "portal.db")
)


@contextmanager
def connect() -> Iterator[sqlite3.Connection]:
    DATABASE_PATH.parent.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(DATABASE_PATH)
    connection.row_factory = sqlite3.Row
    try:
        yield connection
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()


def initialize_database() -> None:
    with connect() as connection:
        connection.executescript(
            """
            CREATE TABLE IF NOT EXISTS guide_views (
                id INTEGER PRIMARY KEY,
                guide_slug TEXT NOT NULL,
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            );
            CREATE TABLE IF NOT EXISTS searches (
                id INTEGER PRIMARY KEY,
                query TEXT NOT NULL,
                result_count INTEGER NOT NULL,
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            );
            CREATE TABLE IF NOT EXISTS feedback (
                id INTEGER PRIMARY KEY,
                target_type TEXT NOT NULL,
                target_id TEXT NOT NULL,
                rating TEXT NOT NULL CHECK (rating IN ('yes', 'no')),
                comment TEXT NOT NULL DEFAULT '',
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            );
            CREATE TABLE IF NOT EXISTS escalations (
                id INTEGER PRIMARY KEY,
                flow_id TEXT NOT NULL,
                summary TEXT NOT NULL,
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            );
            """
        )


def add_search(query: str, result_count: int) -> None:
    with connect() as connection:
        connection.execute(
            "INSERT INTO searches (query, result_count) VALUES (?, ?)",
            (query, result_count),
        )


def add_guide_view(slug: str) -> None:
    with connect() as connection:
        connection.execute("INSERT INTO guide_views (guide_slug) VALUES (?)", (slug,))


def add_feedback(
    target_type: str, target_id: str, rating: str, comment: str
) -> None:
    with connect() as connection:
        connection.execute(
            """INSERT INTO feedback (target_type, target_id, rating, comment)
               VALUES (?, ?, ?, ?)""",
            (target_type, target_id, rating, comment),
        )


def add_escalation(flow_id: str, summary: str) -> int:
    with connect() as connection:
        cursor = connection.execute(
            "INSERT INTO escalations (flow_id, summary) VALUES (?, ?)",
            (flow_id, summary),
        )
        return int(cursor.lastrowid)


def analytics_rows(guides: list[dict[str, Any]]) -> tuple[list, list, list, list]:
    title_by_slug = {guide["slug"]: guide["title"] for guide in guides}
    with connect() as connection:
        views = [
            {"guide_slug": row["guide_slug"], "title": title_by_slug.get(row["guide_slug"])}
            for row in connection.execute("SELECT guide_slug FROM guide_views")
        ]
        feedback = [
            {
                **dict(row),
                "title": title_by_slug.get(row["target_id"], row["target_id"]),
            }
            for row in connection.execute(
                "SELECT target_type, target_id, rating FROM feedback"
            )
        ]
        escalations = [
            dict(row) for row in connection.execute("SELECT id FROM escalations")
        ]
        searches = [
            dict(row)
            for row in connection.execute("SELECT query, result_count FROM searches")
        ]
    return views, feedback, escalations, searches
