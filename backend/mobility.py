"""Observational rules. Keep prior versions available for historical visits."""

from datetime import date
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, computed_field, model_validator

Text = Annotated[str, Field(max_length=500)]
Rating = Annotated[str, Field(pattern=r"^(?:[0-9]|10|Unknown|Declined)$")]
Side = Literal["Left", "Right", "Both", "Unknown", "Declined"]
RULES = {
    "STEADI-2017-v1": {
        "Men": [14, 12, 12, 11, 10, 8, 7],
        "Women": [12, 11, 10, 10, 9, 8, 4],
    }
}


class Profile(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)
    age: int | None = Field(None, ge=0, le=130)
    measured_on: date | None = None
    gender: Text = ""
    category: Literal["Men", "Women", "Unknown", "Declined"] = "Unknown"
    height: float | None = Field(None, gt=0, le=300)
    weight: float | None = Field(None, gt=0, le=1000)
    hand: Side = "Unknown"
    leg: Side = "Unknown"
    conditions: list[Text] = Field(default_factory=list, max_length=20)
    factors: list[Text] = Field(default_factory=list, max_length=20)
    side: Side = "Unknown"
    aid: Text = ""
    pain: Rating = "Unknown"
    fatigue: Rating = "Unknown"
    falls: Text = ""
    assistance: Text = "Unknown"
    footwear: Text = ""
    restrictions: Text = ""
    observations: Text = ""
    assessment_consent: Literal[True]
    supervised: Literal[True]
    processing: bool = False
    retention: bool = False

    @model_validator(mode="after")
    def valid(self):
        if (
            self.age is not None
            and not self.measured_on
            or self.measured_on
            and self.measured_on > date.today()
        ):
            raise ValueError("Check age measurement date")
        for answers in (self.conditions, self.factors):
            if len(answers) > 1 and set(answers) & {
                "None reported",
                "Unknown",
                "Declined",
            }:
                raise ValueError("Choose a single response when history is unavailable")
        if self.retention and not self.processing:
            raise ValueError("Processing consent required")
        return self

    @computed_field
    @property
    def bmi(self) -> float | None:
        if self.height and self.weight and (self.age or 0) >= 20:
            return round(self.weight / (self.height / 100) ** 2, 1)
        return None


class Context(BaseModel):
    model_config = ConfigDict(
        extra="forbid", allow_inf_nan=False, str_strip_whitespace=True
    )
    test: Literal[
        "TUG",
        "Chair stand",
        "Knee bend",
        "Arm raise",
        "Seated march",
        "Gait",
        "Sit-to-stand",
    ]
    consent: Literal[True]
    supervised: Literal[True]
    suitable: bool
    confirmed: Literal[True]
    standard: bool
    verified: bool
    quality: Literal["Visible", "Obscured", "Manual only", "Uncertain"]
    camera: Text
    pain: Rating
    fatigue: Rating
    aid: Text
    assistance: Text = "Unknown"
    footwear: Text
    changes: Text
    modifications: Text = ""
    age: int | None = Field(None, ge=0, le=130)
    seconds: float | None = Field(None, gt=0, le=86400)
    reps: int | None = Field(None, ge=0, le=10000)
    arms: bool = False
    partial: bool = False
    left_obscured: bool = False
    right_obscured: bool = False
    left: float | None = Field(None, ge=0, le=360)
    right: float | None = Field(None, ge=0, le=360)
    pauses: int | None = Field(None, ge=0)
    consistency: Text = ""
    processing: bool = False
    retention: bool = False

    @model_validator(mode="after")
    def valid(self):
        if not all(
            [
                self.camera,
                self.pain,
                self.fatigue,
                self.aid,
                self.footwear,
                self.changes,
            ]
        ):
            raise ValueError("Complete conditions")
        if (
            self.suitable
            and self.test == "Chair stand"
            and self.reps is None
            and not self.arms
        ):
            raise ValueError("Count required")
        if (
            self.suitable
            and self.verified
            and self.test == "TUG"
            and self.seconds is None
        ):
            raise ValueError("Stopwatch required")
        if (
            self.suitable
            and self.test != "Chair stand"
            and not (self.test == "TUG" and self.processing and self.retention)
            and all(x is None for x in [self.seconds, self.reps, self.left, self.right])
        ):
            raise ValueError("Measurement required")
        return self


def snapshot(patient, c):
    return dict(
        context=c.model_dump()
        if c.suitable
        else c.model_dump()
        | dict(
            seconds=None, reps=None, pauses=None, left=None, right=None, verified=False
        ),
        snapshot={k: patient.get(k) for k in ("label", "history", "profile")},
        version="STEADI-2017-v1",
    )


