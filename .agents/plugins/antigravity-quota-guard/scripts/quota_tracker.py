#!/usr/bin/env python3
"""
Antigravity Quota Guard — Real-time chat & rolling-window usage tracker.
Reads camelCase hook JSON on stdin and emits strict protojson-compatible output on stdout.
"""

import json
import os
import sys
import time
from pathlib import Path

AVG_CONTEXT_TOKENS = int(os.environ.get("AVG_CONTEXT_TOKENS", "180000"))
AVG_SESSION_TURNS = int(os.environ.get("AVG_SESSION_TURNS", "45"))
WARN_THRESHOLD = float(os.environ.get("WARN_THRESHOLD", "0.75"))
HANDOFF_THRESHOLD = float(os.environ.get("HANDOFF_THRESHOLD", "0.85"))
TOKENS_PER_TOOL_CALL = int(os.environ.get("TOKENS_PER_TOOL_CALL", "1200"))

FIVE_HOURS_SEC = 5 * 3600
ONE_DAY_SEC = 24 * 3600


def get_state_path() -> Path:
    plugin_data = os.environ.get("PLUGIN_DATA", "").strip()
    if plugin_data:
        base = Path(plugin_data)
    else:
        base = Path(__file__).resolve().parent.parent / "data"
    base.mkdir(parents=True, exist_ok=True)
    return base / "usage_state.json"


def load_state(state_path: Path) -> dict:
    if state_path.exists():
        try:
            data = json.loads(state_path.read_text(encoding="utf-8"))
            if isinstance(data, dict):
                data.setdefault("sessions", {})
                data.setdefault("turnTimestamps", [])
                return data
        except Exception:
            pass
    return {"sessions": {}, "turnTimestamps": []}


def save_state(state_path: Path, state: dict, now: float) -> None:
    # Prune rolling timestamps older than 24h and stale sessions older than 7 days
    state["turnTimestamps"] = [t for t in state.get("turnTimestamps", []) if now - t <= ONE_DAY_SEC]
    sessions = state.get("sessions", {})
    stale_keys = [k for k, v in sessions.items() if now - v.get("updatedAt", now) > 7 * ONE_DAY_SEC]
    for k in stale_keys:
        del sessions[k]

    tmp = state_path.with_suffix(".tmp.json")
    tmp.write_text(json.dumps(state, indent=2, ensure_ascii=False), encoding="utf-8")
    os.replace(tmp, state_path)


def estimate_tokens(session: dict, transcript_path: str) -> int:
    # Prefer actual transcript.jsonl file size when present on disk
    transcript_tokens = 0
    if transcript_path:
        tp = Path(transcript_path)
        if tp.exists():
            try:
                transcript_tokens = int(tp.stat().st_size / 3.8)
            except Exception:
                transcript_tokens = 0

    heuristic_tokens = int(
        session.get("inputChars", 0) / 3.8
        + session.get("turns", 0) * 900
        + session.get("toolCalls", 0) * TOKENS_PER_TOOL_CALL
    )
    return max(transcript_tokens, heuristic_tokens)


def compute_metrics(session: dict, state: dict, transcript_path: str, now: float) -> dict:
    tokens = estimate_tokens(session, transcript_path)
    turns = int(session.get("turns", 0))
    tool_calls = int(session.get("toolCalls", 0))

    token_ratio = tokens / max(1, AVG_CONTEXT_TOKENS)
    turn_ratio = turns / max(1, AVG_SESSION_TURNS)
    pct_ratio = max(token_ratio, turn_ratio)
    pct_int = min(100, int(round(pct_ratio * 100)))

    ts_list = state.get("turnTimestamps", [])
    win_5h = sum(1 for t in ts_list if now - t <= FIVE_HOURS_SEC)
    win_24h = sum(1 for t in ts_list if now - t <= ONE_DAY_SEC)

    tokens_k = max(1, round(tokens / 1000)) if tokens > 0 else 0
    limit_k = round(AVG_CONTEXT_TOKENS / 1000)

    meter = (
        f"[Antigravity Quota Guard: ~{pct_int}% usado | "
        f"{turns}/{AVG_SESSION_TURNS} turnos | "
        f"~{tokens_k}k/{limit_k}k tokens | "
        f"{tool_calls} tools | Ventana 5h: {win_5h} | Hoy: {win_24h}]"
    )
    return {
        "tokens": tokens,
        "turns": turns,
        "toolCalls": tool_calls,
        "pctRatio": pct_ratio,
        "pctInt": pct_int,
        "win5h": win_5h,
        "win24h": win_24h,
        "meter": meter,
    }


