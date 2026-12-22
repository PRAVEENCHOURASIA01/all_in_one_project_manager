#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
export VERSION=$(cat build/version)
mkdir -p bin out
CGO_ENABLED=1 go build -trimpath -tags production -ldflags "-s -w" -o bin/upfront .
wails3 tool package -name upfront -format deb -config build/linux/deb.yaml -out bin
mv bin/upfront.deb out/Upfront-Linux.deb
cp build/linux/icons/512.png bin/upfront.png
wails3 generate appimage -binary bin/upfront -icon bin/upfront.png -desktopfile build/linux/upfront.desktop -builddir bin/appimage -outputdir bin
mv bin/upfront-x86_64.AppImage out/Upfront-Linux.AppImage
chmod +x out/Upfront-Linux.AppImage
