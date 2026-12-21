import importlib.util
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

SCRIPT = Path(__file__).resolve().parents[1] / "skills/dev-workspace/scripts/sessions.py"
spec = importlib.util.spec_from_file_location("sessions", SCRIPT)
s = importlib.util.module_from_spec(spec)
spec.loader.exec_module(s)

def line(typ, payload):
    return (json.dumps({"type": typ, "payload": payload}) + "\n").encode()

def user(text):
    return line("event_msg", {"type":"user_message", "message":text})

def assistant(text):
    return line("response_item", {"type":"message", "role":"assistant", "content":[{"type":"output_text","text":text}]})

def log(sid, cwd, *rest):
    return line("session_meta", {"id":sid,"cwd":str(cwd)}) + b"".join(rest)

class Sessions(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name).resolve()
        self.repo = self.root / "repo"
        self.repo.mkdir()
        self.home = self.root / "codex"
        (self.home / "sessions").mkdir(parents=True)
        self.path = self.home / "sessions/session.jsonl"
        self.data = log("a", self.repo, user("Choose JSON"), assistant("Agreed approach"))
        self.path.write_bytes(self.data)

    def test_filter_scope(self):
        other = self.root / "other"
        other.mkdir()
        (self.home / "sessions/b.jsonl").write_bytes(log("b", other, user("private")))
        nested = self.repo / "nested"
        nested.mkdir()
        (nested / ".git").mkdir()
        (self.home / "sessions/c.jsonl").write_bytes(log("c", nested, user("other repo")))
        paths, _ = s.discover(self.home,self.repo,set())
        self.assertEqual(set(paths), {"a"})
        self.assertEqual(s.discover(self.home,self.repo,{"a"})[0], {})

    def test_extract_only_messages(self):
        data = self.data + line("response_item",{"type":"function_call_output","output":"secret"}) + line("response_item",{"type":"message","role":"user","content":[{"type":"input_text","text":"injected"}]})
        b = s.batch(data,s.EMPTY,40000)
        self.assertEqual([m["text"] for m in b["messages"]], ["Choose JSON","Agreed approach"])
        self.assertFalse(b["has_more"])

    def test_resume_and_prefix(self):
        b=s.batch(self.data,s.EMPTY,40000)
        s.checkpoint(self.repo,self.data,"a",b["start"],b["end"])
        appended=self.data+user("New decision")
        new=s.batch(appended,s.read_state(self.repo)["sessions"]["a"],40000)
        self.assertEqual(new["messages"],[{"role":"user","text":"New decision"}])
        with self.assertRaises(ValueError):
            s.batch(self.data.replace(b"Choose",b"Change"),b["end"],40000)
        with self.assertRaises(ValueError):
            s.checkpoint(self.repo,appended,"a",s.EMPTY,new["end"])

    def test_budget_and_incomplete(self):
        b=s.batch(self.data,s.EMPTY,60)
        self.assertTrue(b["has_more"])
        self.assertEqual(len(b["messages"]),1)
        self.path.write_bytes(self.data+b'{"type":')
        self.assertEqual(s.complete_bytes(self.path),self.data)
        with self.assertRaises(ValueError):
            s.batch(self.data,s.EMPTY,1)

    def test_unsupported(self):
        with self.assertRaises(ValueError):
            s.batch(log("a",self.repo,assistant("only assistant")),s.EMPTY,40000)

    def test_git_privacy(self):
        subprocess.run(["git","init","-q",str(self.repo)],check=True)
        b=s.batch(self.data,s.EMPTY,40000)
        with self.assertRaises(ValueError):
            s.checkpoint(self.repo,self.data,"a",b["start"],b["end"])
        (self.repo/".gitignore").write_text("docs/dev-recap.json\n")
        s.checkpoint(self.repo,self.data,"a",b["start"],b["end"])
        self.assertTrue((self.repo/"docs/dev-recap.json").is_file())
        subprocess.run(["git","-C",str(self.repo),"add","-f","docs/dev-recap.json"],check=True)
        with self.assertRaises(ValueError):
            s.checkpoint(self.repo,self.data,"a",b["end"],b["end"])

    def test_cli_roundtrip(self):
        env = dict(os.environ)
        env.pop("CODEX_THREAD_ID",None)
        def run(*args):
            return json.loads(subprocess.check_output([sys.executable,str(SCRIPT),"--repo",str(self.repo),"--home",str(self.home),*args],env=env,text=True))
        self.assertEqual(run("list")["sessions"][0]["session"],"a")
        b=run("read","a")
        self.assertTrue(run("checkpoint","a","--start",json.dumps(b["start"]),"--end",json.dumps(b["end"]))["checkpointed"])
        self.assertEqual(run("list")["sessions"],[])
        self.path.write_bytes(self.data+user("Resume"))
        self.assertEqual(run("read","a")["messages"][0]["text"],"Resume")

    def test_observed_metrics(self):
        data = self.data + line("response_item", {"type":"function_call","name":"shell","arguments":"private"})
        data += line("event_msg", {"type":"token_count","info":{"total_token_usage":{"total_tokens":10}}})
        data += line("event_msg", {"type":"token_count","info":{"total_token_usage":{"total_tokens":20}}})
        data += line("event_msg", {"type":"error","message":"private"})
        m = s.metrics(data)
        self.assertEqual(m["tool_calls_by_name"], {"shell":1})
        self.assertEqual(m["error_events"], 1)
        self.assertEqual(m["latest_reported_total_token_usage"], {"total_tokens":20})
        self.assertIsNone(m["observed_span_seconds"])
        self.assertIsNone(s.metrics(self.data)["latest_reported_total_token_usage"])
        self.assertNotIn("private", json.dumps(m))

    def test_state_symlink(self):
        docs=self.repo/"docs"
        docs.mkdir()
        target=self.root/"outside.json"
        target.write_text('{"version":1,"sessions":{}}')
        try:
            (docs/"dev-recap.json").symlink_to(target)
        except (OSError, NotImplementedError):
            self.skipTest("symlinks unavailable")
        with self.assertRaises(ValueError):
            s.read_state(self.repo)
