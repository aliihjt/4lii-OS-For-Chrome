# 4lii-OS For Chrome

**Claude beside every page, from [4lii OS](https://github.com/aliihjt/ai-workspace).**
A Chrome extension that sums up, translates and explains the page you're reading, or answers your question about it,
using **your own Claude sign-in** through Claude Code on your computer. You don't need an API key.

<p align="center"><img src="docs/pictures/hero.png" width="820" alt="The Claude panel beside a page, with answers from Claude Code"></p>

## What it does

- **Claude panel**: has buttons for *Sum up*, *In Persian* (or your language) and *Explain simply*, and a box for any question. It works on the whole page or on just the words you selected.
- **Your own account**: answers come from [Claude Code](https://code.claude.com/docs/en/setup), signed in with your Claude plan (Pro, Max, Team or Enterprise).
- **Welcome tour**: opens once you install the extension. It shows the Claude Code command for your system, downloads a helper installer made for your browser, and checks the connection.
- **4lii OS start page**: a search box and your most-visited sites in new tabs. You can turn it off in Settings.
- **Private by default**: a page is read only when you press a button in the panel. Nothing is sent by itself.

## Install

1. Download `4lii-OS-For-Chrome-<version>.zip` from [Releases](../../releases) and unzip it.
2. Open `chrome://extensions`, turn on **Developer mode** (top right), press **Load unpacked** and pick the unzipped folder.
3. The welcome tour opens. Follow its three steps:
   1. **Get Claude Code.** It shows the command, for example `curl -fsSL https://claude.ai/install.sh | bash` on Linux and macOS, or `irm https://claude.ai/install.ps1 | iex` in Windows PowerShell. Then type `claude` and sign in.
   2. **Install the helper.** Press *Download the installer*, paste the command it shows into a terminal, then press **Check**.
   3. **Make it yours.** Pick your language, the start page and a colour.
4. ✅ **It works when** *Check* says "Connected", and the Claude button next to the address bar opens the panel and answers.

<p align="center">
  <img src="docs/pictures/welcome-1.png" width="400" alt="Welcome tour">
  <img src="docs/pictures/welcome-3-done.png" width="400" alt="The helper installed and connected">
</p>

Made for Chrome, Chromium, Brave and Edge on **Windows, macOS and Linux**. Tested so far: Chromium on Linux (automatic test), and the Windows helper install in CI. It doesn't work in Flatpak or Snap browsers (they keep helpers out) or on ChromeOS.
The helper needs **Python 3.8+**. Linux and macOS usually have it; on Windows: `winget install Python.Python.3.12`.

## How it works

```
panel ──(Chrome native messaging)──▶ helper (host.py) ──▶ claude -p (Claude Code, your sign-in) ──▶ answer in the panel
```

- **The helper** ([`extension/helper/host.py`](extension/helper/host.py)) uses only Python's standard library. It runs Claude Code without tools, without your settings, MCP servers or saved sessions, in an empty folder. Text on a web page can't make it do anything on your computer.
- **The installers** ([`install.sh`](extension/helper/install.sh), [`install.ps1`](extension/helper/install.ps1)) install for your user only, with no `sudo` and no administrator rights. Chrome lets only this extension's ID talk to the helper.
- **To remove the helper**, run the same command with `--remove` at the end (Windows: `-Remove`).

<p align="center"><img src="docs/pictures/start.png" width="560" alt="The 4lii OS start page"></p>

## Development

`node tools/readme-pictures.mjs` makes the picture at the top, with real answers from Claude Code signed in on your computer.

The extension needs no build step. Run the tests with:

```bash
python3 -m unittest discover -s tests
```

```bash
npm install && node tests/e2e.mjs pictures
```

The second command runs the whole way in a real Chromium, with a pretend Claude Code: install, welcome tour, installer, Check, panel answers, and the start page with its switch. CI runs both, plus a real helper install on Windows. A tag `v*` publishes the zip.

The extension's ID is fixed by the `key` in `manifest.json` (`nlcolbclmfekfmklhcmljgkacmnmfpbn`). A Chrome Web Store version would get its own ID, and its installer is made for that ID automatically.

## Licence

GPL-3.0, like 4lii OS. See [LICENSE](LICENSE). Icons are from 4lii OS.
Claude and Claude Code are products of Anthropic. This project is independent and not made by Anthropic.

## Support

If it helps you, you can support it with crypto: [nowpayments.io/donation/aliihjt](https://nowpayments.io/donation/aliihjt)

---

**به فارسی:** افزونه‌ای برای کروم از ۴لی‌اواس. کنار هر صفحه Claude را دارید: خلاصه، ترجمه به فارسی، توضیح ساده یا هر سؤالی. جواب با اکانت Claude خودتان از طریق Claude Code روی کامپیوترتان می‌آید و کلید API لازم نیست. بعد از نصب، راهنمای خوش‌آمد همه‌چیز را قدم‌به‌قدم نصب می‌کند.
