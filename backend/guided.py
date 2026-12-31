"""Guided session contracts. Client observations never confer clinical authority."""

import os
from typing import Literal
from uuid import NAMESPACE_URL, UUID, uuid5

from fastapi import Depends, HTTPException, Request
from postgrest.exceptions import APIError
from pydantic import BaseModel, ConfigDict, Field, model_validator

from .research_summary import Report, Study, summarize

Role = Literal["personal", "trainer", "guardian", "clinical", "research"]
Task = Literal[
    "arms",
    "rightArm",
    "leftArm",
    "left",
    "right",
    "chair",
    "bend",
    "posture",
    "observe",
]
NAMES = dict(
    arms="Bilateral arm raise",
    leftArm="Left arm raise",
    rightArm="Right arm raise",
    chair="Chair rise",
    bend="Knee bend",
    left="Left seated march",
    right="Right seated march",
    posture="Standing posture",
    observe="Natural movement",
)


class Strict(BaseModel):
    model_config = ConfigDict(
        extra="forbid", str_strip_whitespace=True, allow_inf_nan=False
    )


class Choice(Strict):
    role: Role
    details: str = Field("", max_length=500)


class Intake(Strict):
    role: Role
    patient: UUID | None = None
    label: str = Field(min_length=1, max_length=80)
    age: int = Field(ge=0, le=130)
    months: int = Field(0, ge=0, le=11)
    height: float | None = Field(None, ge=1, le=300)
    weight: float | None = Field(None, gt=0, le=1000)
    goal: Literal["upper", "seated", "lower", "posture", "observe"]
    factors: str = Field(min_length=1, max_length=500)
    restrictions: str = Field(min_length=1, max_length=500)
    avoid: list[
        Literal["standing", "rightArm", "leftArm", "left", "right", "chair", "bend"]
    ] = Field(default_factory=list, max_length=7)
    occupation: str = Field("", max_length=120)
    pain: int | None = Field(None, ge=0, le=10)
    fatigue: int | None = Field(None, ge=0, le=10)
    consent: Literal[True]
    authorized: Literal[True]
    modified: str = Field("", max_length=300)
    clearance: Literal["proceed", "review", "defer"]

    @model_validator(mode="after")
    def valid(self):
        if (self.role == "clinical") != bool(self.patient):
            raise ValueError("Check participant")
        if self.role == "guardian" and self.age >= 18:
            raise ValueError("Child observation only")
        if self.role == "personal" and self.label != "Self":
            raise ValueError("Self only")
        return self


def plan(i):
    def result(state, why, steps=()):
        return dict(version="guided-1", state=state, reason=why, steps=list(steps))

    if i.clearance == "defer":
        return result("DEFERRED", "Session deferred. No camera will start.")
    if i.role == "research":
        return result("UNSUPPORTED", "Research tools use isolated fixtures.")
    if i.age < 18:
        if i.role == "guardian":
            return result(
                "OBSERVATION_ONLY",
                "Document spontaneous movement only. No recording or adult scoring.",
                ["observe"],
            )
        return result(
            "UNSUPPORTED", "Use guardian observations for participants under 18."
        )
    if i.clearance == "review" or (i.modified and i.role != "clinical"):
        return result(
            "REQUIRES_CLINICIAN_REVIEW",
            "Resolve restrictions with a clinician before continuing.",
        )
    if i.goal == "lower" and i.role not in ("trainer", "clinical"):
        return result(
            "REQUIRES_SUPERVISION",
            "Lower-body trials in this library require a supervising professional.",
        )
    steps = {
        "upper": ["rightArm", "leftArm", "arms"],
        "seated": ["left", "right"],
        "lower": ["chair", "bend"],
        "posture": ["posture"],
    }.get(i.goal, [])
    excluded = set(i.avoid)
    if "standing" in excluded:
        excluded.update(["chair", "bend", "posture"])
    if excluded & {"leftArm", "rightArm"}:
        excluded.add("arms")
    omitted = [t for t in steps if t in excluded]
    if omitted:
        remaining = [t for t in steps if t not in excluded]
        reason = (
            "Excluded by reported restrictions: "
            + ", ".join(NAMES[t] for t in omitted)
            + "."
        )
        if not remaining or i.role != "clinical" or not i.modified:
            return result(
                "REQUIRES_CLINICIAN_REVIEW",
                reason
                + " Select another goal or request professional review. Clinical modifications require a recorded reason.",
            )
        return result(
            "MODIFIED_PROTOCOL",
            reason + " Supervisor must confirm the remaining steps.",
            remaining,
        )
    if not steps:
        return result("UNSUPPORTED", "Choose an adult movement goal.")
    return result(
        "MODIFIED_PROTOCOL" if i.modified else "AVAILABLE",
        "Selected for your goal after operator confirmation. No standard reference or medical clearance.",
        steps,
    )


