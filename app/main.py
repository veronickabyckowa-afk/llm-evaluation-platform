import csv
import io
import json
import os
import sqlite3
from collections import defaultdict, Counter
from contextlib import contextmanager, asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Annotated, Literal

from fastapi import FastAPI, Query
from fastapi.responses import FileResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field, StringConstraints, model_validator

STATIC = Path(__file__).parent / "static"
Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=20000)]
Label = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]
Score = Annotated[int, Field(ge=1, le=5, strict=True)]


class Evaluation(BaseModel):
    prompt: Text
    model_a: Label
    model_b: Label
    answer_a: Text
    answer_b: Text
    criteria: Annotated[list[Label], Field(min_length=1, max_length=10)]
    scores_a: dict[str, Score]
    scores_b: dict[str, Score]
    preference: Literal["A", "B", "tie", "neither"]
    notes: Annotated[str, Field(max_length=4000)] = ""

    @model_validator(mode="after")
    def check_rubric(self):
        keys = set(self.criteria)
        if len(keys) != len(self.criteria):
            raise ValueError("Criteria must be unique")
        if keys != set(self.scores_a) or keys != set(self.scores_b):
            raise ValueError("Both score maps must exactly match the rubric")
        return self


@contextmanager
def database():
    path = Path(os.getenv("EVAL_DB", "data/evaluations.sqlite3"))
    path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(path)
    conn.row_factory = sqlite3.Row
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()


def initialize():
    with database() as conn:
        conn.execute("""CREATE TABLE IF NOT EXISTS evaluations (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            created_at TEXT NOT NULL,
            payload TEXT NOT NULL
        )""")


@asynccontextmanager
async def lifespan(app):
    initialize()
    yield


app = FastAPI(title="LLM Evaluation Platform", version="0.1.0", lifespan=lifespan)
app.mount("/static", StaticFiles(directory=STATIC), name="static")


@app.get("/", include_in_schema=False)
def home():
    return FileResponse(STATIC / "index.html")


@app.post("/api/evaluations", status_code=201)
def create_evaluation(item: Evaluation):
    timestamp = datetime.now(timezone.utc).isoformat()
    with database() as conn:
        cursor = conn.execute(
            "INSERT INTO evaluations (created_at, payload) VALUES (?, ?)",
            (timestamp, item.model_dump_json()),
        )
        return {"id": cursor.lastrowid, "created_at": timestamp, **item.model_dump()}


def load_evaluations():
    with database() as conn:
        rows = conn.execute("SELECT * FROM evaluations ORDER BY id DESC").fetchall()
    return [{"id": row["id"], "created_at": row["created_at"], **json.loads(row["payload"])} for row in rows]


@app.get("/api/evaluations")
def list_evaluations():
    return load_evaluations()


@app.get("/api/stats")
def stats():
    rows = load_evaluations()
    scores = defaultdict(list)
    wins = Counter()
    preferences = Counter()
    for row in rows:
        preferences[row["preference"]] += 1
        for side in ("a", "b"):
            scores[row[f"model_{side}"]].extend(row[f"scores_{side}"].values())
        if row["preference"] in ("A", "B"):
            wins[row[f"model_{row['preference'].lower()}"]] += 1
    return {
        "total": len(rows),
        "preferences": dict(preferences),
        "models": [
            {"name": name, "mean_score": round(sum(values) / len(values), 2),
             "score_count": len(values), "wins": wins[name]}
            for name, values in sorted(scores.items())
        ],
    }


def safe_cell(value):
    # Prevent spreadsheet formula interpretation of user-controlled text.
    if isinstance(value, str) and value.lstrip().startswith(("=", "+", "-", "@")):
        return "'" + value
    return value


@app.get("/api/export")
def export(format: Literal["csv", "json"] = Query("json")):
    rows = load_evaluations()
    if format == "json":
        return Response(json.dumps(rows, ensure_ascii=False, indent=2),
                        media_type="application/json",
                        headers={"Content-Disposition": 'attachment; filename="evaluations.json"'})
    output = io.StringIO(newline="")
    fields = ["id", "created_at", "prompt", "model_a", "model_b", "answer_a",
              "answer_b", "criteria", "scores_a", "scores_b", "preference", "notes"]
    writer = csv.DictWriter(output, fieldnames=fields)
    writer.writeheader()
    for row in rows:
        writer.writerow({key: safe_cell(json.dumps(value, ensure_ascii=False)
                         if isinstance(value, (list, dict)) else value)
                         for key, value in row.items()})
    return Response(output.getvalue(), media_type="text/csv",
                    headers={"Content-Disposition": 'attachment; filename="evaluations.csv"'})
