"""Durable background job runner with worker leases, heartbeats, retries, and recovery."""

import logging
import os
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from concurrent.futures import TimeoutError as FuturesTimeoutError
from pathlib import Path
from tempfile import NamedTemporaryFile
from uuid import uuid4

from backend.vision.pose import run

logger = logging.getLogger("strideguard.jobs")


class JobManager:
    def __init__(self, get_store):
        self._get_store = get_store
        self._worker_prefix = f"worker-{os.getpid()}-{uuid4().hex[:8]}"
        self._stop = threading.Event()
        self._wake = threading.Event()
        self._thread: threading.Thread | None = None
        self._pool: ThreadPoolExecutor | None = None
        self._inflight = 0
        self._inflight_lock = threading.Lock()
        self._max_workers = max(1, min(4, int(os.getenv("MAX_CONCURRENT_JOBS", "1"))))
        self._timeout_s = max(15, int(os.getenv("JOB_TIMEOUT_SECONDS", "180")))
        self._lease_s = max(60, self._timeout_s + 30)

    def start(self, dispatch: bool = True) -> None:
        if self._thread and self._thread.is_alive():
            return
        self._stop.clear()
        if dispatch and self._pool is None:
            self._pool = ThreadPoolExecutor(
                max_workers=self._max_workers, thread_name_prefix="sg-worker"
            )
        try:
            db = self._get_store()
            recovered = db.reclaim_stale_jobs(startup=True)
            if recovered:
                logger.info("Reclaimed %s stale assessment job(s) on startup", recovered)
        except Exception as exc:
            logger.warning("Startup job recovery skipped: %s", type(exc).__name__)
        if not dispatch:
            return
        self._thread = threading.Thread(
            target=self._dispatch_loop, name="sg-dispatcher", daemon=True
        )
        self._thread.start()

    def process_assessment(self, owner: str, assessment_id: str) -> bool:
        """Synchronously claim and process one queued assessment (used in serverless runtimes)."""
        db = self._get_store()
        worker_id = f"{self._worker_prefix}-sync-{uuid4().hex[:6]}"
        job = db.claim_job_by_assessment(
            owner, assessment_id, worker_id, lease_seconds=self._lease_s
        )
        if not job:
            return False
        self._execute(job, worker_id)
        return True

    def stop(self) -> None:
        self._stop.set()
        self._wake.set()
        if self._thread and self._thread.is_alive():
            self._thread.join(timeout=5.0)
        if self._pool:
            self._pool.shutdown(wait=True, cancel_futures=False)
            self._pool = None
        self._thread = None

    def notify(self) -> None:
        self._wake.set()

    def _active_count(self) -> int:
        with self._inflight_lock:
            return self._inflight

    def _dispatch_loop(self) -> None:
        last_sweep = 0.0
        while not self._stop.is_set():
            try:
                db = self._get_store()
            except Exception:
                self._wake.wait(timeout=2.0)
                self._wake.clear()
                continue

            now = time.monotonic()
            if now - last_sweep >= 10.0:
                last_sweep = now
                try:
                    db.reclaim_stale_jobs(startup=False)
                except Exception as exc:
                    logger.warning("Stale job sweep failed: %s", type(exc).__name__)

            while not self._stop.is_set() and self._active_count() < self._max_workers:
                worker_id = f"{self._worker_prefix}-{uuid4().hex[:6]}"
                try:
                    job = db.claim_next_job(worker_id, lease_seconds=self._lease_s)
                except Exception as exc:
                    logger.warning("Job claim error: %s", type(exc).__name__)
                    break
                if not job:
                    break
                with self._inflight_lock:
                    self._inflight += 1
                assert self._pool is not None
                self._pool.submit(self._run_guarded, job, worker_id)

            self._wake.wait(timeout=0.5)
            self._wake.clear()

    def _run_guarded(self, job: dict, worker_id: str) -> None:
        try:
            self._execute(job, worker_id)
        finally:
            with self._inflight_lock:
                self._inflight -= 1
            self._wake.set()

    def _execute(self, job: dict, worker_id: str) -> None:
        db = self._get_store()
        job_id = job["id"]
        owner = job["owner"]
        assessment_id = job["assessment_id"]
        setup = job["setup"]
        done = threading.Event()

        def heartbeat() -> None:
            while not done.wait(timeout=15.0):
                try:
                    if not db.heartbeat_job(job_id, worker_id, lease_seconds=self._lease_s):
                        break
                except Exception:
                    break

        hb = threading.Thread(target=heartbeat, daemon=True)
        hb.start()
        try:
            with NamedTemporaryFile(suffix=".video") as tmp:
                tmp_path = Path(tmp.name)
                db.video_to_file(owner, assessment_id, tmp_path)
                with ThreadPoolExecutor(max_workers=1) as runner:
                    fut = runner.submit(run, str(tmp_path), setup)
                    result = fut.result(timeout=self._timeout_s)
            state = "rejected" if "reason" in result else "complete"
            committed = db.complete_job(
                job_id, worker_id, owner, assessment_id, state, result
            )
            if committed:
                db.audit(
                    owner,
                    f"assessment.{state}",
                    "assessment",
                    assessment_id,
                    {"attempts": job.get("attempts", 1)},
                )
        except FuturesTimeoutError:
            logger.warning("Assessment %s timed out after %ss", assessment_id, self._timeout_s)
            db.fail_or_retry_job(
                job_id,
                worker_id,
                owner,
                assessment_id,
                "Processing timed out. Upload a shorter or lower-resolution clip.",
                retryable=False,
            )
        except ValueError as exc:
            logger.info("Assessment %s failed validation: %s", assessment_id, exc)
            db.fail_or_retry_job(
                job_id,
                worker_id,
                owner,
                assessment_id,
                "Processing failed. Verify model installation and video encoding.",
                retryable=False,
            )
        except FileNotFoundError:
            db.fail_or_retry_job(
                job_id,
                worker_id,
                owner,
                assessment_id,
                "Recording file is missing from storage.",
                retryable=False,
            )
        except Exception as exc:
            logger.warning(
                "Assessment %s transient processing failure: %s",
                assessment_id,
                type(exc).__name__,
            )
            db.fail_or_retry_job(
                job_id,
                worker_id,
                owner,
                assessment_id,
                "Processing failed due to temporary storage or model error.",
                retryable=True,
            )
        finally:
            done.set()
            hb.join(timeout=1.0)
