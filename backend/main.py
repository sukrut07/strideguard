import hashlib
import hmac
import importlib.util
import json
import logging
import os
import secrets
import sys
import time
import types
from contextlib import asynccontextmanager
from datetime import UTC, date, datetime, timedelta
from functools import lru_cache
from pathlib import Path
from tempfile import NamedTemporaryFile
from typing import Literal
from uuid import UUID, uuid4

import av
from fastapi import (
    Depends,
    FastAPI,
    Form,
    Header,
    HTTPException,
    Query,
    Request,
    Response,
    UploadFile,
)
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, StreamingResponse
from postgrest.exceptions import APIError
from pydantic import BaseModel, Field, ValidationError

# Allow Vercel / standalone execution inside backend/ (`entrypoint: main:app`)
if importlib.util.find_spec("backend") is None:
    _backend_pkg = types.ModuleType("backend")
    _backend_pkg.__path__ = [str(Path(__file__).resolve().parent)]
    sys.modules.setdefault("backend", _backend_pkg)

from backend.coach import Question, choose_tool  # noqa: E402
from backend.jobs import JobManager  # noqa: E402
from backend.live_reports import LiveReport, save_live  # noqa: E402
from backend.mobility import Context, Profile, compare, interpret, snapshot  # noqa: E402
from backend.store import TRUTHY, Store  # noqa: E402
from backend.vision.pose import ensure_model  # noqa: E402

MAX_UPLOAD_BYTES = 104_857_600  # 100 MiB
CHUNK_BYTES = 262_144
PLAYBACK_TTL_SECONDS = 600
_PROCESS_SECRET = secrets.token_bytes(32)
_FORBIDDEN_BRANDS = {
    b"M4A ",
    b"M4B ",
    b"M4P ",
    b"heic",
    b"heix",
    b"mif1",
    b"msf1",
    b"avif",
}
_LOCAL_ORIGINS = {
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://[::1]:3000",
}

logging.basicConfig(level=os.getenv("LOG_LEVEL", "INFO"), format="%(message)s")
logger = logging.getLogger("strideguard.api")

store = lru_cache(maxsize=1)(Store)
job_manager = JobManager(store)


def _hosted_mode() -> bool:
    return bool(
        os.getenv("SUPABASE_URL", "").strip()
        or os.getenv("SUPABASE_SERVICE_ROLE_KEY", "").strip()
    )


def _enable_openapi() -> bool:
    if os.getenv("ENABLE_OPENAPI", "").strip().lower() in TRUTHY:
        return True
    return not _hosted_mode()


def _media_secret() -> bytes:
    configured = os.getenv("MEDIA_TOKEN_SECRET", "").strip()
    return configured.encode("utf-8") if configured else _PROCESS_SECRET


def make_playback_token(
    owner: str, visit_id: str, ttl: int = PLAYBACK_TTL_SECONDS
) -> str:
    exp = int(time.time()) + ttl
    msg = f"{owner}:{visit_id}:{exp}"
    sig = hmac.new(_media_secret(), msg.encode("utf-8"), hashlib.sha256).hexdigest()
    return f"{exp}.{sig}"


def verify_playback_token(owner: str, visit_id: str, token: str) -> bool:
    try:
        exp_str, sig = token.split(".", 1)
        exp = int(exp_str)
    except ValueError:
        return False
    if exp < int(time.time()):
        return False
    expected = hmac.new(
        _media_secret(), f"{owner}:{visit_id}:{exp}".encode(), hashlib.sha256
    ).hexdigest()
    return hmac.compare_digest(sig, expected)


def _allowed_cors_origins() -> list[str]:
    raw = os.getenv("WEB_ORIGIN", "http://localhost:3000")
    origins = [o.strip().rstrip("/") for o in raw.split(",") if o.strip()] or [
        "http://localhost:3000"
    ]
    if not _hosted_mode():
        for origin in sorted(_LOCAL_ORIGINS):
            if origin not in origins:
                origins.append(origin)
    return origins


@asynccontextmanager
async def lifespan(_app: FastAPI):
    # On Vercel serverless functions, background daemon threads freeze after HTTP return;
    # queued visits run via idempotent POST /visits/{id}/process instead.
    job_manager.start(dispatch=not bool(os.getenv("VERCEL")))
    try:
        yield
    finally:
        job_manager.stop()


