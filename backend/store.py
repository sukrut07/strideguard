import json
import os
import shutil
import threading
import time
from datetime import UTC, datetime, timedelta
from pathlib import Path
from uuid import uuid4

import httpx
from fastapi import HTTPException
from postgrest.exceptions import APIError

from supabase import create_client

TRUTHY = {"1", "true", "yes", "on"}
HOSTED_ENVS = {"production", "hosted", "staging"}
PHI_KEYS = frozenset({"label", "history", "notes", "question", "email", "name"})
VALID_ROLES = frozenset({"clinician", "supervisor", "admin"})


def _utc_now() -> datetime:
    return datetime.now(UTC)


def _parse_iso(value: str | None) -> datetime | None:
    if not value:
        return None
    normalized = value.replace("Z", "+00:00")
    dt = datetime.fromisoformat(normalized)
    return dt if dt.tzinfo else dt.replace(tzinfo=UTC)


def _sanitize_detail(detail: dict | None) -> dict:
    if not detail:
        return {}
    return {
        str(k): v
        for k, v in detail.items()
        if str(k).lower() not in PHI_KEYS and isinstance(v, (str, int, float, bool))
    }


def _default_local_dir() -> Path:
    configured = os.getenv("STRIDEGUARD_LOCAL_DIR", "").strip()
    if configured:
        return Path(configured)
    cwd_demo = Path("data/open-demo")
    if cwd_demo.exists():
        return cwd_demo
    repo_demo = Path(__file__).resolve().parent.parent / "data/open-demo"
    if repo_demo.exists():
        return repo_demo
    if os.getenv("VERCEL") == "1":
        return Path("/tmp/strideguard-demo")
    return cwd_demo


# Schema 003 stores intake in the same owner-protected text column.
# Keep older records readable after the dedicated profile column is added.
_INTAKE = "StrideGuard/intake-v1\n"


def _patient_row(row):
    history = row.get("history") or ""
    if history.startswith(_INTAKE) and row.get("profile") is None:
        try:
            payload = json.loads(history[len(_INTAKE):])
        except ValueError:
            return row
        if (isinstance(payload, dict) and isinstance(payload.get("history"), str)
                and isinstance(payload.get("profile"), dict)):
            return {**row, "history": payload["history"], "profile": payload["profile"]}
    return row


