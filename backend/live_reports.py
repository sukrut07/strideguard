"""Versioned, unsigned live observations. Never a source of clinical scores."""

from datetime import datetime
from typing import Annotated, Literal
from uuid import NAMESPACE_URL, UUID, uuid5

from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict, Field, model_validator

from backend.mobility import RULES

Text = Annotated[str, Field(max_length=160)]
Required = Annotated[str, Field(min_length=1, max_length=100, pattern=r"\S")]
Positive = Annotated[float, Field(ge=0.01, le=10000)]
Task = Literal["left", "right", "chair", "bend", "arms"]


# Live v1 includes only movements supported by the camera cycle counters.
PLANS = {
    "Seated review": {"left", "right"},
    "Upper body": {"arms"},
    "Mobility review": {"chair", "arms", "bend"},
    "Parkinson’s follow-up": {"left", "right", "arms"},
    "Stroke recovery": {"arms", "left", "right"},
    "Knee or hip osteoarthritis": {"chair", "bend"},
    "Multiple sclerosis": {"left", "right"},
    "CDC chair stand": {"chair"},
}


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)


class Participant(Input):
    patient: UUID
    label: Required
    age: int = Field(ge=18, le=130)
    support: Literal["seated", "cleared", "adult"]
    operator: Required
    profession: Required
    organization: Text
    consultant: Text
    license: Text
    goal: Required
    limits: Required
    plan: Literal["Seated review", "Mobility review", "Upper body"]
    consent: Literal[True]


class Manual(Input):
    age: int = Field(ge=60, le=94)
    group: Literal["Men", "Women"]
    count: int = Field(ge=0, le=100)
    cutoff: int


class Observation(Input):
    review: Manual | None = None
    task: Task
    mode: Required
    date: datetime
    seconds: int = Field(ge=5, le=120)
    target: int = Field(ge=1, le=100)
    issue: Literal[
        "",
        "Stopped early",
        "Multiple people detected",
        "Insufficient continuous tracking",
    ]
    hits: list[float] = Field(max_length=500)
    range: list[float] = Field(max_length=2)
    trace: list[tuple[float, float]] = Field(max_length=1210)

    @model_validator(mode="after")
    def validate_trial(self):
        if self.task not in PLANS.get(self.mode, set()):
            raise ValueError("Unsupported task for the selected mode")
        if self.mode == "CDC chair stand" and (
            self.seconds != 30 or self.task != "chair"
        ):
            raise ValueError("Invalid chair protocol")
        if self.issue and (self.hits or self.range or self.trace):
            raise ValueError("Withhold interrupted results")
        if not self.issue and (
            len(self.range) != 2 or self.range[0] > self.range[1] or not self.trace
        ):
            raise ValueError("Missing range")
        for times in (self.hits, [t for t, _ in self.trace]):
            if times != sorted(times) or any(
                t < 0 or t > self.seconds + 0.1 for t in times
            ):
                raise ValueError("Invalid session times")
        return self


class Notes(Input):
    distance: Positive | None
    duration: Positive | None
    steps: int | None = Field(ge=1, le=10000)
    exampleWalk: bool = False
    walking: Text
    posture: Text
    symptoms: Text
    next: Text
    notes: str = Field(max_length=600)

    @model_validator(mode="after")
    def walk(self):
        if bool(self.distance) != bool(self.duration) or (
            self.steps and not self.distance
        ):
            raise ValueError("Provide measured distance and independent time together")
        return self


class LiveReport(Input):
    version: Literal["live-1"]
    session: UUID
    person: Participant
    trials: list[Observation] = Field(min_length=1, max_length=9)
    notes: Notes


def save_live(db, owner, body):
    p = body.person
    person = db.get("patients", owner, str(p.patient))
    if person["label"] != p.label:
        raise HTTPException(409, "Confirm the patient code again")
    age = (person.get("profile") or {}).get("age")
    if age is not None and age < 18:
        raise HTTPException(422, "Use guardian observations for minors")
    if (p.age >= 65 and p.support == "adult") or (
        p.support == "seated" and p.plan != "Seated review"
    ):
        raise HTTPException(422, "Confirm individual support requirements")
    if p.plan != "Mobility review" and any(t.mode != p.plan for t in body.trials):
        raise HTTPException(422, "Task outside the confirmed plan")
    for trial in body.trials:
        review = trial.review
        if review and (
            trial.issue
            or trial.mode != "CDC chair stand"
            or review.age != p.age
            or review.cutoff
            != RULES["STEADI-2017-v1"][review.group][(review.age - 60) // 5]
        ):
            raise HTTPException(422, "Invalid manual chair reference")
    key = str(uuid5(NAMESPACE_URL, f"live-1:{owner}:{body.session}"))
    data = body.model_dump(mode="json")
    prior = db.rows("assessments", owner, id=key)
    if prior:
        if (prior[0].get("result") or {}).get("live") != data:
            raise HTTPException(
                409, "Session already saved. Open history to review it."
            )
        return prior[0]
    row = db.save(
        "assessments",
        owner,
        dict(
            id=key,
            patient=str(p.patient),
            reviewed=False,
            status="complete",
            setup={
                "liveVersion": body.version,
                "snapshot": {"label": p.label, "profile": {"age": p.age}},
            },
            result={"live": data, "metrics": {}},
        ),
    )
    try:
        db.record_consent(owner, str(p.patient), key, version=body.version)
    except Exception:
        db.remove("assessments", owner, key)
        raise
    db.audit(owner, "live.save", "assessment", key)
    return row