openapi_enabled = _enable_openapi()
app = FastAPI(
    title="StrideGuard",
    lifespan=lifespan,
    openapi_url="/openapi.json" if openapi_enabled else None,
    docs_url="/docs" if openapi_enabled else None,
    redoc_url="/redoc" if openapi_enabled else None,
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=_allowed_cors_origins(),
    allow_methods=["GET", "POST", "PATCH", "DELETE"],
    allow_headers=[
        "Authorization",
        "Content-Type",
        "Idempotency-Key",
        "Range",
        "X-Request-Id",
        "X-Confirm-Delete",
    ],
    expose_headers=[
        "Accept-Ranges",
        "Content-Range",
        "Content-Length",
        "X-Total-Count",
        "X-Request-Id",
    ],
)


def _apply_security_headers(response: Response, request_id: str) -> Response:
    response.headers["Cache-Control"] = "private, no-store"
    response.headers["X-Robots-Tag"] = "noindex, nofollow"
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    response.headers["X-Request-Id"] = request_id
    if _hosted_mode():
        response.headers["Strict-Transport-Security"] = (
            "max-age=31536000; includeSubDomains"
        )
    return response


_SCHEMA_005_TOKENS = (
    "workspace_roles",
    "movement_logs",
    "camera_links",
    "report_grants",
    "guided_key",
    "diagnosis",
    "follow_up",
    "revisions",
)


@app.exception_handler(APIError)
async def _postgrest_error_handler(_request: Request, exc: APIError):
    msg = str(getattr(exc, "message", "") or exc)
    if getattr(exc, "code", None) in {"PGRST204", "PGRST205"} and any(
        tok in msg for tok in _SCHEMA_005_TOKENS
    ):
        return JSONResponse(
            {"detail": "Database migration 005_guided.sql required on this deployment."},
            status_code=503,
        )
    raise exc


@app.middleware("http")
async def security_and_logging(request: Request, call_next):
    req_id = uuid4().hex[:12]
    started = time.perf_counter()
    try:
        response = await call_next(request)
    except Exception as exc:
        duration_ms = round((time.perf_counter() - started) * 1000, 1)
        logger.error(
            json.dumps(
                {
                    "event": "unhandled_error",
                    "request_id": req_id,
                    "method": request.method,
                    "path": getattr(request.scope.get("route"), "path", "unmatched"),
                    "error": type(exc).__name__,
                    "duration_ms": duration_ms,
                }
            )
        )
        response = JSONResponse({"detail": "Internal server error"}, status_code=500)
    duration_ms = round((time.perf_counter() - started) * 1000, 1)
    logger.info(
        json.dumps(
            {
                "event": "http_request",
                "request_id": req_id,
                "method": request.method,
                "path": getattr(request.scope.get("route"), "path", "unmatched"),
                "status": response.status_code,
                "duration_ms": duration_ms,
            }
        )
    )
    return _apply_security_headers(response, req_id)


def _get_store() -> Store:
    try:
        return store()
    except RuntimeError as exc:
        raise HTTPException(503, str(exc)) from exc


def _check_local_boundary(request: Request) -> None:
    client_host = request.client.host if request.client else ""
    allowed_clients = {"127.0.0.1", "::1", "testclient", "localhost"}
    allowed_hosts = {"localhost", "127.0.0.1", "::1"}
    allowed_origins = _LOCAL_ORIGINS | {
        o.strip().rstrip("/")
        for o in os.getenv("WEB_ORIGIN", "http://localhost:3000").split(",")
        if o.strip()
    }
    origin = request.headers.get("origin")
    if (
        client_host not in allowed_clients
        or request.url.hostname not in allowed_hosts
        or (origin is not None and origin not in allowed_origins)
    ):
        raise HTTPException(403, "Local demo only")


def identity(request: Request, authorization: str = Header("")):
    db = _get_store()
    if db.local:
        _check_local_boundary(request)
        return "demo"
    if not authorization.lower().startswith("bearer "):
        raise HTTPException(401, "Sign in again")
    token = authorization[7:].strip()
    if not token:
        raise HTTPException(401, "Sign in again")
    try:
        user_resp = db.db.auth.get_user(token)
        user = getattr(user_resp, "user", None)
    except Exception as exc:
        name = type(exc).__name__.lower()
        if "timeout" in name or "connect" in name or "network" in name:
            raise HTTPException(503, "Authentication service unavailable") from exc
        raise HTTPException(401, "Sign in again") from exc
    if not user or not getattr(user, "id", None):
        raise HTTPException(401, "Sign in again")
    request.state.account = user
    return str(user.id)


