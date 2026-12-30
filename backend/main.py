import os
from functools import lru_cache
from tempfile import NamedTemporaryFile
from threading import Lock
from typing import Literal
from uuid import UUID

from fastapi import (
    BackgroundTasks,
    Depends,
    FastAPI,
    Form,
    Header,
    HTTPException,
    Request,
    Response,
    UploadFile,
)
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, ValidationError

# FastAPI runs from the service directory on Vercel.
if __name__ == "main":
    import sys
    from pathlib import Path

    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from backend.coach import Question, choose_tool
from backend.store import Store
from backend.vision.pose import run

app = FastAPI(title="StrideGuard")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[os.getenv("WEB_ORIGIN", "http://localhost:3000")],
    allow_methods=["GET", "POST", "PATCH", "DELETE"],
    allow_headers=["Authorization", "Content-Type"],
)
store = lru_cache(maxsize=1)(Store)
lock = Lock()


@app.middleware("http")
async def private(request, call_next):
    response = await call_next(request)
    response.headers["Cache-Control"] = "private, no-store"
    response.headers["X-Robots-Tag"] = "noindex, nofollow"
    response.headers["X-Content-Type-Options"] = "nosniff"
    return response


def auth(request: Request, authorization: str = Header("")):
    if os.getenv("VERCEL") and not (
        os.getenv("SUPABASE_URL") and os.getenv("SUPABASE_SERVICE_ROLE_KEY")
    ):
        raise HTTPException(503, "Hosted storage unavailable")
    db = store()
    if db.local:
        if request.url.hostname not in {
            "localhost",
            "127.0.0.1",
            "::1",
        } or request.headers.get("origin") not in {
            None,
            "http://localhost:3000",
            "http://127.0.0.1:3000",
        }:
            raise HTTPException(403, "Local demo only")
        return "demo"
    if authorization.startswith("Bearer "):
        try:
            return db.db.auth.get_user(authorization[7:]).user.id
        except Exception:
            pass
    raise HTTPException(401, "Sign in again")


class Patient(BaseModel):
    label: str = Field(min_length=1, max_length=80, pattern=r"\S")
    history: str = Field(default="", max_length=4000)


class Setup(BaseModel):
    consent: Literal[True]
    supervised: Literal[True]
    measured: Literal[True]
    older: bool
    chair: float = Field(ge=0, le=1)
    line: float = Field(ge=0, le=1)
    cue: float = Field(ge=0.4, lt=90)


class Review(BaseModel):
    notes: str = Field(max_length=5000)
    reviewed: bool


@app.get("/patients")
def patients(owner=Depends(auth)):
    return store().rows("patients", owner)


@app.post("/patients")
def register(patient: Patient, owner=Depends(auth)):
    return store().save("patients", owner, patient.model_dump())


@app.get("/visits")
def visits(owner=Depends(auth)):
    rows = store().rows("assessments", owner)
    for row in rows:
        if "result" in row:
            row["metrics"] = (row.pop("result") or {}).get("metrics")
    return rows


def process(owner, id, setup):
    db = store()
    with lock:
        db.save("assessments", owner, {"status": "processing"}, id)
        try:
            with NamedTemporaryFile() as f:
                f.write(db.video(owner, id))
                f.flush()
                result = run(f.name, setup)
            state = "rejected" if "reason" in result else "complete"
            db.save("assessments", owner, {"result": result, "status": state}, id)
        except Exception:
            db.save(
                "assessments",
                owner,
                {
                    "status": "failed",
                    "result": {
                        "reason": "Processing failed. Verify model installation and video encoding."
                    },
                },
                id,
            )


@app.post("/patients/{patient}/visits", status_code=202)
def upload(
    patient: UUID,
    file: UploadFile,
    tasks: BackgroundTasks,
    setup: str = Form(),
    owner=Depends(auth),
):
    db = store()
    db.get("patients", owner, str(patient))
    try:
        config = Setup.model_validate_json(setup)
    except ValidationError:
        raise HTTPException(422, "Check consent, supervision, distance and cue")
    if abs(config.chair - config.line) < 0.3:
        raise HTTPException(422, "Path must span at least 30% of image width")
    if file.content_type not in ["video/mp4", "video/webm", "video/quicktime"]:
        raise HTTPException(415, "Use MP4, MOV or WebM")
    data = file.file.read(104857601)
    if len(data) > 104857600:
        raise HTTPException(413, "Maximum 100 MiB")
    if not (data[4:8] == b"ftyp" or data.startswith(bytes.fromhex("1a45dfa3"))):
        raise HTTPException(415, "Invalid video container")
    settings = {**config.model_dump(), "mime": file.content_type}
    row = db.save(
        "assessments",
        owner,
        {
            "patient": str(patient),
            "setup": settings,
            "status": "queued",
            "reviewed": False,
        },
    )
    try:
        db.video(owner, row["id"], "write", data)
    except Exception:
        db.remove("assessments", owner, row["id"])
        raise HTTPException(503, "Private storage unavailable")
    tasks.add_task(process, owner, row["id"], settings)
    return row


@app.get("/visits/{id}")
def detail(id: UUID, owner=Depends(auth)):
    visit = store().get("assessments", owner, str(id))
    if visit["status"] == "complete" and visit["reviewed"] and visit["setup"]["older"]:
        events = visit["result"]["events"]
        visit["screen"] = events["Seated again"] - events["Seated"] >= 12
    return visit


@app.get("/visits/{id}/video")
def video(id: UUID, owner=Depends(auth)):
    row = store().get("assessments", owner, str(id))
    return Response(store().video(owner, str(id)), media_type=row["setup"]["mime"])


@app.patch("/visits/{id}")
def review(id: UUID, body: Review, owner=Depends(auth)):
    if detail(id, owner)["status"] != "complete" and body.reviewed:
        raise HTTPException(409, "Cannot validate an incomplete assessment")
    store().save("assessments", owner, body.model_dump(), str(id))
    return detail(id, owner)


@app.delete("/patients/{patient}")
def erase(patient: UUID, owner=Depends(auth)):
    db = store()
    db.get("patients", owner, str(patient))
    records = db.rows("assessments", owner, patient=str(patient))
    if any(r["status"] in ("queued", "processing") for r in records):
        raise HTTPException(409, "Wait for processing")
    for row in records:
        db.video(owner, row["id"], "delete")
        db.remove("assessments", owner, row["id"])
    db.remove("patients", owner, str(patient))
    return {"deleted": True}


@app.post("/coach")
def coach(body: Question, owner=Depends(auth)):
    if not store().local:
        raise HTTPException(404, "Local assistant only")
    return choose_tool(body.question)
