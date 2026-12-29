"""Create two local release files from a clean checkout. Never tags, pushes or uploads."""
import base64
import hashlib
import json
import os
from pathlib import Path
import plistlib
import re
import subprocess
import tempfile
import zipfile

from dmgbuild import build_dmg

ROOT = Path(__file__).resolve().parents[1]
SLUG = "neko-cursor-studio"
APP = "Neko Cursor.app"
GUIDE = "Install · 安装说明.html"
PETS = {"Black Cat", "Ginger", "Calico", "Maine Coon", "Ragdoll"}
ID = "local.cursorstudio.Laplace825-Neko-Cursor"


def require(condition, message):
    if not condition:
        raise RuntimeError(message)


def run(*args, **kw):
    subprocess.run(args, check=True, **kw)


def output(*args):
    return subprocess.check_output(args, text=True).strip()


def make_guide(source, folder, version):
    markup = (source / "scripts/distribution/Install.html").read_text(encoding="utf-8")
    cats = []
    for name in ("black", "orange", "calico", "maine", "ragdoll"):
        data = (source / "assets/samples" / name / "sit/001.png").read_bytes()
        cats.append('<img alt="" src="data:image/png;base64,' + base64.b64encode(data).decode() + '">')
    page = markup.replace("{{CATS}}", "".join(cats)).replace("{{VERSION}}", version)
    (folder / GUIDE).write_text(page, encoding="utf-8")


def package(source, app, work, image, version):
    make_guide(source, work, version)
    swift = ["xcrun", "swift"]
    if os.getenv("STUDIO_MODULE_CACHE"):
        swift.extend(["-module-cache-path", os.environ["STUDIO_MODULE_CACHE"]])
    run(*swift, source / "scripts/distribution/Background.swift", source, work)
    build_dmg(str(image), "Neko Cursor", settings={
        "format": "UDZO", "filesystem": "HFS+", "size": "320m",
        "files": [str(app), str(work / GUIDE)],
        "symlinks": {"Applications": "/Applications"},
        "icon": str(app / "Contents/Resources/Pet.icns"),
        "background": str(work / "Install.png"),
        "window_rect": ((120, 120), (680, 468)),
        "icon_size": 94, "text_size": 13, "grid_spacing": 140,
        "icon_locations": {APP: (183, 182), "Applications": (497, 182), GUIDE: (340, 361)},
    })


def check_app(app, version):
    info = plistlib.loads((app / "Contents/Info.plist").read_bytes())
    require(info["CFBundleIdentifier"] == ID and info["CFBundleShortVersionString"] == version
            and info["LSMinimumSystemVersion"] == "14.0" and info["LSUIElement"], "Wrong bundle metadata")
    frames = app / "Contents/Resources/Frames"
    book = json.loads((frames / "index.json").read_bytes())
    require(book["project"]["identifier"] == ID and book["project"]["version"] == version
            and len(book["pets"]) == 5 and {p["title"] for p in book["pets"]} == PETS, "Unexpected roster")
    require(len(list(frames.glob("*.png"))) == len(book["frames"]), "Incomplete frame library")
    binary = app / "Contents/MacOS/Companion"
    require(set(output("xcrun", "lipo", "-archs", binary).split()) == {"arm64", "x86_64"}, "Expected Universal 2")
    run("codesign", "--verify", "--strict", "--all-architectures", app)


def check_image(image, work, version):
    run("hdiutil", "verify", "-quiet", image)
    # Let macOS choose a mount point on the system volume. A path inside
    # the checkout can be on an external disk that disallows nested mounts.
    info = plistlib.loads(subprocess.check_output(
        ["hdiutil", "attach", "-readonly", "-nobrowse", "-noautoopen", "-plist", image]))
    entries = info["system-entities"]
    try:
        mount, = [Path(item["mount-point"]) for item in entries if item.get("mount-point")]
        require(os.readlink(mount / "Applications") == "/Applications", "Missing Applications shortcut")
        require((mount / GUIDE).read_bytes() == (work / GUIDE).read_bytes(), "Missing installation guide")
        require((mount / ".DS_Store").is_file() and list(mount.glob(".background.*")), "Missing Finder layout")
        copy = work / "copy" / APP
        copy.parent.mkdir()
        run("ditto", mount / APP, copy)
    finally:
        run("hdiutil", "detach", entries[0]["dev-entry"])
    check_app(copy, version)
    run(copy / "Contents/MacOS/Companion", "--self-test", timeout=90)


def main():
    os.chdir(ROOT)
    require(Path(output("git", "rev-parse", "--show-toplevel")).resolve() == ROOT, "Use the Studio checkout")
    require(not output("git", "status", "--porcelain"), "Commit changes before packaging")
    version = (ROOT / "VERSION").read_text().strip()
    require(re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+", version), "Invalid VERSION")
    dest = ROOT / "dist" / ("v" + version)
    require(not dest.exists() and not dest.parent.is_symlink(), "Use a fresh release directory")
    dest.parent.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=dest.parent, prefix=".release-") as tmp:
        work = Path(tmp)
        results = work / "artifacts"
        results.mkdir()
        archive = results / f"{SLUG}-v{version}.zip"
        image = results / f"Neko-Cursor-v{version}-macOS-universal.dmg"
        head = output("git", "rev-parse", "HEAD")
        run("git", "archive", "--format=zip", "--prefix="+SLUG+"/", "-o", archive, head)
        with zipfile.ZipFile(archive) as z:
            require(z.testzip() is None and z.read(SLUG+"/VERSION").decode().strip()==version, "Broken Skill ZIP")
            require(z.getinfo(SLUG+"/scripts/studio").external_attr >> 16 & 0o111, "Lost executable permission")
            require(not any(p.endswith((".dmg", ".neko", ".zip", ".DS_Store")) or "/.git/" in p or
                            "/node_modules/" in p for p in z.namelist()), "Unexpected files in Skill ZIP")
        run("ditto", "-x", "-k", archive, work)
        source, project = work / SLUG, work / "project"
        studio = source / "scripts/studio"
        run(studio, "doctor")
        run(studio, "starter", project)
        run("zsh", project / "build.sh", "--strict", env=dict(os.environ, STUDIO_UNIVERSAL="1"))
        app = project / "dist" / APP
        check_app(app, version)
        package(source, app, work, image, version)
        check_image(image, work, version)
        print("Source", head)
        for path in (image, archive):
            print(hashlib.sha256(path.read_bytes()).hexdigest(), dest / path.name)
        results.rename(dest)


if __name__ == "__main__":
    main()