def auth(request: Request, authorization: str = Header("")):
    owner = identity(request, authorization)
    db = _get_store()
    if not db.local and not db.is_verified_clinician(request.state.account):
        raise HTTPException(403, "Verified clinician account required")
    return owner


def video_auth(
    id: UUID,
    request: Request,
    play: str | None = Query(None),
    authorization: str = Header(""),
):
    db = _get_store()
    if play:
        if db.local:
            _check_local_boundary(request)
            if verify_playback_token("demo", str(id), play):
                return "demo"
            raise HTTPException(401, "Playback link expired")
        # For hosted playback tokens, resolve visit owner via signed token embedded owner.
        visit_rows = (
            db.db.table("assessments")
            .select("owner")
            .eq("id", str(id))
            .limit(1)
            .execute()
            .data
        )
        if not visit_rows:
            raise HTTPException(404, "Record unavailable")
        owner = str(visit_rows[0]["owner"])
        if verify_playback_token(owner, str(id), play):
            return owner
        raise HTTPException(401, "Playback link expired")
    return auth(request, authorization)


class Patient(BaseModel):
    profile: Profile | None = None
    label: str = Field(min_length=1, max_length=80, pattern=r"\S")
    history: str = Field(default="", max_length=4000)


class Setup(BaseModel):
    context: Context
    consent: Literal[True]
    supervised: Literal[True]
    measured: Literal[True]
    older: bool
    chair: float = Field(ge=0, le=1)
    line: float = Field(ge=0, le=1)
    cue: float = Field(ge=0.4, lt=90)


class FromStorageUpload(BaseModel):
    upload_id: UUID
    mime: Literal["video/mp4", "video/webm", "video/quicktime"]
    setup: Setup


class Review(BaseModel):
    diagnosis: str = Field("", max_length=1500)
    follow_up: date | None = None
    notes: str = Field(max_length=5000)
    reviewed: bool


def _probe_video(path: Path, mime: str) -> None:
    with path.open("rb") as f:
        header = f.read(64)
    if len(header) < 12:
        raise HTTPException(415, "Invalid video container")
    if mime in {"video/mp4", "video/quicktime"}:
        if header[4:8] != b"ftyp" or header[8:12] in _FORBIDDEN_BRANDS:
            raise HTTPException(415, "Invalid MP4 or MOV video container")
        av_format = "mov"
    elif mime == "video/webm":
        if not header.startswith(bytes.fromhex("1a45dfa3")):
            raise HTTPException(415, "Invalid WebM video container")
        av_format = "matroska"
    else:
        raise HTTPException(415, "Use MP4, MOV or WebM")

    try:
        with av.open(
            str(path), format=av_format, options={"protocol_whitelist": "file"}
        ) as container:
            if not container.streams.video:
                raise HTTPException(415, "Container has no video stream")
            stream = container.streams.video[0]
            if (
                stream.width
                and stream.height
                and stream.width * stream.height > 9_000_000
            ):
                raise HTTPException(422, "Video resolution exceeds 9 MP limit")
            if container.duration and container.duration > 90.5 * 1_000_000:
                raise HTTPException(422, "Limit recording to 90 seconds")
            first = next(container.decode(stream), None)
            if first is None:
                raise HTTPException(415, "Video stream contains no decodable frames")
            if first.width * first.height > 9_000_000:
                raise HTTPException(422, "Video resolution exceeds 9 MP limit")
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(415, "Unreadable video container") from exc


def _parse_range(range_header: str, size: int) -> tuple[int, int]:
    if not range_header.startswith("bytes="):
        raise HTTPException(
            416, "Invalid byte range", headers={"Content-Range": f"bytes */{size}"}
        )
    spec = range_header[6:].strip()
    if "," in spec or "-" not in spec:
        raise HTTPException(
            416, "Invalid byte range", headers={"Content-Range": f"bytes */{size}"}
        )
    start_s, end_s = spec.split("-", 1)
    try:
        if start_s == "":
            suffix = int(end_s)
            if suffix <= 0:
                raise ValueError
            start = max(0, size - suffix)
            end = size - 1
        else:
            start = int(start_s)
            end = size - 1 if end_s == "" else min(size - 1, int(end_s))
    except ValueError as exc:
        raise HTTPException(
            416, "Invalid byte range", headers={"Content-Range": f"bytes */{size}"}
        ) from exc
    if start < 0 or start >= size or end < start:
        raise HTTPException(
            416,
            "Requested range not satisfiable",
            headers={"Content-Range": f"bytes */{size}"},
        )
    return start, end