def interpret(row):
    s = row["setup"]
    c = s.get("context")
    if not c:
        return None
    p = s["snapshot"]["profile"] or {}
    test = c["test"]
    standard = c["standard"] and not c["modifications"]
    reviewed = row["status"] == "complete" and row.get("reviewed", False)
    q = c["quality"]
    if row["status"] in ("failed", "rejected"):
        q = "Obscured"
    state = "STANDARD" if standard else "MODIFIED"
    limits = []
    if q == "Obscured":
        state = "INSUFFICIENT_TRACKING"
        limits.append(
            "Camera measurements withheld. Check framing, lighting and joint visibility."
        )
    elif (
        q == "Uncertain"
        or not c["verified"]
        or c["left_obscured"]
        or c["right_obscured"]
    ):
        state = "MANUAL_REVIEW_REQUIRED"
    if q == "Uncertain":
        limits.append("Check camera evidence manually before using estimated ranges.")
    if not c["suitable"]:
        state = "DEFERRED"
    if "Prosthetic limb" in p.get("factors", []):
        limits.append(
            "Manually verify affected joint estimates and reference applicability against the reported history."
        )
    if not c["verified"] and c["suitable"]:
        limits.append("Measurements are provisional pending independent verification.")
    values = {}
    if c["suitable"]:
        if c["seconds"]:
            values["Duration (s)"] = c["seconds"]
        if c["reps"] is not None:
            values["Steps" if test == "Gait" else "Repetitions"] = c["reps"]
        if c["pauses"] is not None:
            values["Pauses"] = c["pauses"]
        if test == "Gait" and c["reps"] and c["seconds"]:
            values["Steps/min"] = round(60 * c["reps"] / c["seconds"], 2)
            values["Mean seconds/step"] = round(c["seconds"] / c["reps"], 3)
        if q == "Visible":
            for k in ("left", "right"):
                if c.get(k + "_obscured"):
                    limits.append(
                        k.capitalize() + " range withheld due to obscured landmarks"
                    )
                elif c[k] is not None:
                    values[k + " range (°)"] = c[k]
            if all(k + " range (°)" in values for k in ("left", "right")):
                values["Left minus right (°)"] = round(c["left"] - c["right"], 2)
        if test == "Chair stand" and standard:
            values["CDC count"] = 0 if c["arms"] else c["reps"] + int(c["partial"])
    camera_values = {}
    if c["suitable"] and q == "Visible" and row["status"] == "complete" and "mime" in s:
        camera_values = (
            (row.get("result") or {}).get("metrics") or row.get("metrics") or {}
        )
        if camera_values:
            limits.append(
                "Video timing uses the entered Go cue and estimated seat contact. Only a verified stopwatch time supports screening."
            )
    age = c["age"]
    cat = p.get("category")
    source = None
    observation = None
    if not c["suitable"]:
        limits.append("Deferred by supervisor")
    elif not standard:
        limits.append("Modified protocol. Raw observations only.")
    elif not reviewed or not c["verified"]:
        limits.append("Independent verification and signed review required")
    elif test == "TUG" and not s.get("measured", True):
        limits.append("Walking distance was not confirmed")
    elif test == "TUG" and age is not None and age >= 65:
        source = "TUG"
        observation = (
            "At or above" if c["seconds"] >= 12 else "Below"
        ) + " the 12 s screening threshold. Review with other findings."
    elif (
        test == "Chair stand"
        and age is not None
        and 60 <= age <= 94
        and cat in RULES[s["version"]]
    ):
        source = "30Sec"
        cutoff = RULES[s["version"]][cat][(age - 60) // 5]
        observation = (
            "Below" if values["CDC count"] < cutoff else "At or above"
        ) + f" the lower reference boundary of {cutoff} stands."
    else:
        limits.append("No supported reference for this task, age or category")
    purpose = {
        "TUG": "Functional mobility from Go until seated again",
        "Chair stand": "Lower-limb strength and endurance during repeated standing",
        "Knee bend": "Observed knee movement",
        "Arm raise": "Observed upper-limb elevation",
        "Seated march": "Seated movement coordination",
        "Gait": "Walking rhythm across the recorded interval",
        "Sit-to-stand": "Functional transfer from sitting to standing",
    }[test]
    return dict(
        purpose=purpose,
        camera_estimates=camera_values,
        assessment_type=test,
        measured_values=values,
        measurement_source="Clinician entry and MediaPipe estimates"
        if camera_values
        else "Clinician entry",
        protocol_status="Standard" if standard else "Modified",
        quality_status=q,
        applicability=state,
        reference_observation=observation,
        reference_eligibility=bool(source),
        reference_source=f"https://www.cdc.gov/steadi/media/pdfs/STEADI-Assessment-{source}-508.pdf"
        if source
        else None,
        reference_version=s["version"],
        observations=[f"{k} · {v}" for k, v in values.items()]
        + ([observation] if observation else []),
        confounding_factors=p.get("factors", []),
        limitations=limits,
        previous_visit_comparison=s.get("comparison"),
        review_status="Rejected"
        if row["status"] == "rejected"
        else "Signed"
        if reviewed
        else "Pending",
        clinician_notes=row.get("notes"),
    )


def compare(a, b):
    x, y = interpret(a), interpret(b)
    if not x or not y or x["assessment_type"] != y["assessment_type"]:
        return None
    changes = [
        k
        for k, v in b["setup"]["context"].items()
        if k
        in (
            "assistance",
            "aid",
            "camera",
            "pain",
            "footwear",
            "fatigue",
            "changes",
            "modifications",
            "quality",
            "standard",
        )
        and a["setup"]["context"].get(k) != v
    ]
    if x["confounding_factors"] != y["confounding_factors"]:
        changes.append("factors")
    result = {
        "current_date": b["created_at"],
        "changed": changes,
        "date": a["created_at"],
        "metrics": {},
    }
    if (
        set(changes) & {"standard", "modifications", "aid", "assistance"}
        or not all(r["setup"]["context"]["suitable"] for r in (a, b))
        or not all(r["setup"]["context"]["verified"] for r in (a, b))
    ):
        return result

    def measures(info):
        return info["measured_values"] | {
            "Video · " + k: v for k, v in info["camera_estimates"].items()
        }

    prior = measures(x)
    for k, v in measures(y).items():
        if k.startswith("Video · ") and {"camera", "factors"} & set(changes):
            continue
        if k.endswith("(°)"):
            if "camera" in changes or "factors" in changes:
                continue
        old = prior.get(k)
        if old is not None:
            result["metrics"][k] = dict(
                previous=old,
                current=v,
                delta=round(v - old, 3),
                percent=round((v - old) * 100 / old, 2)
                if old > 0 and k != "Left minus right (°)"
                else None,
            )
    return result
