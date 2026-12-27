#!/usr/bin/env bash
# 4lii-OS For Chrome: installs the helper that lets the extension ask Claude Code on this computer.
# Made by the extension's welcome page for extension @@ID@@. For this user only: no sudo.
# Run:      bash 4lii-helper.sh
# Remove:   bash 4lii-helper.sh --remove
set -euo pipefail

NAME="io.github.aliihjt.fourlii_os_for_chrome"
ID="@@ID@@"
if [ "$(uname -s)" = "Darwin" ]; then
  DIR="$HOME/Library/Application Support/4lii-OS-For-Chrome"
  ROOTS=("Google/Chrome" "Google/Chrome Beta" "Google/Chrome Canary" "Chromium" "BraveSoftware/Brave-Browser" "Microsoft Edge" "Vivaldi")
  BASE="$HOME/Library/Application Support"
else
  DIR="${XDG_DATA_HOME:-$HOME/.local/share}/4lii-os-for-chrome"
  ROOTS=("google-chrome" "google-chrome-beta" "google-chrome-unstable" "chromium" "BraveSoftware/Brave-Browser" "microsoft-edge" "vivaldi")
  BASE="${XDG_CONFIG_HOME:-$HOME/.config}"
fi

if [ "${1:-}" = "--remove" ]; then
  for root in "${ROOTS[@]}"; do rm -f "$BASE/$root/NativeMessagingHosts/$NAME.json"; done
  rm -rf "$DIR"
  echo "✅ The helper is removed. You can remove the extension in Chrome's Extensions page."
  exit 0
fi

PY="$(command -v python3 || true)"
if [ -z "$PY" ] || ! "$PY" -c 'import sys; sys.exit(sys.version_info < (3, 8))' 2>/dev/null; then
  echo "❌ Python 3.8 or newer is needed and was not found."
  if [ "$(uname -s)" = "Darwin" ]; then echo "   Install it from https://www.python.org/downloads/ and run this again."
  else echo "   Install it with your system's software app (package python3) and run this again."; fi
  exit 1
fi

CLAUDE=""
for c in "$(command -v claude || true)" "$HOME/.local/bin/claude" "$HOME/.claude/local/claude" "/opt/homebrew/bin/claude" "/usr/local/bin/claude" "$HOME/.npm-global/bin/claude"; do
  if [ -n "$c" ] && [ -x "$c" ]; then CLAUDE="$c"; break; fi
done

mkdir -p "$DIR"
{ echo "#!$PY"; cat <<'4LII_HOST_PY_END'
@@HOST_PY@@
4LII_HOST_PY_END
} > "$DIR/host.py"
chmod 755 "$DIR/host.py"
"$PY" - "$DIR/config.json" "$CLAUDE" <<'4LII_CONFIG_END'
import json, sys
with open(sys.argv[1], "w", encoding="utf-8") as f:
    json.dump({"claude": sys.argv[2] or None}, f)
4LII_CONFIG_END

made=0
for root in "${ROOTS[@]}"; do
  # every browser of this user that is there; Chrome's own folder even when it was never opened
  if [ -d "$BASE/$root" ] || [ "$root" = "${ROOTS[0]}" ]; then
    mkdir -p "$BASE/$root/NativeMessagingHosts"
    "$PY" - "$BASE/$root/NativeMessagingHosts/$NAME.json" "$NAME" "$DIR/host.py" "$ID" <<'4LII_MANIFEST_END'
import json, sys
with open(sys.argv[1], "w", encoding="utf-8") as f:
    json.dump({"name": sys.argv[2], "description": "4lii-OS For Chrome: Claude beside the page", "path": sys.argv[3],
               "type": "stdio", "allowed_origins": ["chrome-extension://%s/" % sys.argv[4]]}, f, indent=2)
4LII_MANIFEST_END
    made=$((made + 1))
  fi
done

echo "✅ The helper is installed for $made browser folder(s)."
if [ -z "$CLAUDE" ]; then
  echo "⚠️  Claude Code was not found. Get it with:"
  echo "      curl -fsSL https://claude.ai/install.sh | bash"
  echo "    then type claude, press Enter and sign in. The helper finds it by itself afterwards."
else
  echo "   Claude Code: $CLAUDE"
fi
if [ -d "$HOME/.var/app/io.github.ungoogled_software.ungoogled_chromium" ] || [ -d "$HOME/snap/chromium" ]; then
  echo "ℹ️  Flatpak and Snap browsers keep helpers out; use Chrome, Brave, Edge or a normal Chromium."
fi
echo "   Go back to Chrome and press Check."
