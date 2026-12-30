# Diagram 10 — AI Assistant Architecture

**Scope:** Restricted tool-selection pipeline preventing hallucinated angles, clinical diagnoses, or unauthorized record access (`backend/coach.py`, `web/src/app/live/live.tsx`).

```mermaid
flowchart TD
  UserQ["Operator Question (1–240 chars)"] --> ModeCheck{"Explicit Local Demo Mode?"}
  ModeCheck -->|"No (Hosted)"| Offline["HTTP 404 Local Assistant Only (Preset Checks Still Work Client-Side)"]
  ModeCheck -->|"Yes"| PreRules{"Matches Pre-LLM Safety/Guide Regex?"}
  PreRules -->|"Yes"| RuleOut["Return Approved Tool + source: deterministic-rule"]
  PreRules -->|"No"| Ollama["POST Loopback Ollama (qwen2.5:0.5b, JSON Schema Enum)"]
  Ollama -->|"Valid Enum Tool"| LlmOut["Return Approved Tool + source: local-llm"]
  Ollama -->|"Timeout / Offline / Invalid"| Fallback["Deterministic Keyword Fallback (angles, tracking, or unsupported)"]
  Fallback --> FallbackOut["Return Approved Tool + source: deterministic-fallback"]
  RuleOut --> BrowserCalc["Browser explain() Reads Live Reading & Trial State"]
  LlmOut --> BrowserCalc
  FallbackOut --> BrowserCalc
  BrowserCalc --> Display["Display Grounded Guidance + Source Attribution"]
```

## Guardrails
- Neither Ollama nor any rule can generate numeric joint angles, initiate recording, read patient records, or emit diagnoses.
- `OLLAMA_URL` defaults to `http://127.0.0.1:11434/api/chat` and rejects non-loopback hosts unless `ALLOW_REMOTE_OLLAMA=true` is explicitly configured.
