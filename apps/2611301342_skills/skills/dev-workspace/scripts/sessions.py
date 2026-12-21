"""Local-only Codex rollout discovery, bounded extraction, observed metrics and explicit checkpoints."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile

EMPTY = {"offset": 0, "sha256": hashlib.sha256(b"").hexdigest()}

def state_path(repo):
    path = repo / "docs/dev-recap.json"
    if path.is_symlink() or not path.parent.resolve().is_relative_to(repo):
        raise ValueError("Unsafe recap state path")
    return path

def read_state(repo):
    path = state_path(repo)
    if not path.exists():
        return {"version": 1, "sessions": {}}
    state = json.loads(path.read_text(encoding="utf-8"))
    if state.get("version") != 1 or not isinstance(state.get("sessions"), dict):
        raise ValueError("Unsupported recap state")
    return state

def cursor(data, end):
    return {"offset": end, "sha256": hashlib.sha256(data[:end]).hexdigest()}

def check_cursor(data, c):
    end = c["offset"]
    if type(end) is not int or not 0 <= end <= len(data) or (end and data[end-1:end] != b"\n") or cursor(data, end) != c:
        raise ValueError("Session prefix changed or checkpoint invalid; review before resetting")
    return end

def complete_bytes(path):
    data = path.read_bytes()
    return data[:data.rfind(b"\n")+1]

def records(data):
    end = 0
    for line in data.splitlines(keepends=True):
        end += len(line)
        if line.strip():
            obj = json.loads(line)
            if not isinstance(obj, dict):
                raise ValueError("Unsupported rollout record")
            yield end, obj
        else:
            yield end, {}

def metadata(path):
    with path.open("rb") as f:
        obj = json.loads(f.readline())
    if obj.get("type") != "session_meta":
        raise ValueError("Unsupported first rollout record")
    p = obj["payload"]
    if not isinstance(p.get("id"), str) or not isinstance(p.get("cwd"), str):
        raise ValueError("Missing session identity or cwd")
    return p

def in_scope(cwd, repo):
    p = Path(cwd).expanduser()
    if not p.is_absolute():
        return False
    p = p.resolve()
    if not p.is_relative_to(repo):
        return False
    while p != repo:
        if (p / ".git").exists():
            return False
        p = p.parent
    return True

def discover(home, repo, exclude):
    paths, warnings = {}, []
    for folder in (home / "sessions", home / "archived_sessions"):
        if not folder.is_dir():
            continue
        for path in sorted(folder.rglob("*.jsonl")):
            if path.is_symlink() or not path.resolve().is_relative_to(folder.resolve()):
                continue
            try:
                meta = metadata(path)
            except (OSError, ValueError, KeyError, TypeError, AttributeError) as e:
                warnings.append(f"Could not identify rollout {path.name}: {type(e).__name__}")
                continue
            sid = meta["id"]
            if sid in exclude or not in_scope(meta["cwd"], repo):
                continue
            if sid in paths:
                raise ValueError(f"Duplicate session ID {sid}; resolve duplicate logs")
            paths[sid] = path
    return paths, warnings

def message(obj):
    p = obj.get("payload", {})
    if not isinstance(p, dict):
        return None
    if obj.get("type") == "event_msg" and p.get("type") == "user_message":
        text = p.get("message")
        if not isinstance(text, str):
            raise ValueError("Unsupported user_message payload")
        if p.get("images") or p.get("local_images"):
            text += "\n[Image attachment present; not extracted.]"
        return {"role": "user", "text": text} if text.strip() else None
    if obj.get("type") == "response_item" and p.get("type") == "message" and p.get("role") == "assistant":
        text = "\n".join(x["text"] for x in p.get("content", []) if isinstance(x, dict) and x.get("type") == "output_text" and isinstance(x.get("text"), str))
        return {"role": "assistant", "text": text} if text.strip() else None
    return None

def inspect(data):
    user_event, conversational = False, False
    for _, obj in records(data):
        p = obj.get("payload", {})
        if not isinstance(p, dict):
            continue
        user_event |= obj.get("type") == "event_msg" and p.get("type") == "user_message"
        conversational |= obj.get("type") == "response_item" and p.get("type") == "message" and p.get("role") in ("user", "assistant")
    if conversational and not user_event:
        raise ValueError("No user_message events; unsupported or incomplete rollout")

def batch(data, start, max_chars):
    begin = check_cursor(data, start)
    inspect(data)
    out, used, end = [], 0, begin
    for pos, obj in records(data):
        if pos <= begin:
            continue
        msg = message(obj)
        if msg:
            cost = len(json.dumps(msg, ensure_ascii=False))
            if used + cost > max_chars:
                if not out:
                    raise ValueError("Single message exceeds budget; increase --max-chars or review manually")
                break
            out.append(msg)
            used += cost
        end = pos
    return {"start": start, "end": cursor(data, end), "has_more": end < len(data), "messages": out}

def metrics(data):
    """Aggregate observed records without emitting tool arguments or outputs."""
    calls, errors, times = {}, 0, []
    token_usage = None
    for _, obj in records(data):
        p = obj.get("payload", {})
        if not isinstance(p, dict):
            continue
        ts = obj.get("timestamp")
        if isinstance(ts, str):
            try:
                from datetime import datetime
                t = datetime.fromisoformat(ts.replace("Z", "+00:00"))
                if t.tzinfo is not None:
                    times.append(t)
            except ValueError:
                pass
        kind = p.get("type")
        if obj.get("type") == "response_item" and kind in ("function_call", "custom_tool_call"):
            name = p.get("name")
            name = name if isinstance(name, str) else "unknown"
            calls[name] = calls.get(name, 0) + 1
        if obj.get("type") == "event_msg" and kind == "error":
            errors += 1
        if obj.get("type") == "event_msg" and kind == "token_count":
            info = p.get("info")
            if isinstance(info, dict) and isinstance(info.get("total_token_usage"), dict):
                token_usage = {k: v for k, v in info["total_token_usage"].items()
                               if k in ("input_tokens", "cached_input_tokens", "output_tokens",
                                        "reasoning_output_tokens", "total_tokens")
                               and type(v) is int and v >= 0}
    return {"tool_calls_by_name": calls, "error_events": errors,
            "observed_span_seconds": (max(times) - min(times)).total_seconds() if len(times) >= 2 else None,
            "latest_reported_total_token_usage": token_usage}

def save_state(repo, state):
    path = state_path(repo)
    probe = subprocess.run(["git", "-C", str(repo), "rev-parse", "--is-inside-work-tree"], capture_output=True, text=True)
    if probe.returncode == 0:
        ignored = subprocess.run(["git", "-C", str(repo), "check-ignore", "-q", "--", "docs/dev-recap.json"], capture_output=True)
        if ignored.returncode != 0:
            raise ValueError("Ensure docs/dev-recap.json is untracked and ignored before checkpointing")
    path.parent.mkdir(parents=True, exist_ok=True)
    temp = None
    try:
        with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=path.parent, delete=False) as f:
            temp = Path(f.name)
            json.dump(state, f, indent=2)
            f.write("\n")
        os.replace(temp, path)
    finally:
        if temp and temp.exists():
            temp.unlink()

def checkpoint(repo, data, sid, start, end):
    state = read_state(repo)
    if state["sessions"].get(sid, EMPTY) != start:
        raise ValueError("Checkpoint state changed; re-list before processing")
    inspect(data)
    if check_cursor(data, end) < check_cursor(data, start):
        raise ValueError("Checkpoint cannot move backwards")
    state["sessions"][sid] = end
    save_state(repo, state)

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--repo", required=True, type=Path)
    p.add_argument("--home", type=Path, default=Path(os.environ.get("CODEX_HOME", str(Path.home() / ".codex"))))
    p.add_argument("--exclude", action="append", default=[])
    sub = p.add_subparsers(dest="command", required=True)
    sub.add_parser("list")
    r = sub.add_parser("read")
    r.add_argument("session")
    r.add_argument("--max-chars", type=int, default=40000)
    m = sub.add_parser("metrics")
    m.add_argument("session")
    c = sub.add_parser("checkpoint")
    c.add_argument("session")
    c.add_argument("--start", required=True)
    c.add_argument("--end", required=True)
    args = p.parse_args()
    repo = args.repo.resolve(strict=True)
    if not repo.is_dir():
        raise ValueError("Repository must be a directory")
    home = args.home.expanduser().resolve()
    if not any((home / n).is_dir() for n in ("sessions", "archived_sessions")):
        raise ValueError("No local Codex session directories found")
    exclude = set(args.exclude)
    if os.environ.get("CODEX_THREAD_ID"):
        exclude.add(os.environ["CODEX_THREAD_ID"])
    paths, warnings = discover(home, repo, exclude)
    state = read_state(repo)
    if args.command == "list":
        result = []
        for sid, path in paths.items():
            try:
                data = complete_bytes(path)
                start = state["sessions"].get(sid, EMPTY)
                end = check_cursor(data, start)
                if end != len(data):
                    inspect(data)
                    result.append({"session": sid, "remaining_bytes": len(data)-end, "status": "pending"})
            except (OSError, ValueError, KeyError, TypeError) as e:
                result.append({"session": sid, "status": "blocked", "reason": str(e)})
        print(json.dumps({"sessions": result, "warnings": warnings}, indent=2, ensure_ascii=False))
        return
    if args.session not in paths:
        raise ValueError("Session not found in scope or excluded")
    data = complete_bytes(paths[args.session])
    if args.command == "read":
        if args.max_chars < 1:
            raise ValueError("--max-chars must be positive")
        print(json.dumps(batch(data, state["sessions"].get(args.session, EMPTY), args.max_chars), ensure_ascii=False))
    elif args.command == "metrics":
        print(json.dumps(metrics(data), ensure_ascii=False))
    else:
        checkpoint(repo, data, args.session, json.loads(args.start), json.loads(args.end))
        print(json.dumps({"session": args.session, "checkpointed": True}))

if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, KeyError, TypeError, AttributeError) as e:
        print(f"Workspace: {e}", file=sys.stderr)
        sys.exit(1)
