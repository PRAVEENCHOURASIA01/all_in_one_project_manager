#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
export CGO_ENABLED=1 CGO_CFLAGS=-mmacosx-version-min=13.0 CGO_LDFLAGS=-mmacosx-version-min=13.0
app=bin/Upfront.app
rm -rf "$app"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources"
make_binary() { GOOS=darwin GOARCH=$1 go build -trimpath -tags production -ldflags "-s -w" -o "$2" .; }
if [ "${1:-}" = quick ]; then
  make_binary "$(go env GOARCH)" "$app/Contents/MacOS/Upfront"
else
  make_binary arm64 bin/upfront-arm64
  make_binary amd64 bin/upfront-amd64
  lipo -create bin/upfront-arm64 bin/upfront-amd64 -output "$app/Contents/MacOS/Upfront"
  rm bin/upfront-arm64 bin/upfront-amd64
fi
sed "s/VERSION/$(cat build/version)/" build/darwin/Info.plist > "$app/Contents/Info.plist"
cp build/darwin/icon.icns "$app/Contents/Resources/"
codesign --force --sign - "$app"
codesign --verify --deep --strict "$app"
[ "${1:-}" = quick ] && exit
mkdir -p out
rm -f bin/Upfront.dmg
wails3 tool package -create-dmg -format dmg -name Upfront -out bin -volume-icon build/darwin/icon.icns
mv bin/Upfront.dmg out/Upfront-Mac.dmg