@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/ready")
def ready():
    db = _get_store()
    if not ensure_model().is_file():
        raise HTTPException(503, "Pose model file missing")
    return {"status": "ready", "schema": db.schema_status()}


@app.get("/patients")
def patients(
    response: Response,
    limit: int = Query(default=250, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    owner=Depends(auth),
):
    rows = _get_store().rows("patients", owner)
    response.headers["X-Total-Count"] = str(len(rows))
    return rows[offset : offset + limit]


@app.post("/patients")
def register(patient: Patient, owner=Depends(auth)):
    db = _get_store()
    row = db.save("patients", owner, patient.model_dump(mode="json", exclude_none=True))
    db.audit(owner, "patient.create", "patient", row["id"])
    return row


@app.get("/mobility/examples")
def examples(owner=Depends(auth)):
    # Never read or write the patient store for demonstration cases.
    cases = [
        ({}, {}),
        ({"aid": "Cane"}, {"aid": "Cane", "seconds": 14}),
        (
            {"conditions": ["Knee osteoarthritis"]},
            {
                "test": "Chair stand",
                "seconds": None,
                "reps": 8,
                "modifications": "Raised chair",
                "standard": False,
            },
        ),
        ({"factors": ["Prosthetic limb"]}, {"quality": "Obscured"}),
        ({}, {"verified": False, "quality": "Uncertain"}),
        ({}, {"test": "Knee bend", "reps": 4, "quality": "Obscured", "left": 60}),
    ]
    rows = []
    for n, (profile, changes) in enumerate(cases, 1):
        c = Context.model_validate(
            dict(
                test="TUG",
                age=72,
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
                seconds=11,
            )
            | changes
        )
        setup = snapshot(dict(label=f"Demo {n}", profile={"age": 72, **profile}), c)
        rows.append(
            dict(
                profile=setup["snapshot"]["profile"],
                interpretation=interpret(
                    dict(setup=setup, status="complete", reviewed=True)
                ),
            )
        )
    return rows


@app.get("/patients/{patient}")
def patient_detail(patient: UUID, owner=Depends(auth)):
    return _get_store().get("patients", owner, str(patient))


@app.patch("/patients/{patient}")
def edit_patient(patient: UUID, body: Patient, owner=Depends(auth)):
    db = _get_store()
    row = db.save(
        "patients", owner, body.model_dump(mode="json", exclude_none=True), str(patient)
    )
    db.audit(owner, "patient.update", "patient", str(patient))
    return row


@app.post("/patients/{patient}/observations")
def manual(patient: UUID, body: Context, owner=Depends(auth)):
    db = _get_store()
    if body.processing or body.retention:
        raise HTTPException(422, "Manual observations do not store recordings")
    person = db.get("patients", owner, str(patient))
    setup = snapshot(person, body)
    row = db.save(
        "assessments",
        owner,
        dict(
            patient=str(patient),
            setup=setup,
            status="complete",
            reviewed=False,
            result={"metrics": {}},
        ),
    )
    try:
        db.record_consent(owner, str(patient), row["id"], version="manual-v1")
    except Exception:
        db.remove("assessments", owner, row["id"])
        raise
    db.audit(owner, "assessment.manual", "assessment", row["id"])
    return row


@app.get("/visits/{id}/compare/{prior}")
def comparison(id: UUID, prior: UUID, owner=Depends(auth)):
    db = _get_store()
    a, b = [db.get("assessments", owner, str(v)) for v in (prior, id)]
    if (
        a["patient"] != b["patient"]
        or a["created_at"] >= b["created_at"]
        or not (a["reviewed"] and b["reviewed"])
    ):
        return None
    return compare(a, b)


@app.post("/live-reports")
def save_live_report(body: LiveReport, owner=Depends(auth)):
    return save_live(_get_store(), owner, body)


@app.get("/visits")
def visits(
    response: Response,
    status: str | None = Query(default=None),
    patient: UUID | None = Query(default=None),
    limit: int = Query(default=250, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    owner=Depends(auth),
):
    filters = {}
    if patient is not None:
        filters["patient"] = str(patient)
    if status is not None:
        filters["status"] = status
    rows = _get_store().rows("assessments", owner, **filters)
    for row in rows:
        row["interpretation"] = interpret(row)
        if "result" in row:
            row["metrics"] = (row.pop("result") or {}).get("metrics")
        if (
            row["interpretation"]
            and row["interpretation"]["quality_status"] != "Visible"
        ):
            row["metrics"] = None
    response.headers["X-Total-Count"] = str(len(rows))
    return rows[offset : offset + limit]


def _validate_upload_setup(config: Setup) -> None:
    c = config.context
    if (
        c.test != "TUG"
        or not (c.processing and c.retention and c.suitable)
        or c.quality == "Manual only"
    ):
        raise HTTPException(422, "Confirm video consent and suitability")
    if abs(config.chair - config.line) < 0.3:
        raise HTTPException(422, "Path must span at least 30% of image width")


def _commit_uploaded_visit(
    db: Store,
    owner: str,
    person: dict,
    config: Setup,
    mime: str,
    idempotency_key: str | None,
    save_fn,
    cleanup_fn,
) -> dict:
    settings = {**config.model_dump(), "mime": mime}
    retention_days = int(os.getenv("RETENTION_DAYS", "0") or "0")
    retention_until = (
        (datetime.now(UTC) + timedelta(days=retention_days)).isoformat()
        if retention_days > 0
        else None
    )
    row = db.save(
        "assessments",
        owner,
        {
            "patient": person["id"],
            "setup": {**settings, **snapshot(person, config.context)},
            "status": "queued",
            "reviewed": False,
            "retention_until": retention_until,
        },
    )
    try:
        db.record_consent(owner, person["id"], row["id"], version="tug-v1")
        save_fn(row["id"])
        db.enqueue_job(
            owner,
            row["id"],
            {**config.model_dump(exclude={"context"}), "mime": mime},
            idempotency_key=idempotency_key.strip()[:128] if idempotency_key else None,
        )
    except Exception as exc:
        cleanup_fn(row["id"])
        db.delete_video(owner, row["id"])
        db.remove("assessments", owner, row["id"])
        raise HTTPException(503, "Private storage unavailable") from exc
    db.audit(owner, "assessment.upload", "assessment", row["id"])
    job_manager.notify()
    return row


@app.post("/patients/{patient}/upload-url")
def prepare_upload(patient: UUID, owner=Depends(auth)):
    db = _get_store()
    db.get("patients", owner, str(patient))
    upload_id = str(uuid4())
    return {
        **db.create_signed_upload(owner, upload_id),
        "max_bytes": MAX_UPLOAD_BYTES,
    }


@app.post("/patients/{patient}/visits/from-storage", status_code=202)
def register_storage_upload(
    patient: UUID,
    body: FromStorageUpload,
    response: Response,
    idempotency_key: str | None = Header(default=None),
    owner=Depends(auth),
):
    db = _get_store()
    person = db.get("patients", owner, str(patient))
    if idempotency_key:
        existing = db.find_by_idempotency(owner, idempotency_key.strip()[:128])
        if existing:
            response.status_code = 200
            return existing
    _validate_upload_setup(body.setup)

    upload_id = str(body.upload_id)
    size = db.pending_video_size(owner, upload_id)
    if size is None or size <= 0:
        raise HTTPException(404, "Uploaded recording not found")
    if size > MAX_UPLOAD_BYTES:
        db.delete_pending_video(owner, upload_id)
        raise HTTPException(413, "Maximum 100 MiB")

    tmp_path: Path | None = None
    promoted = False
    try:
        with NamedTemporaryFile(delete=False, suffix=".upload") as tmp:
            tmp_path = Path(tmp.name)
        db.pending_video_to_file(owner, upload_id, tmp_path)
        _probe_video(tmp_path, body.mime)
        row = _commit_uploaded_visit(
            db,
            owner,
            person,
            body.setup,
            body.mime,
            idempotency_key,
            save_fn=lambda vid: db.promote_pending_video(owner, upload_id, vid),
            cleanup_fn=lambda _vid: None,
        )
        promoted = True
        return row
    finally:
        if tmp_path is not None:
            tmp_path.unlink(missing_ok=True)
        if not promoted:
            db.delete_pending_video(owner, upload_id)


@app.post("/patients/{patient}/visits", status_code=202)
def upload(
    patient: UUID,
    file: UploadFile,
    response: Response,
    setup: str = Form(),
    idempotency_key: str | None = Header(default=None),
    owner=Depends(auth),
):
    db = _get_store()
    person = db.get("patients", owner, str(patient))
    if idempotency_key:
        existing = db.find_by_idempotency(owner, idempotency_key.strip()[:128])
        if existing:
            response.status_code = 200
            return existing
    try:
        config = Setup.model_validate_json(setup)
    except ValidationError as exc:
        raise HTTPException(
            422, "Check consent, supervision, distance and cue"
        ) from exc
    _validate_upload_setup(config)
    if file.content_type not in {"video/mp4", "video/webm", "video/quicktime"}:
        raise HTTPException(415, "Use MP4, MOV or WebM")

    tmp_path: Path | None = None
    try:
        with NamedTemporaryFile(delete=False, suffix=".upload") as tmp:
            tmp_path = Path(tmp.name)
            total = 0
            while True:
                chunk = file.file.read(CHUNK_BYTES)
                if not chunk:
                    break
                total += len(chunk)
                if total > MAX_UPLOAD_BYTES:
                    raise HTTPException(413, "Maximum 100 MiB")
                tmp.write(chunk)

        _probe_video(tmp_path, file.content_type)
        return _commit_uploaded_visit(
            db,
            owner,
            person,
            config,
            file.content_type,
            idempotency_key,
            save_fn=lambda vid: db.save_video_file(owner, vid, tmp_path),
            cleanup_fn=lambda _vid: None,
        )
    finally:
        if tmp_path is not None:
            tmp_path.unlink(missing_ok=True)


@app.post("/visits/{id}/process")
def process_visit(id: UUID, owner=Depends(auth)):
    db = _get_store()
    visit = db.get("assessments", owner, str(id))
    if visit["status"] in {"queued", "processing"}:
        job_manager.process_assessment(owner, str(id))
    return detail(id, owner)


@app.get("/visits/{id}")
def detail(id: UUID, owner=Depends(auth)):
    db = _get_store()
    visit = db.get("assessments", owner, str(id))
    info = interpret(visit)
    if info:
        visit["interpretation"] = info
        if visit["reviewed"]:
            for old in db.rows("assessments", owner, patient=visit["patient"]):
                if old["created_at"] < visit["created_at"] and old["reviewed"]:
                    diff = compare(old, visit)
                    if diff and (
                        diff["metrics"] or not info["previous_visit_comparison"]
                    ):
                        info["previous_visit_comparison"] = diff
                        if diff["metrics"]:
                            break
    visit["playback_token"] = make_playback_token(owner, str(id))
    return visit


@app.get("/visits/{id}/video")
def video(
    id: UUID,
    request: Request,
    range_header: str | None = Header(default=None, alias="Range"),
    owner=Depends(video_auth),
):
    db = _get_store()
    row = db.get("assessments", owner, str(id))
    if "mime" not in row["setup"]:
        raise HTTPException(404, "Recording unavailable")
    size = db.video_size(owner, str(id))
    if size is None or size <= 0:
        raise HTTPException(404, "Recording unavailable")
    mime = row["setup"]["mime"]
    db.audit(owner, "video.access", "video", str(id))
    common = {
        "Accept-Ranges": "bytes",
        "Content-Disposition": "inline",
    }
    if range_header:
        start, end = _parse_range(range_header, size)
        if os.getenv("VERCEL") == "1":
            end = min(end, start + 2_097_151)
        return StreamingResponse(
            db.iter_video_range(owner, str(id), start, end, CHUNK_BYTES),
            status_code=206,
            media_type=mime,
            headers={
                **common,
                "Content-Range": f"bytes {start}-{end}/{size}",
                "Content-Length": str(end - start + 1),
            },
        )
    return StreamingResponse(
        db.iter_video_range(owner, str(id), 0, size - 1, CHUNK_BYTES),
        status_code=200,
        media_type=mime,
        headers={**common, "Content-Length": str(size)},
    )


@app.patch("/visits/{id}")
def review(id: UUID, body: Review, owner=Depends(auth)):
    db = _get_store()
    current = db.get("assessments", owner, str(id))
    if current["status"] != "complete" and body.reviewed:
        raise HTTPException(409, "Cannot validate an incomplete assessment")
    if current["status"] == "failed":
        raise HTTPException(409, "Cannot review a failed assessment")
    fields = {
        **body.model_dump(mode="json"),
        "reviewed_by": owner if body.reviewed and not db.local else None,
        "reviewed_at": datetime.now(UTC).isoformat() if body.reviewed else None,
    }
    if current.get("reviewed"):
        fields["revisions"] = [
            *current.get("revisions", []),
            {
                k: current.get(k)
                for k in (
                    "notes",
                    "diagnosis",
                    "follow_up",
                    "reviewed_at",
                    "reviewed_by",
                )
            },
        ]
    try:
        db.save("assessments", owner, fields, str(id))
    except APIError as exc:
        if exc.code != "PGRST204" or not any(
            col in str(exc.message) for col in ("diagnosis", "follow_up", "revisions")
        ):
            raise
        if body.diagnosis or body.follow_up is not None:
            raise HTTPException(
                503,
                "Database migration 005_guided.sql required for diagnosis or follow-up.",
            ) from exc
        legacy_fields = {
            k: v
            for k, v in fields.items()
            if k not in {"diagnosis", "follow_up", "revisions"}
        }
        db.save("assessments", owner, legacy_fields, str(id))
    db.audit(
        owner,
        "assessment.review",
        "assessment",
        str(id),
        {"reviewed": body.reviewed},
    )
    return detail(id, owner)


@app.post("/visits/{id}/cancel")
def cancel_visit(id: UUID, owner=Depends(auth)):
    db = _get_store()
    updated = db.cancel_job(owner, str(id))
    db.audit(owner, "assessment.cancel", "assessment", str(id))
    return updated


@app.post("/visits/{id}/withdraw-consent")
def withdraw_consent(id: UUID, owner=Depends(auth)):
    db = _get_store()
    visit = db.get("assessments", owner, str(id))
    if visit["status"] in {"queued", "processing"}:
        db.cancel_job(owner, str(id))
    db.withdraw_consent(owner, str(id))
    db.delete_video(owner, str(id))
    db.remove_job_for_assessment(owner, str(id))
    db.remove("assessments", owner, str(id))
    db.audit(owner, "consent.withdraw_delete", "consent", str(id))
    return {"withdrawn": True, "deleted": True}


@app.delete("/visits/{id}")
def erase_visit(id: UUID, owner=Depends(auth)):
    db = _get_store()
    visit = db.get("assessments", owner, str(id))
    if visit["status"] in {"queued", "processing"}:
        raise HTTPException(409, "Wait for processing or cancel first")
    db.delete_video(owner, str(id))
    db.remove_job_for_assessment(owner, str(id))
    db.remove("assessments", owner, str(id))
    db.audit(owner, "assessment.delete", "assessment", str(id))
    return {"deleted": True}


@app.delete("/patients/{patient}")
def erase(patient: UUID, owner=Depends(auth)):
    db = _get_store()
    db.get("patients", owner, str(patient))
    records = db.rows("assessments", owner, patient=str(patient))
    if any(r["status"] in ("queued", "processing") for r in records):
        raise HTTPException(409, "Wait for processing")
    for row in records:
        db.delete_video(owner, row["id"])
        db.remove_job_for_assessment(owner, row["id"])
        db.remove("assessments", owner, row["id"])
    db.remove("patients", owner, str(patient))
    db.audit(
        owner,
        "patient.delete",
        "patient",
        str(patient),
        {"assessments_removed": len(records)},
    )
    return {"deleted": True}


@app.get("/audit")
def audit_logs(
    limit: int = Query(default=100, ge=1, le=200),
    owner=Depends(auth),
):
    rows = _get_store().rows("audit_logs", owner)
    return rows[:limit]


@app.post("/coach")
def coach(body: Question, owner=Depends(auth)):
    if not _get_store().local:
        raise HTTPException(404, "Local assistant only")
    return choose_tool(body.question)


from backend.guided import install_guided  # noqa: E402
from backend.pairing import install_pairing  # noqa: E402

install_guided(app, identity, auth, _get_store)
install_pairing(app, identity, _get_store)
