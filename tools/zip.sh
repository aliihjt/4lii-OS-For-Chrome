#!/usr/bin/env bash
# Makes dist/4lii-OS-For-Chrome-<version>.zip from extension/ (what people unpack and load in Chrome).
set -euo pipefail
cd "$(dirname "$0")/.."
version=$(python3 -c 'import json; print(json.load(open("extension/manifest.json"))["version"])')
mkdir -p dist
rm -f "dist/4lii-OS-For-Chrome-$version.zip"
(cd extension && zip -qr -X "../dist/4lii-OS-For-Chrome-$version.zip" . -x '*/__pycache__/*')
echo "dist/4lii-OS-For-Chrome-$version.zip"
