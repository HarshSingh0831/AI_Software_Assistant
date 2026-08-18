import sqlite3
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path

DATA_DIR = Path(__file__).resolve().parents[2] / "data"
DATABASE_PATH = DATA_DIR / "aether.db"

SCHEMA = """
CREATE TABLE IF NOT EXISTS user_profile (
    session_id TEXT PRIMARY KEY,
    skill_level TEXT NOT NULL DEFAULT 'beginner',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS recommendations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id TEXT NOT NULL,
    recommendation_id TEXT NOT NULL,
    recommendation_type TEXT NOT NULL,
    title TEXT NOT NULL,
    summary TEXT NOT NULL,
    status TEXT NOT NULL,
    topic TEXT,
    estimated_actions_saved INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS tutorial_progress (
    session_id TEXT NOT NULL,
    tutorial_id TEXT NOT NULL,
    current_step INTEGER NOT NULL DEFAULT 0,
    completed INTEGER NOT NULL DEFAULT 0,
    quiz_score REAL,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (session_id, tutorial_id)
);
CREATE TABLE IF NOT EXISTS interaction_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id TEXT NOT NULL,
    event_type TEXT NOT NULL,
    topic TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS indexed_files (
    workspace_id TEXT NOT NULL,
    file_path TEXT NOT NULL,
    language TEXT NOT NULL,
    content_hash TEXT NOT NULL,
    document_version INTEGER NOT NULL DEFAULT 0,
    indexed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (workspace_id, file_path)
);
CREATE TABLE IF NOT EXISTS program_symbols (
    workspace_id TEXT NOT NULL,
    file_path TEXT NOT NULL,
    name TEXT NOT NULL,
    kind TEXT NOT NULL,
    line INTEGER NOT NULL,
    inferred_type TEXT NOT NULL,
    static_value TEXT,
    value_known INTEGER NOT NULL,
    definitions_json TEXT NOT NULL,
    references_json TEXT NOT NULL,
    assignment_history_json TEXT NOT NULL,
    business_meaning TEXT,
    PRIMARY KEY (workspace_id, file_path, name, line)
);
CREATE INDEX IF NOT EXISTS idx_program_symbols_name
ON program_symbols (workspace_id, name);
CREATE TABLE IF NOT EXISTS program_relationships (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    workspace_id TEXT NOT NULL,
    file_path TEXT NOT NULL,
    kind TEXT NOT NULL,
    source TEXT NOT NULL,
    target TEXT NOT NULL,
    line INTEGER
);
CREATE INDEX IF NOT EXISTS idx_program_relationships_target
ON program_relationships (workspace_id, target);
CREATE TABLE IF NOT EXISTS program_evidence (
    evidence_id TEXT NOT NULL,
    workspace_id TEXT NOT NULL,
    file_path TEXT NOT NULL,
    category TEXT NOT NULL,
    source TEXT NOT NULL,
    claim TEXT NOT NULL,
    value_json TEXT,
    value_type TEXT NOT NULL,
    line INTEGER,
    confidence REAL NOT NULL,
    authority INTEGER NOT NULL,
    sensitivity TEXT NOT NULL,
    created_at TEXT NOT NULL,
    expires_at TEXT,
    valid INTEGER NOT NULL DEFAULT 1,
    PRIMARY KEY (workspace_id, file_path, evidence_id)
);
CREATE INDEX IF NOT EXISTS idx_program_evidence_file
ON program_evidence (workspace_id, file_path, valid);
CREATE TABLE IF NOT EXISTS project_documentation (
    document_id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL, file_path TEXT NOT NULL,
    title TEXT NOT NULL, passage TEXT NOT NULL, source_url TEXT, source_version TEXT,
    content_hash TEXT NOT NULL, retrieved_at TEXT NOT NULL, valid INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS idx_project_documentation_workspace
ON project_documentation (workspace_id, file_path, valid);
CREATE TABLE IF NOT EXISTS business_configuration (
    workspace_id TEXT PRIMARY KEY,
    file_path TEXT NOT NULL,
    content_hash TEXT NOT NULL,
    configuration_json TEXT NOT NULL,
    validation_errors_json TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
"""


def initialize_database(path: Path = DATABASE_PATH) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with sqlite3.connect(path) as connection:
        connection.executescript(SCHEMA)


@contextmanager
def connect(path: Path = DATABASE_PATH) -> Iterator[sqlite3.Connection]:
    initialize_database(path)
    connection = sqlite3.connect(path)
    connection.row_factory = sqlite3.Row
    try:
        yield connection
        connection.commit()
    finally:
        connection.close()