def main() -> int:
    raw = sys.stdin.read().strip()
    if not raw:
        print("{}")
        return 0

    try:
        payload = json.loads(raw)
    except Exception:
        print("{}")
        return 0

    event = payload.get("hookEventName", "")
    conv_id = payload.get("conversationId") or "default-session"
    transcript_path = payload.get("transcriptPath") or ""
    last_input = payload.get("lastUserInput") or ""
    now = time.time()

    state_path = get_state_path()
    state = load_state(state_path)
    sessions = state["sessions"]

    session = sessions.setdefault(
        conv_id,
        {
            "createdAt": now,
            "updatedAt": now,
            "turns": 0,
            "toolCalls": 0,
            "inputChars": 0,
            "lastNotifiedBucket": -1,
            "handoffTriggered": False,
        },
    )
    session["updatedAt"] = now

    if event == "SessionStart":
        metrics = compute_metrics(session, state, transcript_path, now)
        save_state(state_path, state, now)
        print(
            json.dumps(
                {
                    "injectSteps": [
                        {
                            "systemMessage": {
                                "systemMessage": (
                                    f"{metrics['meter']} Medidor activo. "
                                    f"Umbral alerta: {int(WARN_THRESHOLD * 100)}%, "
                                    f"traspaso automático: {int(HANDOFF_THRESHOLD * 100)}%."
                                )
                            }
                        }
                    ]
                },
                ensure_ascii=False,
            )
        )
        return 0

    if event == "PostToolUse":
        session["toolCalls"] = int(session.get("toolCalls", 0)) + 1
        save_state(state_path, state, now)
        print("{}")
        return 0

    if event == "PreInvocation":
        inv_num = int(payload.get("invocationNum", 0))
        if inv_num == 0:
            session["turns"] = int(session.get("turns", 0)) + 1
            session["inputChars"] = int(session.get("inputChars", 0)) + len(last_input)
            state["turnTimestamps"].append(now)

            metrics = compute_metrics(session, state, transcript_path, now)
            pct = metrics["pctRatio"]
            msg = metrics["meter"]
            if pct >= HANDOFF_THRESHOLD:
                msg += (
                    " ⚠️ UMBRAL DE TRASPASO ALCANZADO (>=85%). "
                    "Al finalizar este turno, genera HANDOFF_CONTINUAR.md y el bloque resumen para nuevo chat."
                )
            elif pct >= WARN_THRESHOLD:
                msg += " ⚡ Consumo elevado (>=75%): prepara cierre o resumen pronto."

            save_state(state_path, state, now)
            print(
                json.dumps(
                    {
                        "injectSteps": [
                            {
                                "systemMessage": {
                                    "systemMessage": msg,
                                }
                            }
                        ]
                    },
                    ensure_ascii=False,
                )
            )
            return 0

        save_state(state_path, state, now)
        print(json.dumps({"injectSteps": []}))
        return 0

    if event == "Stop":
        metrics = compute_metrics(session, state, transcript_path, now)
        pct = metrics["pctRatio"]
        continuation_active = bool(payload.get("continuationActive", False))
        term_reason = payload.get("terminationReason", "NO_TOOL_CALL")

        if (
            pct >= HANDOFF_THRESHOLD
            and not session.get("handoffTriggered", False)
            and not continuation_active
            and term_reason == "NO_TOOL_CALL"
        ):
            session["handoffTriggered"] = True
            save_state(state_path, state, now)
            print(
                json.dumps(
                    {
                        "decision": "continue",
                        "reason": (
                            f"⚠️ {metrics['meter']} Se alcanzó el límite promedio configurable "
                            f"({int(HANDOFF_THRESHOLD * 100)}%). Genera ahora el archivo HANDOFF_CONTINUAR.md "
                            "siguiendo el skill `handoff-resumen` y muestra el bloque resumen listo para copiar en un nuevo chat."
                        ),
                    },
                    ensure_ascii=False,
                )
            )
            return 0

        save_state(state_path, state, now)
        print("{}")
        return 0

    save_state(state_path, state, now)
    print("{}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
