#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
version=$(cat build/version)
mkdir -p bin out
sed "s/VERSION/$version/" build/windows/info.json > bin/info.json
sed "s/VERSION/$version/" build/windows/app.manifest > bin/app.manifest
wails3 generate syso -arch amd64 -icon build/windows/icon.ico -manifest bin/app.manifest -info bin/info.json -out rsrc_windows_amd64.syso
GOOS=windows GOARCH=amd64 CGO_ENABLED=0 go build -trimpath -tags production -ldflags "-s -w -H windowsgui" -o bin/Upfront.exe .
rm rsrc_windows_amd64.syso
[ "${1:-}" = app ] && exit
wails3 generate webview2bootstrapper -dir bin
makensis -DVERSION="$version" build/windows/installer.nsi
