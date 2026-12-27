"""The installers the welcome page makes (extension/helper/install.sh and install.ps1), filled in like helper.js fills them."""
import json
import os
import shutil
import struct
import subprocess
import sys
import tempfile
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HELPER = os.path.join(ROOT, "extension", "helper")
NAME = "io.github.aliihjt.fourlii_os_for_chrome"
ID = "abcdefghijklmnopabcdefghijklmnop"


def read(name):
    with open(os.path.join(HELPER, name), encoding="utf-8") as f:
        return f.read()


def fill(template):
    # the same as helper.js installer(): split + join, the code's last new line dropped
    host = read("host.py")
    host = host[:-1] if host.endswith("\n") else host
    return template.replace("@@ID@@", ID).replace("@@HOST_PY@@", host)


class Templates(unittest.TestCase):
    def test_host_cannot_end_the_embedding(self):
        host = read("host.py").splitlines()
        for end in ("4LII_HOST_PY_END",):
            self.assertNotIn(end, host)
        self.assertFalse(any(line.startswith("'@") for line in host), "would end PowerShell's here-string")

    def test_placeholders(self):
        for name in ("install.sh", "install.ps1"):
            made = fill(read(name))
            self.assertNotIn("@@", made)
            self.assertIn(ID, made)
            self.assertIn(NAME, made)

    def test_same_host_name_everywhere(self):
        for name in ("../panel.js", "../helper.js"):
            self.assertIn(NAME, read(name))

    @unittest.skipIf(sys.platform == "win32", "the shell installer is for Linux and macOS")
    def test_bash_syntax(self):
        subprocess.run(["bash", "-n", "-c", fill(read("install.sh"))], check=True)

    @unittest.skipUnless(shutil.which("shellcheck"), "shellcheck is not installed")
    def test_shellcheck(self):
        subprocess.run(["shellcheck", os.path.join(HELPER, "install.sh")], check=True)

    @unittest.skipUnless(shutil.which("pwsh"), "PowerShell is not installed")
    def test_powershell_syntax(self):
        with tempfile.NamedTemporaryFile("w", suffix=".ps1", delete=False) as f:
            f.write(fill(read("install.ps1")))
        check = "$e=$null; [void][System.Management.Automation.Language.Parser]::ParseFile('%s',[ref]$null,[ref]$e); if ($e) { $e; exit 1 }" % f.name
        subprocess.run(["pwsh", "-NoProfile", "-Command", check], check=True)


@unittest.skipIf(sys.platform == "win32", "the shell installer is for Linux and macOS")
class ShellInstaller(unittest.TestCase):
    def setUp(self):
        self.home = tempfile.mkdtemp()
        self.script = os.path.join(self.home, "Downloads", "4lii-helper.sh")
        os.makedirs(os.path.dirname(self.script))
        with open(self.script, "w", encoding="utf-8") as f:
            f.write(fill(read("install.sh")))
        os.makedirs(os.path.join(self.home, ".config", "chromium"))  # a Chromium that was opened once
        self.bin = os.path.join(self.home, ".local", "bin")
        os.makedirs(self.bin)
        shutil.copy(os.path.join(ROOT, "tests", "fake-claude"), os.path.join(self.bin, "claude"))
        self.env = {"HOME": self.home, "PATH": "/usr/bin:/bin:" + os.path.dirname(sys.executable), "LANG": "C.UTF-8"}

    def tearDown(self):
        shutil.rmtree(self.home)

    def run_it(self, *args):
        return subprocess.run(["bash", self.script, *args], env=self.env, capture_output=True, text=True, timeout=60)

    def manifests(self):
        found = []
        for root, _dirs, files in os.walk(os.path.join(self.home, ".config")):
            found += [os.path.join(root, f) for f in files if f == NAME + ".json"]
        return sorted(found)

    def test_install_and_remove(self):
        done = self.run_it()
        self.assertEqual(done.returncode, 0, done.stdout + done.stderr)
        self.assertIn("The helper is installed for 2 browser folder(s)", done.stdout)
        self.assertIn(os.path.join(self.bin, "claude"), done.stdout)
        places = self.manifests()
        self.assertEqual([os.path.relpath(p, self.home) for p in places],
                         [f".config/chromium/NativeMessagingHosts/{NAME}.json", f".config/google-chrome/NativeMessagingHosts/{NAME}.json"])
        with open(places[0], encoding="utf-8") as f:
            manifest = json.load(f)
        self.assertEqual(manifest["allowed_origins"], [f"chrome-extension://{ID}/"])
        self.assertEqual(manifest["type"], "stdio")
        host = manifest["path"]
        self.assertTrue(os.access(host, os.X_OK))
        with open(host, encoding="utf-8") as f:
            self.assertTrue(f.readline().startswith("#!/"))
        # Chrome starts it with a short PATH: Claude Code is still found by the path the installer saw
        raw = json.dumps({"kind": "summary", "text": "Some words."}).encode()
        out = subprocess.run([host, f"chrome-extension://{ID}/"], input=struct.pack("=I", len(raw)) + raw, capture_output=True,
                             env={"HOME": self.home, "PATH": "/nowhere"}, timeout=30).stdout
        self.assertTrue(json.loads(out[4:])["ok"])
        # again: same files, no error
        self.assertEqual(self.run_it().returncode, 0)
        done = self.run_it("--remove")
        self.assertEqual(done.returncode, 0)
        self.assertEqual(self.manifests(), [])
        self.assertFalse(os.path.exists(os.path.dirname(host)))

    def test_without_claude(self):
        os.remove(os.path.join(self.bin, "claude"))
        done = self.run_it()
        self.assertEqual(done.returncode, 0)
        self.assertIn("Claude Code was not found", done.stdout)
        self.assertIn("curl -fsSL https://claude.ai/install.sh | bash", done.stdout)


if __name__ == "__main__":
    unittest.main()
