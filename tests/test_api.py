import pytest
from fastapi.testclient import TestClient
from app.main import app


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("EVAL_DB", str(tmp_path / "test.sqlite3"))
    with TestClient(app) as c:
        yield c


def example():
    return dict(prompt="Explain gravity", model_a="A", model_b="B",
                answer_a="An attraction between masses", answer_b="Magic",
                criteria=["Accuracy"], scores_a={"Accuracy": 5},
                scores_b={"Accuracy": 1}, preference="A", notes="A is more accurate")


def test_create_stats_export(client):
    assert client.get("/api/stats").json()["total"] == 0
    response = client.post("/api/evaluations", json=example())
    assert response.status_code == 201
    assert client.get("/api/evaluations").json()[0]["id"] == response.json()["id"]
    stats = client.get("/api/stats").json()
    assert stats["total"] == 1
    assert stats["models"][0]["mean_score"] == 5
    assert stats["models"][0]["wins"] == 1
    assert client.get("/api/export?format=json").json()[0]["prompt"] == "Explain gravity"
    assert "Accuracy" in client.get("/api/export?format=csv").text


@pytest.mark.parametrize("scores", [{"Accuracy": 6}, {"Wrong": 3}, {"Accuracy": True}])
def test_invalid_scores(client, scores):
    payload = example()
    payload["scores_a"] = scores
    assert client.post("/api/evaluations", json=payload).status_code == 422


def test_csv_injection(client):
    payload = example()
    payload["notes"] = "=1+1"
    assert client.post("/api/evaluations", json=payload).status_code == 201
    assert "'=1+1" in client.get("/api/export?format=csv").text


def test_ui(client):
    assert client.get("/").status_code == 200
    assert client.get("/static/app.js").status_code == 200