class Store:
    def __init__(self):
        env_mode = os.getenv("STRIDEGUARD_ENV", "development").strip().lower()
        vercel_env = os.getenv("VERCEL_ENV", "").strip().lower()
        is_hosted_vercel = vercel_env in HOSTED_ENVS or (
            os.getenv("VERCEL") == "1" and vercel_env != "development"
        )
        demo_flag = os.getenv("STRIDEGUARD_DEMO_MODE", "").strip().lower() in TRUTHY
        supa_url = os.getenv("SUPABASE_URL", "").strip()
        supa_key = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "").strip()

        if bool(supa_url) != bool(supa_key):
            raise RuntimeError(
                "Incomplete Supabase configuration: set both SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY."
            )

        self._lock = threading.RLock()
        if supa_url and supa_key:
            if demo_flag and (env_mode in HOSTED_ENVS or is_hosted_vercel):
                raise RuntimeError(
                    "Demo mode cannot be enabled when STRIDEGUARD_ENV is hosted/production."
                )
            self.local = False
            self._supa_url = supa_url.rstrip("/")
            self._supa_key = supa_key
            self.db = create_client(supa_url, supa_key)
            self.bucket = self.db.storage.from_("recordings")
            self.root = _default_local_dir()
            return

        if env_mode in HOSTED_ENVS or is_hosted_vercel or not demo_flag:
            raise RuntimeError(
                "Authentication unconfigured. Provide SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY, "
                "or set STRIDEGUARD_DEMO_MODE=true for explicit local loopback demo."
            )

        self.local = True
        self._supa_url = ""
        self._supa_key = ""
        self.db = None
        self.bucket = None
        self.root = _default_local_dir()
        self.root.mkdir(parents=True, exist_ok=True)
        (self.root / "jobs").mkdir(parents=True, exist_ok=True)

    def _local_table_rows(self, table: str) -> list[dict]:
        rows: list[dict] = []
        for path in self.root.glob(f"{table}*.json"):
            try:
                rows.append(json.loads(path.read_text()))
            except (FileNotFoundError, json.JSONDecodeError):
                continue
        return rows

    def rows(self, table: str, owner: str, **filters) -> list[dict]:
        filters.update(owner=owner)
        if self.local:
            with self._lock:
                rows = self._local_table_rows(table)
            return sorted(
                [r for r in rows if all(r.get(k) == v for k, v in filters.items())],
                key=lambda r: r["created_at"],
                reverse=True,
            )
        columns = (
            "id,patient,created_at,status,reviewed,reviewed_by,reviewed_at,"
            "cancelled_at,retention_until,diagnosis,follow_up,notes,setup,metrics:result->metrics"
            if table == "assessments" and "id" not in filters
            else "*"
        )
        legacy_columns = (
            "id,patient,created_at,status,reviewed,reviewed_by,reviewed_at,"
            "cancelled_at,retention_until,notes,setup,metrics:result->metrics"
        )
        records: list[dict] = []
        while True:
            try:
                page = (
                    self.db.table(table)
                    .select(columns)
                    .match(filters)
                    .order("created_at", desc=True)
                    .order("id")
                    .range(len(records), len(records) + 249)
                    .execute()
                    .data
                )
            except APIError as exc:
                if (
                    exc.code in {"PGRST204", "42703"}
                    and "id" not in filters
                    and table == "assessments"
                    and columns != legacy_columns
                    and ("diagnosis" in str(exc.message) or "follow_up" in str(exc.message))
                ):
                    columns = legacy_columns
                    continue
                raise
            records.extend(map(_patient_row, page) if table == "patients" else page)
            if len(page) < 250:
                return records

    def get(self, table: str, owner: str, id: str) -> dict:
        rows = self.rows(table, owner, id=id)
        if not rows:
            raise HTTPException(404, "Record unavailable")
        return rows[0]

    def save(self, table: str, owner: str, fields: dict, id: str | None = None) -> dict:
        if not self.local:
            if table == "patients" and not id:
                if fields.get("history", "").startswith(_INTAKE):
                    raise HTTPException(422, "Reserved history prefix")
                try:
                    rows = self.db.table(table).insert({**fields, "owner": owner}).execute().data
                except APIError as exc:
                    if (exc.code != "PGRST204" or "profile" not in str(exc.message)
                            or "profile" not in fields):
                        raise
                    legacy = dict(fields, owner=owner)
                    legacy["history"] = _INTAKE + json.dumps({
                        "history": fields.get("history", ""), "profile": legacy.pop("profile")
                    }, ensure_ascii=False)
                    rows = self.db.table(table).insert(legacy).execute().data
                if not rows:
                    raise HTTPException(404, "Record unavailable")
                return _patient_row(rows[0])
            query = self.db.table(table)
            res = (
                (
                    query.update(fields).match({"id": id, "owner": owner})
                    if id
                    else query.insert({**fields, "owner": owner})
                )
                .execute()
                .data
            )
            if not res:
                raise HTTPException(404, "Record unavailable")
            return res[0]
        with self._lock:
            row = (
                self.get(table, owner, id)
                if id
                else {
                    "owner": owner,
                    "id": str(uuid4()),
                    "created_at": _utc_now().isoformat(),
                }
            )
            row.update(fields)
            path = self.root / f"{table}{row['id']}.json"
            tmp = path.with_suffix(".tmp")
            tmp.write_text(json.dumps(row))
            tmp.replace(path)
            return row

    def remove(self, table: str, owner: str, id: str) -> None:
        if self.local:
            with self._lock:
                (self.root / f"{table}{id}.json").unlink(missing_ok=True)
        else:
            self.db.table(table).delete().match({"owner": owner, "id": id}).execute()

    def is_verified_clinician(self, user) -> bool:
        if self.local:
            return True
        require_email = (
            os.getenv("REQUIRE_CONFIRMED_EMAIL", "true").strip().lower() in TRUTHY
        )
        if require_email and not getattr(user, "email_confirmed_at", None):
            return False
        app_meta = getattr(user, "app_metadata", None) or {}
        if app_meta.get("role") in VALID_ROLES:
            return True
        uid = str(getattr(user, "id", ""))
        if not uid:
            return False
        data = (
            self.db.table("clinicians")
            .select("role")
            .eq("user_id", uid)
            .limit(1)
            .execute()
            .data
        )
        return bool(data and data[0].get("role") in VALID_ROLES)

    def audit(
        self,
        owner: str,
        action: str,
        resource_type: str,
        resource_id: str | None = None,
        detail: dict | None = None,
    ) -> None:
        payload = {
            "action": action[:64],
            "resource_type": resource_type,
            "resource_id": resource_id,
            "detail": _sanitize_detail(detail),
        }
        try:
            self.save("audit_logs", owner, payload)
        except Exception:
            # Audit failure should never emit PHI; handled by structured logger in caller if needed.
            pass

    def record_consent(
        self,
        owner: str,
        patient_id: str,
        assessment_id: str,
        version: str = "tug-v1",
    ) -> dict:
        return self.save(
            "consent_records",
            owner,
            {
                "patient": patient_id,
                "assessment": assessment_id,
                "consent_version": version,
                "granted": True,
                "granted_at": _utc_now().isoformat(),
                "withdrawn_at": None,
            },
        )

    def withdraw_consent(self, owner: str, assessment_id: str) -> None:
        now = _utc_now().isoformat()
        if self.local:
            with self._lock:
                for row in self.rows(
                    "consent_records", owner, assessment=assessment_id
                ):
                    self.save(
                        "consent_records",
                        owner,
                        {"granted": False, "withdrawn_at": now},
                        row["id"],
                    )
            return
        self.db.table("consent_records").update(
            {"granted": False, "withdrawn_at": now}
        ).match({"owner": owner, "assessment": assessment_id}).execute()

    def _storage_headers(self) -> dict[str, str]:
        return {
            "Authorization": f"Bearer {self._supa_key}",
            "apikey": self._supa_key,
        }

    def _object_size(self, path: str) -> int | None:
        if self.local:
            file = self.root / path
            return file.stat().st_size if file.is_file() else None
        url = f"{self._supa_url}/storage/v1/object/recordings/{path}"
        with httpx.Client(trust_env=False, timeout=15) as client:
            resp = client.head(url, headers=self._storage_headers())
            if resp.status_code in (400, 404):
                return None
            resp.raise_for_status()
            length = resp.headers.get("content-length")
            return int(length) if length is not None else None

    def _object_to_file(self, path: str, dst_path: Path) -> None:
        if self.local:
            src = self.root / path
            if not src.is_file():
                raise FileNotFoundError(f"Missing local video {path}")
            with src.open("rb") as r, dst_path.open("wb") as w:
                shutil.copyfileobj(r, w, length=262144)
            return

        url = f"{self._supa_url}/storage/v1/object/recordings/{path}"
        with httpx.Client(trust_env=False, timeout=60) as client:
            with client.stream("GET", url, headers=self._storage_headers()) as resp:
                resp.raise_for_status()
                with dst_path.open("wb") as w:
                    for chunk in resp.iter_bytes(chunk_size=262144):
                        if chunk:
                            w.write(chunk)

    def create_signed_upload(self, owner: str, upload_id: str) -> dict:
        if self.local:
            return {"mode": "multipart", "upload_id": upload_id}
        pending_path = f"{owner}/pending/{upload_id}"
        signed = self.bucket.create_signed_upload_url(pending_path)
        return {
            "mode": "signed",
            "upload_id": upload_id,
            "path": signed["path"],
            "token": signed["token"],
            "signed_url": signed["signed_url"],
        }

    def pending_video_size(self, owner: str, upload_id: str) -> int | None:
        rel = f"pending-{upload_id}" if self.local else f"{owner}/pending/{upload_id}"
        return self._object_size(rel)

    def pending_video_to_file(self, owner: str, upload_id: str, dst_path: Path) -> None:
        rel = f"pending-{upload_id}" if self.local else f"{owner}/pending/{upload_id}"
        self._object_to_file(rel, dst_path)

    def promote_pending_video(self, owner: str, upload_id: str, visit_id: str) -> None:
        if self.local:
            self.root.mkdir(parents=True, exist_ok=True)
            src = self.root / f"pending-{upload_id}"
            dst = self.root / visit_id
            if not src.is_file():
                raise FileNotFoundError(f"Missing pending video {upload_id}")
            src.replace(dst)
            return
        self.bucket.move(f"{owner}/pending/{upload_id}", f"{owner}/{visit_id}")

    def delete_pending_video(self, owner: str, upload_id: str) -> None:
        if self.local:
            (self.root / f"pending-{upload_id}").unlink(missing_ok=True)
            return
        try:
            self.bucket.remove([f"{owner}/pending/{upload_id}"])
        except Exception:
            pass

    def save_video_file(self, owner: str, id: str, src_path: Path) -> None:
        path = f"{owner}/{id}"
        if self.local:
            self.root.mkdir(parents=True, exist_ok=True)
            dst = self.root / id
            tmp = self.root / f".{id}.tmp"
            with src_path.open("rb") as src, tmp.open("wb") as out:
                shutil.copyfileobj(src, out, length=262144)
            tmp.replace(dst)
            return
        self.bucket.upload(path, src_path, {"content-type": "application/octet-stream"})

    def video_size(self, owner: str, id: str) -> int | None:
        rel = id if self.local else f"{owner}/{id}"
        return self._object_size(rel)

    def iter_video_range(
        self, owner: str, id: str, start: int, end: int, chunk_size: int = 262144
    ):
        remaining = end - start + 1
        if self.local:
            file = self.root / id
            with file.open("rb") as handle:
                handle.seek(start)
                while remaining > 0:
                    chunk = handle.read(min(chunk_size, remaining))
                    if not chunk:
                        break
                    remaining -= len(chunk)
                    yield chunk
            return

        url = f"{self._supa_url}/storage/v1/object/recordings/{owner}/{id}"
        headers = {**self._storage_headers(), "Range": f"bytes={start}-{end}"}
        with httpx.Client(trust_env=False, timeout=30) as client:
            with client.stream("GET", url, headers=headers) as resp:
                resp.raise_for_status()
                for chunk in resp.iter_bytes(chunk_size=chunk_size):
                    if not chunk:
                        continue
                    if len(chunk) > remaining:
                        yield chunk[:remaining]
                        break
                    remaining -= len(chunk)
                    yield chunk

    def video_to_file(self, owner: str, id: str, dst_path: Path) -> None:
        rel = id if self.local else f"{owner}/{id}"
        self._object_to_file(rel, dst_path)

    def delete_video(self, owner: str, id: str) -> None:
        path = f"{owner}/{id}"
        if self.local:
            (self.root / id).unlink(missing_ok=True)
            return
        try:
            self.bucket.remove([path])
        except Exception:
            pass

    def video(self, owner: str, id: str, operation: str = "read", data=None):
        path = f"{owner}/{id}"
        if self.local:
            file = self.root / id
            if operation == "write":
                self.root.mkdir(parents=True, exist_ok=True)
                tmp = self.root / f".{id}.tmp"
                tmp.write_bytes(data)
                tmp.replace(file)
                return len(data)
            if operation == "delete":
                return file.unlink(missing_ok=True)
            return file.read_bytes()
        if operation == "write":
            return self.bucket.upload(
                path, data, {"content-type": "application/octet-stream"}
            )
        if operation == "delete":
            return self.delete_video(owner, id)
        return self.bucket.download(path)

    # --- Durable job queue operations ---

    def _job_dir(self) -> Path:
        job_dir = self.root / "jobs"
        job_dir.mkdir(parents=True, exist_ok=True)
        return job_dir

    def _read_local_jobs(self) -> list[dict]:
        jobs: list[dict] = []
        for path in self._job_dir().glob("*.json"):
            try:
                jobs.append(json.loads(path.read_text()))
            except (FileNotFoundError, json.JSONDecodeError):
                continue
        return jobs

    def _write_local_job(self, job: dict) -> dict:
        path = self._job_dir() / f"{job['id']}.json"
        tmp = path.with_suffix(".tmp")
        tmp.write_text(json.dumps(job))
        tmp.replace(path)
        return job

    def find_by_idempotency(self, owner: str, idempotency_key: str) -> dict | None:
        if not idempotency_key:
            return None
        if self.local:
            with self._lock:
                match = next(
                    (
                        j
                        for j in self._read_local_jobs()
                        if j.get("owner") == owner
                        and j.get("idempotency_key") == idempotency_key
                    ),
                    None,
                )
            if not match:
                return None
            try:
                return self.get("assessments", owner, match["assessment_id"])
            except HTTPException:
                return None

        rows = (
            self.db.table("assessment_jobs")
            .select("assessment_id")
            .match({"owner": owner, "idempotency_key": idempotency_key})
            .limit(1)
            .execute()
            .data
        )
        if not rows:
            return None
        try:
            return self.get("assessments", owner, rows[0]["assessment_id"])
        except HTTPException:
            return None

    def enqueue_job(
        self,
        owner: str,
        assessment_id: str,
        setup: dict,
        max_attempts: int = 3,
        idempotency_key: str | None = None,
    ) -> dict:
        now = _utc_now().isoformat()
        payload = {
            "assessment_id": assessment_id,
            "owner": owner,
            "setup": setup,
            "status": "queued",
            "attempts": 0,
            "max_attempts": max_attempts,
            "lease_owner": None,
            "lease_expires_at": None,
            "next_run_at": now,
            "idempotency_key": idempotency_key or None,
            "last_error": "",
            "updated_at": now,
        }
        if self.local:
            with self._lock:
                job = {"id": str(uuid4()), "created_at": now, **payload}
                return self._write_local_job(job)
        return self.db.table("assessment_jobs").insert(payload).execute().data[0]

    def reclaim_stale_jobs(self, startup: bool = False) -> int:
        now = _utc_now()
        now_iso = now.isoformat()
        reclaimed = 0
        if self.local:
            with self._lock:
                for job in self._read_local_jobs():
                    if job.get("status") != "processing":
                        continue
                    exp = _parse_iso(job.get("lease_expires_at"))
                    if startup or (exp is not None and exp <= now):
                        reclaimed += 1
                        if job["attempts"] < job["max_attempts"]:
                            job.update(
                                status="queued",
                                lease_owner=None,
                                lease_expires_at=None,
                                next_run_at=now_iso,
                                last_error="Recovered stale worker lease",
                                updated_at=now_iso,
                            )
                            self._write_local_job(job)
                            try:
                                self.save(
                                    "assessments",
                                    job["owner"],
                                    {"status": "queued"},
                                    job["assessment_id"],
                                )
                            except HTTPException:
                                pass
                        else:
                            msg = "Processing interrupted repeatedly and exceeded retry limit."
                            job.update(
                                status="failed",
                                lease_owner=None,
                                lease_expires_at=None,
                                last_error=msg,
                                updated_at=now_iso,
                            )
                            self._write_local_job(job)
                            try:
                                self.save(
                                    "assessments",
                                    job["owner"],
                                    {"status": "failed", "result": {"reason": msg}},
                                    job["assessment_id"],
                                )
                            except HTTPException:
                                pass
            return reclaimed

        stale = (
            self.db.table("assessment_jobs")
            .select("*")
            .eq("status", "processing")
            .lt("lease_expires_at", now_iso)
            .execute()
            .data
        )
        for job in stale:
            reclaimed += 1
            if job["attempts"] < job["max_attempts"]:
                self.db.table("assessment_jobs").update(
                    {
                        "status": "queued",
                        "lease_owner": None,
                        "lease_expires_at": None,
                        "next_run_at": now_iso,
                        "last_error": "Recovered stale worker lease",
                        "updated_at": now_iso,
                    }
                ).match({"id": job["id"], "status": "processing"}).execute()
                self.save(
                    "assessments",
                    job["owner"],
                    {"status": "queued"},
                    job["assessment_id"],
                )
            else:
                msg = "Processing interrupted repeatedly and exceeded retry limit."
                self.db.table("assessment_jobs").update(
                    {
                        "status": "failed",
                        "lease_owner": None,
                        "lease_expires_at": None,
                        "last_error": msg,
                        "updated_at": now_iso,
                    }
                ).match({"id": job["id"], "status": "processing"}).execute()
                self.save(
                    "assessments",
                    job["owner"],
                    {"status": "failed", "result": {"reason": msg}},
                    job["assessment_id"],
                )
        return reclaimed

    def claim_next_job(self, worker_id: str, lease_seconds: int = 120) -> dict | None:
        now = _utc_now()
        now_iso = now.isoformat()
        lease_until = (now + timedelta(seconds=lease_seconds)).isoformat()
        if self.local:
            with self._lock:
                due = [
                    j
                    for j in self._read_local_jobs()
                    if j.get("status") == "queued"
                    and (_parse_iso(j.get("next_run_at")) or now) <= now
                ]
                if not due:
                    return None
                due.sort(key=lambda j: j["created_at"])
                job = due[0]
                job.update(
                    status="processing",
                    attempts=job["attempts"] + 1,
                    lease_owner=worker_id,
                    lease_expires_at=lease_until,
                    updated_at=now_iso,
                )
                self._write_local_job(job)
                try:
                    self.save(
                        "assessments",
                        job["owner"],
                        {"status": "processing"},
                        job["assessment_id"],
                    )
                except HTTPException:
                    pass
                return job

        candidates = (
            self.db.table("assessment_jobs")
            .select("*")
            .eq("status", "queued")
            .lte("next_run_at", now_iso)
            .order("created_at")
            .limit(3)
            .execute()
            .data
        )
        for cand in candidates:
            claimed = (
                self.db.table("assessment_jobs")
                .update(
                    {
                        "status": "processing",
                        "attempts": cand["attempts"] + 1,
                        "lease_owner": worker_id,
                        "lease_expires_at": lease_until,
                        "updated_at": now_iso,
                    }
                )
                .match({"id": cand["id"], "status": "queued"})
                .execute()
                .data
            )
            if claimed:
                job = claimed[0]
                self.save(
                    "assessments",
                    job["owner"],
                    {"status": "processing"},
                    job["assessment_id"],
                )
                return job
        return None

    def claim_job_by_assessment(
        self, owner: str, assessment_id: str, worker_id: str, lease_seconds: int = 120
    ) -> dict | None:
        now = _utc_now()
        now_iso = now.isoformat()
        lease_until = (now + timedelta(seconds=lease_seconds)).isoformat()
        self.reclaim_stale_jobs(startup=False)
        if self.local:
            with self._lock:
                due = [
                    j
                    for j in self._read_local_jobs()
                    if j.get("owner") == owner
                    and j.get("assessment_id") == assessment_id
                    and j.get("status") == "queued"
                ]
                if not due:
                    return None
                job = due[0]
                job.update(
                    status="processing",
                    attempts=job["attempts"] + 1,
                    lease_owner=worker_id,
                    lease_expires_at=lease_until,
                    updated_at=now_iso,
                )
                self._write_local_job(job)
                try:
                    self.save("assessments", owner, {"status": "processing"}, assessment_id)
                except HTTPException:
                    pass
                return job

        rows = (
            self.db.table("assessment_jobs")
            .select("*")
            .match({"owner": owner, "assessment_id": assessment_id, "status": "queued"})
            .limit(1)
            .execute()
            .data
        )
        if not rows:
            return None
        cand = rows[0]
        claimed = (
            self.db.table("assessment_jobs")
            .update(
                {
                    "status": "processing",
                    "attempts": cand["attempts"] + 1,
                    "lease_owner": worker_id,
                    "lease_expires_at": lease_until,
                    "updated_at": now_iso,
                }
            )
            .match({"id": cand["id"], "status": "queued"})
            .execute()
            .data
        )
        if not claimed:
            return None
        job = claimed[0]
        self.save("assessments", owner, {"status": "processing"}, assessment_id)
        return job

    def heartbeat_job(
        self, job_id: str, worker_id: str, lease_seconds: int = 120
    ) -> bool:
        now = _utc_now()
        lease_until = (now + timedelta(seconds=lease_seconds)).isoformat()
        if self.local:
            with self._lock:
                path = self._job_dir() / f"{job_id}.json"
                if not path.exists():
                    return False
                job = json.loads(path.read_text())
                if (
                    job.get("status") != "processing"
                    or job.get("lease_owner") != worker_id
                ):
                    return False
                job.update(lease_expires_at=lease_until, updated_at=now.isoformat())
                self._write_local_job(job)
                return True
        updated = (
            self.db.table("assessment_jobs")
            .update({"lease_expires_at": lease_until, "updated_at": now.isoformat()})
            .match({"id": job_id, "status": "processing", "lease_owner": worker_id})
            .execute()
            .data
        )
        return bool(updated)

    def complete_job(
        self,
        job_id: str,
        worker_id: str,
        owner: str,
        assessment_id: str,
        state: str,
        result: dict,
    ) -> bool:
        now_iso = _utc_now().isoformat()
        if self.local:
            with self._lock:
                path = self._job_dir() / f"{job_id}.json"
                if not path.exists():
                    return False
                job = json.loads(path.read_text())
                if (
                    job.get("status") != "processing"
                    or job.get("lease_owner") != worker_id
                ):
                    return False
                job.update(
                    status="complete",
                    lease_owner=None,
                    lease_expires_at=None,
                    updated_at=now_iso,
                )
                self._write_local_job(job)
                self.save(
                    "assessments",
                    owner,
                    {"result": result, "status": state},
                    assessment_id,
                )
                return True

        updated = (
            self.db.table("assessment_jobs")
            .update(
                {
                    "status": "complete",
                    "lease_owner": None,
                    "lease_expires_at": None,
                    "updated_at": now_iso,
                }
            )
            .match({"id": job_id, "status": "processing", "lease_owner": worker_id})
            .execute()
            .data
        )
        if not updated:
            return False
        self.save(
            "assessments",
            owner,
            {"result": result, "status": state},
            assessment_id,
        )
        return True

    def fail_or_retry_job(
        self,
        job_id: str,
        worker_id: str,
        owner: str,
        assessment_id: str,
        error_msg: str,
        retryable: bool = True,
    ) -> str:
        now = _utc_now()
        now_iso = now.isoformat()
        safe_msg = error_msg[:400]
        if self.local:
            with self._lock:
                path = self._job_dir() / f"{job_id}.json"
                if not path.exists():
                    return "missing"
                job = json.loads(path.read_text())
                if job.get("status") == "cancelled":
                    return "cancelled"
                if (
                    job.get("lease_owner") != worker_id
                    and job.get("status") == "processing"
                ):
                    return "lost_lease"
                can_retry = retryable and job["attempts"] < job["max_attempts"]
                if can_retry:
                    delay = min(30, 2 ** max(0, job["attempts"] - 1))
                    job.update(
                        status="queued",
                        lease_owner=None,
                        lease_expires_at=None,
                        next_run_at=(now + timedelta(seconds=delay)).isoformat(),
                        last_error=safe_msg,
                        updated_at=now_iso,
                    )
                    self._write_local_job(job)
                    try:
                        self.save(
                            "assessments", owner, {"status": "queued"}, assessment_id
                        )
                    except HTTPException:
                        pass
                    return "queued"
                job.update(
                    status="failed",
                    lease_owner=None,
                    lease_expires_at=None,
                    last_error=safe_msg,
                    updated_at=now_iso,
                )
                self._write_local_job(job)
                try:
                    self.save(
                        "assessments",
                        owner,
                        {"status": "failed", "result": {"reason": safe_msg}},
                        assessment_id,
                    )
                except HTTPException:
                    pass
                return "failed"

        rows = (
            self.db.table("assessment_jobs")
            .select("*")
            .eq("id", job_id)
            .limit(1)
            .execute()
            .data
        )
        if not rows:
            return "missing"
        job = rows[0]
        if job["status"] == "cancelled":
            return "cancelled"
        can_retry = retryable and job["attempts"] < job["max_attempts"]
        if can_retry:
            delay = min(30, 2 ** max(0, job["attempts"] - 1))
            self.db.table("assessment_jobs").update(
                {
                    "status": "queued",
                    "lease_owner": None,
                    "lease_expires_at": None,
                    "next_run_at": (now + timedelta(seconds=delay)).isoformat(),
                    "last_error": safe_msg,
                    "updated_at": now_iso,
                }
            ).eq("id", job_id).execute()
            self.save("assessments", owner, {"status": "queued"}, assessment_id)
            return "queued"
        self.db.table("assessment_jobs").update(
            {
                "status": "failed",
                "lease_owner": None,
                "lease_expires_at": None,
                "last_error": safe_msg,
                "updated_at": now_iso,
            }
        ).eq("id", job_id).execute()
        self.save(
            "assessments",
            owner,
            {"status": "failed", "result": {"reason": safe_msg}},
            assessment_id,
        )
        return "failed"

    def cancel_job(self, owner: str, assessment_id: str) -> dict:
        visit = self.get("assessments", owner, assessment_id)
        if visit["status"] not in {"queued", "processing"}:
            raise HTTPException(
                409, "Only queued or processing visits can be cancelled"
            )
        now_iso = _utc_now().isoformat()
        if self.local:
            with self._lock:
                for job in self._read_local_jobs():
                    if (
                        job.get("assessment_id") == assessment_id
                        and job.get("owner") == owner
                    ):
                        job.update(
                            status="cancelled",
                            lease_owner=None,
                            lease_expires_at=None,
                            updated_at=now_iso,
                        )
                        self._write_local_job(job)
                return self.save(
                    "assessments",
                    owner,
                    {
                        "status": "cancelled",
                        "cancelled_at": now_iso,
                        "result": {
                            "reason": "Cancelled by clinician before completion."
                        },
                    },
                    assessment_id,
                )

        self.db.table("assessment_jobs").update(
            {
                "status": "cancelled",
                "lease_owner": None,
                "lease_expires_at": None,
                "updated_at": now_iso,
            }
        ).match({"assessment_id": assessment_id, "owner": owner}).execute()
        return self.save(
            "assessments",
            owner,
            {
                "status": "cancelled",
                "cancelled_at": now_iso,
                "result": {"reason": "Cancelled by clinician before completion."},
            },
            assessment_id,
        )

    def remove_job_for_assessment(self, owner: str, assessment_id: str) -> None:
        if self.local:
            with self._lock:
                for job in self._read_local_jobs():
                    if (
                        job.get("assessment_id") == assessment_id
                        and job.get("owner") == owner
                    ):
                        (self._job_dir() / f"{job['id']}.json").unlink(missing_ok=True)
            return
        self.db.table("assessment_jobs").delete().match(
            {"assessment_id": assessment_id, "owner": owner}
        ).execute()

    def schema_status(self) -> str:
        """Inspect PostgREST OpenAPI metadata only to verify 004/005 migrations."""
        if getattr(self, "local", True):
            return "local"
        supa_url = getattr(self, "_supa_url", "")
        supa_key = getattr(self, "_supa_key", "")
        if not supa_url or not supa_key:
            return "unconfigured"
        now = time.monotonic() if hasattr(self, "_schema_checked_at") else 0.0
        cached = getattr(self, "_schema_cache", None)
        if cached and (
            cached[0] == "complete"
            or (now and now - getattr(self, "_schema_checked_at", 0.0) < 30.0)
        ):
            return cached[0]
        try:
            with httpx.Client(trust_env=False, timeout=3.0) as client:
                resp = client.get(
                    f"{supa_url}/rest/v1/",
                    headers={
                        "apikey": supa_key,
                        "Authorization": f"Bearer {supa_key}",
                        "Accept": "application/openapi+json",
                    },
                )
            if resp.status_code != 200:
                return "unavailable"
            defs = resp.json().get("definitions") or {}
            patient_cols = set((defs.get("patients") or {}).get("properties", {}))
            visit_cols = set((defs.get("assessments") or {}).get("properties", {}))
            ok = (
                "profile" in patient_cols
                and {"diagnosis", "follow_up", "revisions", "guided_key"} <= visit_cols
                and {
                    "workspace_roles",
                    "movement_logs",
                    "camera_links",
                    "report_grants",
                }
                <= set(defs)
            )
            state = "complete" if ok else "migration_required"
        except Exception:
            return "unavailable"
        self._schema_cache = (state,)
        self._schema_checked_at = time.monotonic()
        return state
