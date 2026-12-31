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


def test_legacy_without_stopwatch(client):
    p = client.post("/patients", json={"label": "Test"}).json()
    for older, duration, _expected in [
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
            is None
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
        "context": dict(
            test="TUG",
            consent=True,
            supervised=True,
            suitable=True,
            confirmed=True,
            standard=True,
            verified=True,
            quality="Visible",
            camera="Side",
            pain="Unknown",
            fatigue="Unknown",
            aid="None",
            footwear="Shoes",
            changes="None",
            seconds=12,
            processing=True,
            retention=True,
        ),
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


def conditions(**kw):
    return dict(
        dict(
            test="TUG",
            consent=True,
            supervised=True,
            suitable=True,
            confirmed=True,
            standard=True,
            verified=True,
            quality="Obscured",
            camera="Side",
            pain="Unknown",
            fatigue="Unknown",
            aid="Cane",
            footwear="Shoes",
            changes="None",
            seconds=12,
            age=72,
        ),
        **kw,
    )


def test_mobility(client):
    p = dict(
        label="SG-test",
        profile=dict(
            height=170,
            weight=68,
            age=72,
            measured_on="2020-01-01",
            assessment_consent=True,
            supervised=True,
            factors=["Prosthetic limb"],
        ),
    )
    for k in ("height", "weight"):
        assert (
            client.post(
                "/patients", json={**p, "profile": {**p["profile"], k: -1}}
            ).status_code
            == 422
        )
    person = client.post("/patients", json=p).json()
    assert person["profile"]["bmi"] == 23.5
    url = "/patients/" + person["id"]

    def save(**kw):
        row = client.post(url + "/observations", json=conditions(**kw)).json()
        path = "/visits/" + row["id"]
        assert not client.get(path).json()["interpretation"]["reference_eligibility"]
        return path, client.patch(
            path, json=dict(notes="Checked", reviewed=True)
        ).json()

    path, row = save(left=23)
    info = row["interpretation"]
    assert info["applicability"] == "INSUFFICIENT_TRACKING"
    assert info["measured_values"] == {"Duration (s)": 12}
    assert "At or above" in info["observations"][-1]
    p["profile"]["age"] = 73
    assert client.patch(url, json=p).status_code == 200
    assert client.get(path).json()["setup"]["snapshot"]["profile"]["age"] == 72
    other, second = save(seconds=11.99)
    assert "Below" in second["interpretation"]["observations"][-1]
    assert (
        second["interpretation"]["previous_visit_comparison"]["metrics"][
            "Duration (s)"
        ]["delta"]
        == -0.01
    )
    assert client.get(other + "/compare/" + row["id"]).status_code == 200
    assert client.post(path + "/withdraw-consent").status_code == 200
    assert client.get(path).status_code == 404
    assert (
        client.get(other).json()["interpretation"]["previous_visit_comparison"] is None
    )
    with pytest.raises(Exception) as err:
        store().get("patients", "someone-else", person["id"])
    assert err.value.status_code == 404


@pytest.mark.parametrize(
    "age,eligible",
    [
        (59, False),
        (60, True),
        (64, True),
        (65, True),
        (94, True),
        (95, False),
        (None, False),
    ],
)
def test_chair(age, eligible):
    from backend.mobility import Context, interpret, snapshot

    def run(**kw):
        c = Context(
            **conditions(
                test="Chair stand", age=age, seconds=None, reps=10, partial=True, **kw
            )
        )
        return interpret(
            dict(
                setup=snapshot({"profile": {"category": "Women"}}, c),
                status="complete",
                reviewed=True,
            )
        )

    assert run()["reference_eligibility"] == eligible
    assert run()["measured_values"]["CDC count"] == 11
    assert run(arms=True)["measured_values"]["CDC count"] == 0
    assert not run(standard=False)["reference_eligibility"]
    assert run(suitable=False)["applicability"] == "DEFERRED"


def test_examples_and_partial_tracking(client):
    before = client.get("/patients").json()
    assert len(client.get("/mobility/examples").json()) == 6
    assert client.get("/patients").json() == before
    p = client.post("/patients", json={"label": "SG-test"}).json()
    visit = client.post(
        "/patients/" + p["id"] + "/observations",
        json=conditions(
            test="Knee bend", quality="Visible", left=60, right=55, left_obscured=True
        ),
    ).json()
    info = client.get("/visits/" + visit["id"]).json()["interpretation"]
    assert info["measured_values"] == {"Duration (s)": 12, "right range (°)": 55}


def test_mobility_quality_and_compatibility():
    from pydantic import ValidationError

    from backend.mobility import Context, compare, interpret, snapshot

    def visit(**kw):
        return dict(
            created_at="2026-01-01",
            setup=snapshot({}, Context(**conditions(**kw))),
            reviewed=True,
            status="complete",
        )

    with pytest.raises(ValidationError):
        visit(pain="11")
    assert interpret(visit(verified=False))["applicability"] == "INSUFFICIENT_TRACKING"
    assert not interpret(visit(age=64))["reference_eligibility"]
    assert not interpret(visit() | {"status": "rejected"})["reference_eligibility"]
    assert not compare(visit(), visit(assistance="Hands-on"))["metrics"]
    assert not compare(visit(), visit(aid="Walker"))["metrics"]
    a = visit(test="Knee bend", left=90, quality="Visible")
    b = visit(test="Knee bend", left=95, quality="Visible", camera="Front")
    assert "left range (°)" not in compare(a, b)["metrics"]
    assert "Duration (s)" in compare(a, b)["metrics"]
    video = visit(quality="Visible")
    video["setup"]["mime"] = "video/mp4"
    video["result"] = {"metrics": {"TUG (s)": 11}}
    info = interpret(video)
    assert info["camera_estimates"]["TUG (s)"] == 11
    assert "At or above" in info["reference_observation"]
    video["setup"]["context"]["quality"] = "Obscured"
    assert not interpret(video)["camera_estimates"]


def test_guided(client, monkeypatch):
    item = dict(
        role="personal",
        label="Self",
        age=28,
        goal="upper",
        factors="none",
        restrictions="none",
        consent=True,
        authorized=True,
        clearance="proceed",
    )
    assert client.post("/guided/plan", json=item).status_code == 403
    assert client.post("/identity", json={"role": "personal"}).is_success

    def recommend(**changes):
        return client.post("/guided/plan", json=item | changes).json()

    assert recommend(avoid=["rightArm"])["state"] == "REQUIRES_CLINICIAN_REVIEW"
    assert recommend(age=2)["state"] == "UNSUPPORTED"
    assert recommend(goal="lower")["state"] == "REQUIRES_SUPERVISION"
    assert recommend(clearance="defer")["steps"] == []
    assert recommend(weight=45)["steps"] == recommend(weight=150)["steps"]
    from uuid import uuid4

    steps = [
        dict(
            task=t,
            outcome="completed",
            attempt=str(uuid4()),
            frames=60,
            valid=59,
            seconds=3,
        )
        for t in recommend()["steps"]
    ]
    body = dict(intake=item, steps=steps, camera="user", confirmed=True)
    assert client.post("/guided", json=body | dict(steps=steps[:1])).status_code == 422
    row = client.post("/guided", json=body).json()
    assert client.post("/guided", json=body).json()["id"] == row["id"]
    assert client.get("/guided/personal").json()[0]["id"] == row["id"]
    assert client.delete("/guided/trainer/" + row["id"]).status_code == 403
    assert client.delete("/guided/personal/" + row["id"]).is_success
    assert not client.get("/guided/personal").json()
    p = client.post("/patients", json={"label": "Demo"}).json()
    body["intake"].update(role="clinical", patient=p["id"])
    assert (
        client.post("/guided", json=body).json()["setup"]["guided"]["intake"]["label"]
        == "Demo"
    )

    from postgrest.exceptions import APIError

    db = store()
    original = db.rows

    def legacy_rows(table, owner, **filters):
        if table == "assessments" and "guided_key" in filters:
            raise APIError(
                dict(
                    code="42703", message="column assessments.guided_key does not exist"
                )
            )
        return original(table, owner, **filters)

    body["steps"][0]["attempt"] = str(uuid4())
    with monkeypatch.context() as patch:
        patch.setattr(db, "rows", legacy_rows)
        saved = client.post("/guided", json=body).json()
        assert "guided_key" not in saved
        assert client.post("/guided", json=body).json()["id"] == saved["id"]
        assert sum(v["id"] == saved["id"] for v in client.get("/visits").json()) == 1
    assert client.post("/guided", json=body).json()["id"] == saved["id"]


def test_pairing(client):
    link = client.post("/camera/start").json()
    data = dict(id=link["id"], action="claim", secret=link["secret"])
    guest = "/camera/guest"
    assert client.post(guest, json=data | dict(secret="invalid")).status_code == 410
    token = client.post(guest, json=data).json()["secret"]
    assert client.post(guest, json=data).status_code == 410
    data.update(secret=token, action="approve", sdp="test")
    assert client.post(guest, json=data).status_code == 410
    assert client.post("/camera/host", json=data).is_success
    assert client.post(guest, json=data | dict(action="status")).json()["sdp"] == "test"
    assert client.post(guest, json=data | dict(action="close")).is_success
    assert client.post(guest, json=data | dict(action="status")).status_code == 410


def test_live_snapshot_and_limits(client):
    patient = client.post("/patients", json={"label": "DEMO"}).json()
    person = dict(
        patient=patient["id"],
        label="DEMO",
        age=72,
        support="cleared",
        operator="Test",
        profession="Physiotherapist",
        organization="",
        consultant="",
        license="",
        goal="Standing",
        limits="None",
        plan="Mobility review",
        consent=True,
    )
    trial = dict(
        mode="Mobility review",
        task="bend",
        date="2026-11-10T10:00:00Z",
        seconds=10,
        target=3,
        issue="",
        hits=[3, 7],
        range=[98, 175],
        trace=[[0, 175], [2, 98], [3, 175]],
    )
    notes = dict(
        distance=8,
        duration=10,
        steps=14,
        walking="",
        posture="",
        symptoms="",
        next="",
        notes="Example",
    )
    payload = dict(
        version="live-1",
        session="10900000-0000-4000-8000-000000000001",
        person=person,
        trials=[trial],
        notes=notes,
    )

    def send(**changes):
        return client.post("/live-reports", json=payload | changes)

    for invalid in (
        {"age": 17},
        {"support": "seated"},
        {"support": "adult"},
        {"consent": False},
        {"plan": "Seated review"},
        {"label": "Wrong"},
        {"operator": ""},
    ):
        assert send(person=person | invalid).status_code in (409, 422)
    assert send(person=person | {"patient": payload["session"]}).status_code == 404
    assert send(notes=notes | {"duration": None}).status_code == 422
    assert send(trials=[trial | {"issue": "Stopped early"}]).status_code == 422
    assert (
        send(
            trials=[trial | {"review": dict(count=4, age=72, group="Men", cutoff=12)}]
        ).status_code
        == 422
    )
    saved = send().json()
    assert not saved["reviewed"]
    assert send().json()["id"] == saved["id"]
    assert send(notes=notes | {"notes": "Changed"}).status_code == 409
    listing = client.get("/visits").json()
    assert len(listing) == 1 and "result" not in listing[0]
    assert listing[0]["interpretation"] is None
    path = "/visits/" + saved["id"]
    store().save("patients", "demo", {"label": "Renamed"}, patient["id"])
    detail = client.get(path).json()
    assert detail["result"]["live"]["person"] == person
    assert detail["result"]["live"]["notes"] == notes | {"exampleWalk": False}
    assert "screen" not in detail


def test_summary(client, monkeypatch):
    body = {
        "current": {"total": 5, "correct": 3, "missing": 1},
        "previous": {"total": 4, "correct": 2, "missing": 0},
    }
    monkeypatch.delenv("STRIDEGUARD_RESEARCH_SUMMARY", raising=False)
    assert client.post("/research/summary", json=body).status_code == 404
    monkeypatch.setenv("STRIDEGUARD_RESEARCH_SUMMARY", "true")
    assert (
        client.post(
            "/research/summary", json={**body, "patient": "fictional"}
        ).status_code
        == 422
    )
    assert (
        client.post(
            "/research/summary", json={"current": dict(body["current"], missing=3)}
        ).status_code
        == 422
    )
    pytest.importorskip("langgraph.graph")
    r = client.post("/research/summary", json=body)
    assert r.status_code == 200, r.text
    assert "no-store" in r.headers["cache-control"]
    facts = r.json()["observations"]
    assert [f["value"] for f in facts] == [80, 60, 10]
    assert all(f["sources"] for f in facts)


def test_local_concurrent_records(client):
    """Exercise a bounded read/write workload against the temporary demo store."""
    from concurrent.futures import ThreadPoolExecutor
    from statistics import median

    def send(method, path, **kwargs):
        start = time.perf_counter()
        result = client.request(method, path, **kwargs)
        elapsed = 1000 * (time.perf_counter() - start)
        assert result.status_code == 200
        assert "no-store" in result.headers["cache-control"]
        return result.json(), elapsed

    def register(i):
        return send("POST", "/patients", json={"label": f"Demo-{i}"})

    start = time.perf_counter()
    with ThreadPoolExecutor(max_workers=4) as pool:
        created = list(pool.map(register, range(16)))
        paths = ["/patients/" + row["id"] for row, _ in created]
        assert len(set(paths)) == 16

        def mixed(i):
            path = paths[i % 16]
            if i < 16:
                return send("PATCH", path, json={"label": f"Updated-{i}"})
            return send("GET", path)

        changes = list(pool.map(mixed, range(96)))
        store.cache_clear()
        final = list(pool.map(lambda path: send("GET", path), paths))
    duration = time.perf_counter() - start
    assert [row["label"] for row, _ in final] == [f"Updated-{i}" for i in range(16)]
    times = sorted(ms for _, ms in created + changes + final)
    print(
        f"{len(times)} requests, p50 {median(times):.2f} ms, p95 {times[121]:.2f} ms, {len(times) / duration:.1f} req/s"
    )


def test_mobile_pair_expiry_restart_and_owner(client, monkeypatch):
    from backend import pairing
    from backend.main import identity

    now = int(time.time())
    monkeypatch.setattr(pairing, "time", type("Clock", (), {"time": lambda: now}))
    first = client.post("/camera/start").json()
    signal = dict(id=first["id"], secret=first["secret"], action="status")
    app.dependency_overrides[identity] = lambda: "another-user"
    try:
        assert client.post("/camera/host", json=signal).status_code == 410
    finally:
        del app.dependency_overrides[identity]
    store.cache_clear()
    assert client.post("/camera/host", json=signal).status_code == 200
    now += 120
    assert (
        client.post("/camera/guest", json=signal | {"action": "claim"}).status_code
        == 410
    )
    next_link = client.post("/camera/start").json()
    assert [r["id"] for r in store().rows("camera_links", "demo")] == [next_link["id"]]
    signal.update(id=next_link["id"], secret=next_link["secret"], action="claim")
    guest = client.post("/camera/guest", json=signal).json()
    signal.update(action="approve", sdp="fictional-offer")
    assert client.post("/camera/host", json=signal).is_success
    assert client.post("/camera/host", json=signal).status_code == 410
    signal.update(action="answer", secret=guest["secret"], sdp="fictional-answer")
    assert client.post("/camera/guest", json=signal).is_success
    assert client.post("/camera/guest", json=signal).status_code == 410
    now += 1800
    assert (
        client.post("/camera/guest", json=signal | {"action": "status"}).status_code
        == 410
    )
