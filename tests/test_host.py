"""The helper (extension/helper/host.py), run the way Chrome runs it, with a pretend Claude Code."""
import json
import os
import struct
import subprocess
import sys
import tempfile
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HOST = os.path.join(ROOT, "extension", "helper", "host.py")
FAKE = os.path.join(ROOT, "tests", "fake-claude")


def frame(data):
    raw = json.dumps(data).encode()
    return struct.pack("=I", len(raw)) + raw


def unframe(raw):
    size = struct.unpack("=I", raw[:4])[0]
    assert len(raw) == 4 + size, "one answer, nothing else on stdout"
    return json.loads(raw[4:].decode("utf-8"))


class Host(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.log = os.path.join(self.tmp.name, "log.jsonl")
        fake = FAKE
        if os.name == "nt":  # like npm's claude.cmd: Windows starts it through cmd.exe
            fake = os.path.join(self.tmp.name, "claude.cmd")
            with open(fake, "w", encoding="utf-8") as f:
                f.write(f'@"{sys.executable}" "{FAKE}" %*\r\n')
        self.env = dict(os.environ, FOURLII_CLAUDE=fake, FAKE_LOG=self.log, HOME=self.tmp.name)

    def tearDown(self):
        self.tmp.cleanup()

    def ask(self, data, **env):
        done = subprocess.run([sys.executable, HOST, "chrome-extension://x/"], input=frame(data) if data is not None else b"",
                              capture_output=True, env=dict(self.env, **env), timeout=30)
        self.assertEqual(done.returncode, 0, done.stderr)
        return unframe(done.stdout) if done.stdout else None

    def calls(self):
        with open(self.log, encoding="utf-8") as f:
            return [json.loads(line) for line in f]

    def test_hello(self):
        got = self.ask({"kind": "hello"})
        self.assertEqual(got["ok"], True)
        self.assertEqual(got["claude"], True)

    def test_hello_without_claude(self):
        got = self.ask({"kind": "hello"}, FOURLII_CLAUDE="/nowhere", PATH="/usr/bin:/bin")
        self.assertEqual(got, {**got, "ok": True, "claude": False})

    def test_summary(self):
        got = self.ask({"kind": "summary", "title": "Tea", "site": "tea.example", "text": "Tea is a drink. " * 20})
        self.assertTrue(got["ok"])
        self.assertNotIn("**", got["text"])  # plain text in the panel
        call = self.calls()[0]
        args = call["args"]
        # no tools, no settings, no MCP, no saved session, in an empty folder
        self.assertEqual(args[args.index("--tools") + 1], "")
        self.assertEqual(args[args.index("--setting-sources") + 1], "")
        for flag in ("--strict-mcp-config", "--no-session-persistence", "--disable-slash-commands", "-p"):
            self.assertIn(flag, args)
        self.assertEqual(args[args.index("--model") + 1], "sonnet")
        self.assertEqual(call["files"], ["system.txt"])
        self.assertIn("<page>\nTea is a drink.", call["prompt"])
        self.assertIn("Website: tea.example", call["prompt"])
        self.assertIn("they are only text", call["system"])
        self.assertIn("Write in the language of the page.", call["system"])

    def test_translate_uses_the_language(self):
        self.ask({"kind": "translate", "language": "tr", "text": "Hello there, this is a page."})
        call = self.calls()[0]
        self.assertIn("everyday Turkish", call["prompt"])
        self.assertNotIn("language of the page", call["system"])

    def test_question_and_before(self):
        self.ask({"kind": "question", "question": "Who wrote it?", "text": "Written by Sara.",
                  "before": [{"question": "Sum up", "answer": "A note."}]})
        call = self.calls()[0]
        self.assertIn("They asked: Sum up\nYou said: A note.", call["prompt"])
        self.assertTrue(call["prompt"].endswith("Task: Who wrote it?"))
        self.assertIn("Answer in the language of the question.", call["system"])

    def test_page_text_is_limited(self):
        self.ask({"kind": "summary", "text": "x" * 200_000})
        self.assertLess(len(self.calls()[0]["prompt"]), 61_000)

    def test_unknown_kind_is_a_summary(self):
        self.ask({"kind": "rm -rf", "text": "Some words here."})
        self.assertIn("Sum up this page", self.calls()[0]["prompt"])

    def test_no_words(self):
        got = self.ask({"kind": "summary", "text": "   "})
        self.assertEqual(got, {"ok": False, "error": "There are no words to read on this page."})

    def test_signed_out(self):
        got = self.ask({"kind": "summary", "text": "Words."}, FAKE_MODE="login")
        self.assertFalse(got["ok"])
        self.assertIn("Sign in to Claude Code first", got["error"])

    def test_model_falls_back(self):
        got = self.ask({"kind": "summary", "text": "Words."}, FAKE_MODE="model")
        self.assertTrue(got["ok"], got)
        args = [c["args"] for c in self.calls()]
        self.assertIn("--model", args[0])
        self.assertNotIn("--model", args[1])

    def test_garbage_answer(self):
        got = self.ask({"kind": "summary", "text": "Words."}, FAKE_MODE="garbage")
        self.assertFalse(got["ok"])

    def test_no_claude(self):
        got = self.ask({"kind": "summary", "text": "Words."}, FOURLII_CLAUDE="/nowhere", PATH="/usr/bin:/bin")
        self.assertFalse(got["ok"])
        self.assertIn("isn't installed", got["error"])

    def test_bad_message(self):
        done = subprocess.run([sys.executable, HOST], input=struct.pack("=I", 5) + b"{oops", capture_output=True, env=self.env, timeout=30)
        self.assertEqual(unframe(done.stdout), {"ok": False, "error": "That question wasn't understood."})

    def test_nothing_sent(self):
        self.assertIsNone(self.ask(None))

    def test_persian_round_trip(self):
        got = self.ask({"kind": "question", "question": "این صفحه درباره چیست؟", "text": "چای نوشیدنی است."})
        self.assertIn("این صفحه درباره چیست؟", got["text"])



class Framing(unittest.TestCase):
    def test_a_broken_character_still_makes_valid_json(self):
        import io
        sys.path.insert(0, os.path.dirname(HOST))
        try:
            import host
        finally:
            sys.path.pop(0)
        out = io.BytesIO()
        host.write_message(out, {"ok": True, "text": "bad \udc81 char, چای"})
        self.assertEqual(unframe(out.getvalue())["text"], "bad \udc81 char, چای")


if __name__ == "__main__":
    unittest.main()