class Step(Strict):
    task: Task
    outcome: Literal["completed", "skipped", "unreliable", "manual"]
    seconds: float = Field(ge=0, le=86400)
    note: str = Field("", max_length=500)
    frames: int = Field(0, ge=0)
    valid: int = Field(0, ge=0)
    tilt: float | None = Field(None, ge=-180, le=180)
    attempt: UUID

    @model_validator(mode="after")
    def quality(self):
        if self.valid > self.frames:
            raise ValueError("Invalid sample count")
        if self.outcome == "completed":
            if (
                self.task == "observe"
                or self.seconds <= 0
                or self.valid < 4
                or self.valid < self.frames * 0.85
            ):
                raise ValueError("Insufficient evidence")
            if (self.task == "posture") != (self.tilt is not None):
                raise ValueError("Check posture evidence")
        elif not self.note or self.tilt is not None:
            raise ValueError("Reason required")
        return self


class Session(Strict):
    intake: Intake
    steps: list[Step] = Field(min_length=1, max_length=6)
    camera: Literal["user", "environment", "phone", "manual"]
    confirmed: Literal[True]

    @model_validator(mode="after")
    def valid(self):
        if [s.task for s in self.steps] != plan(self.intake)["steps"] or len(
            set(s.attempt for s in self.steps)
        ) != len(self.steps):
            raise ValueError("Plan mismatch")
        if self.intake.role == "guardian" and (
            self.camera != "manual" or self.steps[0].outcome != "manual"
        ):
            raise ValueError("Observation only")
        if self.camera == "manual" and any(
            s.outcome == "completed" for s in self.steps
        ):
            raise ValueError("Camera required")
        return self


def render(body):
    rows = []
    for s in body.steps:
        name = NAMES[s.task]
        if s.outcome == "completed":
            clinical = (
                f"Projected trunk inclination {s.tilt}°"
                if s.tilt is not None
                else "One complete cycle detected"
            )
            plain = (
                f"The camera estimated a trunk angle of {s.tilt}° from vertical."
                if s.tilt is not None
                else "The camera saw one full movement and return."
            )
        else:
            clinical = s.outcome.capitalize()
            plain = {
                "manual": "Recorded by the observer.",
                "unreliable": "The camera could not confirm this movement.",
                "skipped": "This step was skipped.",
            }[s.outcome]
        rows.append(
            dict(**s.model_dump(mode="json"), name=name, clinical=clinical, plain=plain)
        )
    return dict(
        **body.model_dump(mode="json", exclude={"steps"}),
        steps=rows,
        plan=plan(body.intake),
    )


