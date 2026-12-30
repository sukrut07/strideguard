import json
import time
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from backend.main import app, store


@pytest.fixture
def client(monkeypatch, tmp_path):
    monkeypatch.delenv("SUPABASE_URL", raising=False)
    monkeypatch.delenv("SUPABASE_SERVICE_ROLE_KEY", raising=False)
    monkeypatch.setenv("STRIDEGUARD_ENV", "development")
    monkeypatch.setenv("STRIDEGUARD_DEMO_MODE", "true")
    monkeypatch.setenv("STRIDEGUARD_LOCAL_DIR", str(tmp_path))
    store.cache_clear()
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


def _wait_visit(client, visit_path: str, timeout: float = 15.0) -> dict:
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        data = client.get(visit_path).json()
        if data["status"] not in {"queued", "processing"}:
            return data
        time.sleep(0.1)
    raise AssertionError(f"Visit {visit_path} remained pending")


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
    raw_bytes = Path("data/pose_squats.mp4").read_bytes()
    files = {"file": ("clip.mp4", raw_bytes, "video/mp4")}
    config = {
        "measured": True,
        "older": True,
        "supervised": True,
        "consent": False,
        "cue": 1,
        "chair": 0.1,
        "line": 0.9,
    }

    def submit(headers=None):
        return client.post(
            path + "/visits",
            files=files,
            data={"setup": json.dumps(config)},
            headers=headers or {},
        )

    assert submit().status_code == 422
    config["consent"] = True
    resp = submit(headers={"Idempotency-Key": "upload-1"})
    assert resp.status_code == 202
    created = resp.json()
    # Duplicate request with same Idempotency-Key returns existing visit without creating a second one.
    dup = submit(headers={"Idempotency-Key": "upload-1"})
    assert dup.status_code == 200
    assert dup.json()["id"] == created["id"]

    visit = "/visits/" + created["id"]
    final = _wait_visit(client, visit)
    assert final["status"] == "rejected"
    assert final.get("playback_token")

    # Video range streaming + full download
    full = client.get(visit + "/video")
    assert full.status_code == 200
    assert full.headers["accept-ranges"] == "bytes"
    assert full.content == raw_bytes

    part = client.get(visit + "/video", headers={"Range": "bytes=0-1023"})
    assert part.status_code == 206
    assert part.headers["content-range"] == f"bytes 0-1023/{len(raw_bytes)}"
    assert part.content == raw_bytes[:1024]

    # Signed playback token access works and invalid token is rejected
    tok_resp = client.get(visit + f"/video?play={final['playback_token']}")
    assert tok_resp.status_code == 200
    assert client.get(visit + "/video?play=invalid.sig").status_code == 401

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
    res = client.request("POST", "/coach", json={"question": "Show knee angles"}).json()
    assert res["tool"] == "angles"
    assert res["source"] == "local-llm"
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
    data = client.post("/coach", json={"question": question}).json()
    assert data["tool"] == expected
    assert data["source"] == "deterministic-rule"
