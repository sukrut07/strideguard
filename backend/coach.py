import os
"""Local intent selection. Only an approved diagnostic tool name can be returned."""

import json
import re

import httpx
from fastapi import HTTPException
from pydantic import BaseModel, Field

MODEL = "qwen2.5:0.5b"
TOOLS = [
    "angles",
    "tracking",
    "framing",
    "protocol",
    "privacy",
    "results",
    "comparison",
    "unsupported",
]


class Question(BaseModel):
    question: str = Field(min_length=1, max_length=240)


def choose_tool(question: str):
    rules = [
        (
            "unsupported",
            r"risk|diagnos|disease|treat|medicat|falling|safe to|symptom|injur|pain",
        ),
        (
            "privacy",
            r"privac|stor(age|ed|ing)|sav(e|ing)|upload|consent|delet|shar(e|ing)",
        ),
        (
            "framing",
            r"nobody|no person|not detect|cannot see|can't see|position|lighting|too dark|out of frame",
        ),
        ("comparison", r"compar|side.to.side|difference|asymmetr"),
        (
            "results",
            r"result|summary|last trial|performance|how did|score|repetitions|reps|target|my assessment|why.*reject",
        ),
        ("protocol", r"\btug\b|timed up|three metre|3 m|assessment setup|start record"),
    ]
    for tool, pattern in rules:
        if re.search(pattern, question, re.IGNORECASE):
            return {"tool": tool, "model": "Local guide"}
    if os.getenv("VERCEL"):
        raise HTTPException(503, "Local Ollama unavailable here. Use the diagnostic buttons.")
    payload = {
        "model": MODEL,
        "stream": False,
        "options": {"temperature": 0, "num_predict": 24, "num_ctx": 1024},
        "format": {
            "type": "object",
            "properties": {"tool": {"type": "string", "enum": TOOLS}},
            "required": ["tool"],
        },
        "messages": [
            {
                "role": "system",
                "content": """Classify the camera operator's question. Select one tool.
angles: measurements, left or right knee, tilt, degrees.
tracking: landmark counts, visibility, detection rate, FPS, signal quality.
framing: troubleshoot camera, position, lighting, no person, full body, readiness.
protocol: how to start or record the supervised TUG assessment, chair or course setup.
privacy: data, storage, sharing, deleting or consent.
results: questions about completed trials, counts and performance.
comparison: questions comparing left and right tasks.
unsupported: diagnosis, medical advice, risk prediction or unrelated topics.
Return JSON with key tool.""",
            },
            {"role": "user", "content": question},
        ],
    }
    try:
        with httpx.Client(trust_env=False, timeout=25) as client:
            response = client.post("http://127.0.0.1:11434/api/chat", json=payload)
            response.raise_for_status()
            tool = json.loads(response.json()["message"]["content"])["tool"]
            if tool in TOOLS:
                return {"tool": tool, "model": MODEL}
    except (httpx.HTTPError, KeyError, ValueError, TypeError):
        pass
    raise HTTPException(
        503,
        "Local model unavailable. Use the diagnostic buttons or start Ollama and pull qwen2.5:0.5b.",
    )