def install_guided(app, identity, auth, store):
    def access(request, owner, role):
        db = store()
        if role == "clinical":
            auth(request, request.headers.get("authorization", ""))
        elif role == "research":
            if (
                not db.local
                and (request.state.account.app_metadata or {}).get("role")
                != "researcher"
            ):
                raise HTTPException(403, "Research approval pending")
        elif not db.rows("workspace_roles", owner, role=role):
            raise HTTPException(403, "Select this workspace first")

    @app.post("/research/summary", response_model=Report)
    def research_summary(request: Request, body: Study, owner=Depends(identity)):
        access(request, owner, "research")
        if os.getenv("STRIDEGUARD_RESEARCH_SUMMARY") != "true":
            raise HTTPException(404, "Research summaries disabled")
        try:
            return summarize(body)
        except ImportError:
            raise HTTPException(503, "Research dependencies unavailable") from None

    @app.get("/identity")
    def roles(request: Request, owner=Depends(identity)):
        db = store()
        clinical = db.local or db.is_verified_clinician(request.state.account)
        research = (
            db.local
            or (request.state.account.app_metadata or {}).get("role") == "researcher"
        )
        try:
            selected_roles = [r["role"] for r in db.rows("workspace_roles", owner)]
        except APIError as exc:
            if exc.code != "PGRST205":
                raise
            selected_roles = []
        return dict(
            clinical=clinical,
            research=research,
            roles=selected_roles,
        )

    @app.post("/identity")
    def choose(body: Choice, owner=Depends(identity)):
        db = store()
        if not db.rows("workspace_roles", owner, role=body.role):
            db.save("workspace_roles", owner, body.model_dump())
            db.audit(owner, "role.request", "auth")
        return {"ok": True}

    @app.post("/guided/plan")
    def recommend(request: Request, body: Intake, owner=Depends(identity)):
        access(request, owner, body.role)
        if body.patient:
            store().get("patients", owner, str(body.patient))
        return plan(body)

    @app.post("/guided")
    def save(request: Request, body: Session, owner=Depends(identity)):
        db = store()
        i = body.intake
        access(request, owner, i.role)
        key = str(body.steps[0].attempt)
        table = "assessments" if i.patient else "movement_logs"
        # Before migration 005, use the existing primary key for retry safety.
        # Include the owner so a shared attempt ID cannot collide across accounts.
        legacy_id = str(uuid5(NAMESPACE_URL, f"strideguard:guided:{owner}:{key}"))
        legacy = False
        try:
            prior = db.rows(table, owner, guided_key=key)
        except APIError as exc:
            if (
                not i.patient
                or exc.code not in {"42703", "PGRST204"}
                or "guided_key" not in str(exc.message)
            ):
                raise
            legacy = True
            prior = []
        if i.patient and not prior:
            prior = db.rows(table, owner, id=legacy_id)
        if prior:
            if (
                i.patient
                and str(i.patient) != prior[0]["patient"]
                or not i.patient
                and prior[0]["role"] != i.role
            ):
                raise HTTPException(409, "Already submitted")
            return db.get(table, owner, prior[0]["id"])
        data = render(body)
        if i.patient:
            person = db.get("patients", owner, str(i.patient))
            data["intake"]["label"] = person["label"]
            setup = dict(
                snapshot={k: person.get(k) for k in ("label", "history", "profile")},
                guided=data,
            )
            row = db.save(
                "assessments",
                owner,
                dict(
                    **({"id": legacy_id} if legacy else {"guided_key": key}),
                    patient=str(i.patient),
                    setup=setup,
                    status="complete",
                    reviewed=False,
                    result={"metrics": {}},
                ),
            )
            try:
                db.record_consent(owner, str(i.patient), row["id"], version="guided-v1")
            except Exception:
                db.remove("assessments", owner, row["id"])
                raise
        else:
            if i.role == "guardian" and not db.local:
                raise HTTPException(
                    403, "Child storage disabled. Print the local observation instead."
                )
            row = db.save(
                "movement_logs", owner, dict(role=i.role, data=data, guided_key=key)
            )
        db.audit(owner, "guided.save", "assessment", row["id"])
        return row

    @app.get("/guided/{role}")
    def history(request: Request, role: Role, owner=Depends(identity)):
        access(request, owner, role)
        return store().rows("movement_logs", owner, role=role)

    @app.delete("/guided/{role}/{id}")
    def remove(request: Request, role: Role, id: UUID, owner=Depends(identity)):
        access(request, owner, role)
        db = store()
        if not db.rows("movement_logs", owner, role=role, id=str(id)):
            raise HTTPException(404, "Unavailable")
        db.remove("movement_logs", owner, str(id))
        db.audit(owner, "guided.withdraw", "assessment", str(id))
        return {"ok": True}

    @app.post("/guided/share/{id}/{recipient}")
    def share(id: UUID, recipient: UUID, owner=Depends(identity)):
        db = store()
        row = db.get("movement_logs", owner, str(id))
        if (
            row["role"] != "personal"
            or db.local
            or not db.db.table("clinicians")
            .select("user_id")
            .eq("user_id", str(recipient))
            .execute()
            .data
        ):
            raise HTTPException(404, "Use a registered clinician's sharing ID")
        if not db.rows(
            "report_grants", owner, report=str(id), recipient=str(recipient)
        ):
            db.save(
                "report_grants", owner, dict(report=str(id), recipient=str(recipient))
            )
            db.audit(owner, "report.share", "assessment", str(id))
        return {"ok": True}

    @app.delete("/guided/share/{id}/all")
    def revoke(id: UUID, owner=Depends(identity)):
        db = store()
        for grant in db.rows("report_grants", owner, report=str(id)):
            db.remove("report_grants", owner, grant["id"])
        db.audit(owner, "report.revoke", "assessment", str(id))
        return {"ok": True}

    @app.get("/inbox")
    def inbox(owner=Depends(auth)):
        db = store()
        if db.local:
            return {"id": None, "items": []}
        try:
            grants = (
                db.db.table("report_grants")
                .select("report,created_at,movement_logs(data)")
                .eq("recipient", owner)
                .execute()
                .data
            )
        except APIError as exc:
            if exc.code != "PGRST205":
                raise
            grants = []
        return {
            "id": owner,
            "items": [
                dict(
                    id=g["report"],
                    created_at=g["created_at"],
                    data=g["movement_logs"]["data"],
                )
                for g in grants
                if g["movement_logs"]
            ],
        }

    @app.delete("/identity")
    def erase(request: Request, owner=Depends(identity)):
        db = store()
        if db.local or request.headers.get("x-confirm-delete") != "delete":
            raise HTTPException(403, "Confirm account deletion")
        if db.rows("patients", owner):
            raise HTTPException(
                409,
                "Remove clinical records and recordings through the patient directory first.",
            )
        db.db.auth.admin.delete_user(owner)
        return {"deleted": True}
