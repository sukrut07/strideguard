import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from backend.main import app, store


@pytest.fixture
def client(monkeypatch, tmp_path):
    monkeypatch.delenv("SUPABASE_URL", raising=False)
    monkeypatch.delenv("SUPABASE_SERVICE_ROLE_KEY", raising=False)
    store.cache_clear()
    store().root = tmp_path
    with TestClient(app, base_url="http://localhost:8000") as c:
        assert c.get("/patients").status_code == 200
        assert (
            c.get(
                "/patients", headers={"origin": "https://unrelated.example"}
            ).status_code
            == 403
        )
        yield c
    store.cache_clear()


def test_threshold(client):
    p = client.post("/patients", json={"label": "Test"}).json()
    for older, duration, expected in [
        (True, 12, True),
        (True, 11.99, False),
        (False, 15, None),
    ]:
        row = store().save(
            "assessments",
            "demo",
            {
                "patient": p["id"],
                "status": "complete",
                "reviewed": False,
                "setup": {"older": older},
                "result": {"events": {"Seated": 1, "Seated again": duration + 1}},
            },
        )
        path = "/visits/" + row["id"]
        assert "screen" not in client.get(path).json()
        assert (
            client.patch(path, json={"notes": "Test", "reviewed": True})
            .json()
            .get("screen")
            == expected
        )


@pytest.mark.skipif(
    not Path("data/pose_squats.mp4").exists(), reason="Run research assets first"
)
def test_upload(client):
    p = client.post("/patients", json={"label": "Test"}).json()
    path = "/patients/" + p["id"]
    files = {
        "file": ("clip.mp4", Path("data/pose_squats.mp4").read_bytes(), "video/mp4")
    }
    config = {
        "measured": True,
        "older": True,
        "supervised": True,
        "consent": False,
        "cue": 1,
        "chair": 0.1,
        "line": 0.9,
    }

    def submit():
        return client.post(
            path + "/visits", files=files, data={"setup": json.dumps(config)}
        )

    assert submit().status_code == 422
    config["consent"] = True
    visit = "/visits/" + submit().json()["id"]
    assert client.get(visit).json()["status"] == "rejected"
    assert client.get(visit + "/video").content == files["file"][1]
    assert client.patch(visit, json={"notes": "", "reviewed": True}).status_code == 409
    assert client.delete(path).is_success
    assert client.get(visit).status_code == 404


def test_coach(client, monkeypatch):
    import httpx

    def respond(self, url, **kwargs):
        return httpx.Response(
            200,
            request=httpx.Request("POST", url),
            json={"message": {"content": json.dumps({"tool": "angles"})}},
        )

    monkeypatch.setattr(httpx.Client, "post", respond)
    # Use request() so the test client still dispatches through FastAPI.
    assert (
        client.request("POST", "/coach", json={"question": "Show knee angles"}).json()[
            "tool"
        ]
        == "angles"
    )
    assert client.request("POST", "/coach", json={"question": ""}).status_code == 422


@pytest.mark.parametrize(
    ("question", "expected"),
    [
        ("Am I at risk of falling?", "unsupported"),
        ("Is video saved?", "privacy"),
        ("How do I start TUG?", "protocol"),
        ("Why is nobody detected?", "framing"),
    ],
)
def test_coach_rules(client, question, expected):
    assert client.post("/coach", json={"question": question}).json()["tool"] == expected
