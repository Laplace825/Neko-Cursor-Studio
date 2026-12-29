#!/bin/zsh
set -euo pipefail
cd "${0:A:h}"
[[ ! -L .build && ! -L dist ]] || { print -u2 "Build directories must not be symlinks"; exit 1; }
mkdir -p .build dist
stage=$(mktemp -d "$PWD/.build/build.XXXXXXXX")
# The stage is a private mktemp directory. Restore on failure before cleanup.
target=''
committed=0
cleanup() {
    local statusCode=$?
    if [[ -d "$stage/previous.app" && $committed == 0 ]]; then
        if [[ -e "$target" ]]; then
            mv "$target" "$stage/failed.app" || { print -u2 "Recovery files: $stage"; return 1; }
        fi
        mv "$stage/previous.app" "$target" || { print -u2 "Recovery files: $stage"; return 1; }
    fi
    rm -rf -- "$stage"
    return $statusCode
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
arch=$(uname -m)
flags=(-O)
if [[ -n "${STUDIO_MODULE_CACHE:-}" ]]; then flags+=(-module-cache-path "$STUDIO_MODULE_CACHE"); fi
xcrun swiftc "${flags[@]}" -target "$arch-apple-macosx14.0" Sources/Atlas.swift Compiler/main.swift -o "$stage/prepare"
"$stage/prepare" "$stage" "$@"
if [[ "${1:-}" == --validate ]]; then
    mv "$stage/Preview.png" dist/Validation.png
    print "Checked / 检查完成 · $PWD/dist/Validation.png"
    exit 0
fi
title=$(plutil -extract name raw studio.json)
identifier=$(plutil -extract identifier raw studio.json)
app="$stage/$title.app"
bin="$app/Contents/MacOS"
res="$app/Contents/Resources"
plist="$app/Contents/Info.plist"
mkdir -p "$res" "$bin"
mv "$stage/Frames" "$res/"
cp LICENSE THIRD_PARTY_NOTICES.md "$res/"
for credit in Pets/*/{LICENSE,CREDITS.md}(N.); do
    folder="$res/Credits/${credit:h:t}"
    mkdir -p "$folder"
    cp "$credit" "$folder/"
done
mv "$stage/Pet.icns" "$res/"
plutil -create xml1 "$plist"
plutil -insert CFBundleName -string "$title" "$plist"
plutil -insert CFBundleDisplayName -string "$title" "$plist"
plutil -insert CFBundleIdentifier -string "$identifier" "$plist"
plutil -insert CFBundleExecutable -string Companion "$plist"
plutil -insert CFBundleIconFile -string Pet "$plist"
plutil -insert CFBundlePackageType -string APPL "$plist"
version=$(plutil -extract version raw studio.json 2>/dev/null || echo '1.0.0')
build=$(plutil -extract build raw studio.json 2>/dev/null || echo 1)
plutil -insert CFBundleVersion -string "$build" "$plist"
plutil -insert CFBundleShortVersionString -string "$version" "$plist"
plutil -insert CFBundleLocalizations -json '["en","zh-Hans"]' "$plist"
plutil -insert LSMinimumSystemVersion -string 14.0 "$plist"
plutil -insert LSUIElement -bool YES "$plist"
plutil -insert NSHighResolutionCapable -bool YES "$plist"
if [[ "${STUDIO_UNIVERSAL:-0}" == 1 ]]; then
    # The asset compiler always runs on the host. Only the shipped executable
    # needs both slices. Sign the final bundle once after merging.
    for cpu in arm64 x86_64; do
        xcrun swiftc "${flags[@]}" -target "$cpu-apple-macosx14.0" -whole-module-optimization Sources/*.swift -o "$stage/$cpu"
    done
    xcrun lipo -create "$stage/arm64" "$stage/x86_64" -output "$bin/Companion"
    for cpu in arm64 x86_64; do xcrun lipo "$bin/Companion" -verify_arch "$cpu"; done
    arch=universal
else
    xcrun swiftc "${flags[@]}" -target "$arch-apple-macosx14.0" -whole-module-optimization Sources/*.swift -o "$bin/Companion"
fi
codesign --force --sign - "$app"
codesign --verify --strict "$app"
ditto -c -k --noextattr --norsrc --keepParent "$app" "$stage/share.zip"
target="dist/$title.app"
if [[ -L "$target" ]]; then print -u2 '拒绝覆盖链接'; exit 1; fi
if [[ -e "$target" ]]; then
    [[ "$(plutil -extract CFBundleIdentifier raw "$target/Contents/Info.plist")" == "$identifier" ]] || {
        print -u2 "同名应用属于另一项目，已保留"; exit 1
    }
    mv "$target" "$stage/previous.app"
fi
mv "$app" "$target"
mv "$stage/share.zip" "dist/$title-$arch.zip"
mv "$stage/Preview.png" dist/Preview.png
codesign --verify --strict "$target"
committed=1
print "Built / 完成 $PWD/$target · dist/$title-$arch.zip · dist/Preview.png"
