"""Optional, stateless analysis of aggregate research observations only."""

from typing import Literal, TypedDict

from pydantic import BaseModel, ConfigDict, Field, model_validator


class Counts(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    total: int = Field(gt=0, le=1000000)
    missing: int = Field(ge=0)
    correct: int = Field(ge=0)

    @model_validator(mode="after")
    def consistent(self):
        if self.correct + self.missing > self.total:
            raise ValueError("Inconsistent counts")
        return self


class Study(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    current: Counts
    previous: Counts | None = None


class Evidence(BaseModel):
    metric: Literal["coverage_percent", "match_percent", "change_points"]
    value: float
    sources: list[str]


class Report(BaseModel):
    calibration: Literal["No confidence scores supplied"]
    observations: list[Evidence]


class State(TypedDict, total=False):
    study: Study
    calibration: str
    facts: list[Evidence]
    verified: list[Evidence]
    report: Report


def calculate(study, metric):
    c = study.current
    if metric == "coverage_percent":
        value = 100 * (c.total - c.missing) / c.total
        refs = ["current.total", "current.missing"]
    else:
        value = 100 * c.correct / c.total
        refs = ["current.correct", "current.total"]
        if metric == "change_points":
            p = study.previous
            if p is None:
                raise ValueError("Missing comparison")
            value -= 100 * p.correct / p.total
            refs.extend(["previous.correct", "previous.total"])
    return Evidence(metric=metric, value=round(value, 2), sources=refs)


def calibration(state):
    return {"calibration": "No confidence scores supplied"}


def quality(state):
    return {"facts": [calculate(state["study"], "coverage_percent")]}


def movement(state):
    return {"facts": [*state["facts"], calculate(state["study"], "match_percent")]}


def comparison(state):
    facts = state["facts"]
    if state["study"].previous:
        facts = [*facts, calculate(state["study"], "change_points")]
    return {"facts": facts}


def validate(state):
    for fact in state["facts"]:
        if fact != calculate(state["study"], fact.metric):
            raise ValueError("Unsupported observation")
    return {"verified": state["facts"]}


def report(state):
    return {
        "report": Report(
            calibration=state["calibration"], observations=state["verified"]
        )
    }


def summarize(study: Study) -> Report:
    from langgraph.graph import StateGraph
    from langsmith import tracing_context

    with tracing_context(enabled=False):
        graph = StateGraph(State)
        graph.add_sequence(
            [calibration, quality, movement, comparison, validate, report]
        )
        graph.set_entry_point("calibration")
        graph.set_finish_point("report")
        return graph.compile().invoke({"study": study})["report"]
