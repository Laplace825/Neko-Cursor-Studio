"""Run on macOS with python3 tests/smoke.py. Does not start or install a pet."""
from pathlib import Path
import json
import plistlib
import os
import shutil
import subprocess
import tempfile
import zipfile

root = Path(__file__).resolve().parents[1]
studio = root / "scripts/studio"


def run(*args, fails=False):
    result = subprocess.run(["zsh", studio, *args], text=True, stdout=subprocess.PIPE,
                            stderr=subprocess.STDOUT)
    if (result.returncode != 0) != fails:
        raise AssertionError(result.stdout)
    return result.stdout


def bundles(project):
    assert not list((project / ".build").glob("build.*"))
    return list((project / "dist").glob("*.app"))


def test(work):
    print("Environment and fresh project", flush=True)
    run("doctor")
    assert run("--version").strip() == "Neko Cursor Studio " + (root/"VERSION").read_text().strip()
    home = work / "Codex"
    subprocess.run(["zsh", studio, "install"], env=dict(os.environ, CODEX_HOME=str(home)), check=True)
    installed = home / "skills/neko-cursor-studio"
    for path in ("README.md", "SKILL.md", "scripts/gallery.py", "scripts/gallery_cache.py",
                 "assets/web/gallery.js", "assets/web/kit.js", "assets/web/avoidance.js",
                 "assets/template/Sources/Avoidance.swift", "assets/template/Sources/HideShortcut.swift",
                 "docs/README.zh-CN.md", "docs/guidance.md",
                 "docs/guidance.zh-CN.md", "docs/CHANGELOG.md", "assets/template/THIRD_PARTY_NOTICES.md"):
        assert (installed / path).read_bytes() == (root / path).read_bytes(), path
    behavior = work / "behavior"
    subprocess.run(["xcrun","swiftc","-module-cache-path",os.environ["STUDIO_MODULE_CACHE"],
                    "assets/template/Sources/Atlas.swift","assets/template/Sources/Companion.swift",
                    "assets/template/Sources/Avoidance.swift",
                    "tests/Behavior.swift","-o",behavior],cwd=root,check=True)
    subprocess.run([behavior],cwd=root,check=True)
    windows = work / "windows"
    sources = (root/"assets/template/Sources").glob("*.swift")
    subprocess.run(["xcrun","swiftc","-module-cache-path",os.environ["STUDIO_MODULE_CACHE"],
                    *(p for p in sources if p.name!="main.swift"),"tests/Windows.swift","-o",windows],cwd=root,check=True)
    subprocess.run([windows],cwd=root,check=True)
    project = work / "Studio Test"
    run("create", "做一只叫泡芙的薄荷色猫，推蓝色毛线球", "--project", project, "--app", "Cursor QA")
    options = json.loads((project / "Pets/泡芙/settings.json").read_text())
    assert options["ballColor"] != options["furColor"] and options["drag"] == "yarn"
    app, = bundles(project)
    target = work / "Installed" / app.name
    shutil.copytree(app, target)
    assert "1.0.0 (1)" in run("version",project)
    assert "1.0.1 (2)" in run("version",project,"--bump","patch")
    run("create", "a shy ragdoll named Mochi carrying a tennis ball", "--project", project)
    with (app / "Contents/Info.plist").open("rb") as file:
        info = plistlib.load(file)
    assert info["CFBundleShortVersionString"] == "1.0.1" and info["CFBundleVersion"] == "2"
    assert "1.0.1 (2)" in run("version",project)
    assert "1.1.0 (3)" in run("version",project,"--bump","minor")
    assert "2.0.0 (4)" in run("version",project,"--bump","major")
    assert [app] == bundles(project)
    assert (project / "Pets/Mochi/sleep/001.png").exists()
    run("add", project, "Mochi", "@orange", fails=True)
    run("add", project, "../escape", "@black", fails=True)
    run("create", "a dolphin", "--project", project, fails=True)
    run("update", "--check", project, target, "Unknown Pet", fails=True)
    run("update", "--check", project, target, "--keep-current")
    run("update", project, target, "--keep-current")
    assert list(target.parent.iterdir()) == [target]
    resources = target / "Contents/Resources"
    book = json.loads((resources / "Frames/index.json").read_text())
    mochi = next(p for p in book["pets"] if p["title"]=="Mochi")
    assert mochi["options"]["personality"] == "shy"
    assert mochi["options"]["customBehavior"] is False
    assert book["profiles"]["lazy"]["speed"] == 0.5
    for action in ("startle","watch","pounce","glance","nuzzle"):
        assert len(mochi["clips"][action]) >= 14
    assert mochi["options"]["prop"] == "tennis" and mochi["options"]["drag"] == "carry"
    assert len(mochi["clips"]["ball"]) > 1
    assert len(mochi["clips"]["push"]) == len(mochi["contacts"]["push"]) == 16
    assert len(mochi["clips"]["carry"]) == len(mochi["clips"]["biteFish"]) == len(mochi["contacts"]["carry"]) == 24
    assert {p["title"] for p in book["pets"]} == {"Mochi", "泡芙"}
    assert (resources / "LICENSE").exists() and (resources / "THIRD_PARTY_NOTICES.md").exists()
    subprocess.run(["codesign", "--verify", "--strict", target], check=True)
    archive, = (project / "dist").glob("*.zip")
    with zipfile.ZipFile(archive) as package:
        assert package.testzip() is None
    page = (project / "dist/Preview.html").read_text()
    assert "Mochi" in page and "泡芙" in page and "<script src=" not in page
    print("Five built-in motion sets", flush=True)
    for name, sample in (("Ink","black"),("Maple","calico"),("Storm","maine")):
        run("add", project, name, "@"+sample)
    run("add", project, "Bite", "@calico", "--drag", "carry")
    assert json.loads((project/"Pets/Bite/settings.json").read_text())["prop"] == "fish"
    run("add", project, "Bad prop","@black","--prop","seed","--drag","follow",fails=True)
    run("animate",project,"Mochi","greet","--frames",root/"assets/samples/ragdoll/nuzzle",
        "--title","Greet","--trigger","doubleClick")
    index = json.loads((app/"Contents/Resources/Frames/index.json").read_text())
    guest = next(p for p in index["pets"] if p["title"]=="Mochi")
    assert guest["animations"][0]["trigger"]=="doubleClick" and "custom.greet" in guest["clips"]
    for pet in index["pets"]:
        for key in ("meow", "meowTop", "meowBottom", "meowRight"):
            assert len(pet["clips"][key+"En"]) == len(pet["clips"][key]) == 12
            assert pet["clips"][key+"En"][4] != pet["clips"][key][4]
        for clip in ("barrierTop","barrierBottom","meowTop","meowBottom","puzzled","puzzledTop",
                     "puzzledBottom","puzzledRight","turnAway","turnAwayTop","turnAwayBottom","walkAway","settleAway","sleepRight"):
            assert len(pet["clips"][clip])>=12, (pet["title"],clip)
    assert len(guest["clips"]["meow"])==12 and len(guest["clips"]["barrier"])==22
    run("animate",project,"Mochi","greet","--frames",root/"assets/samples/black/watch","--title","Again",fails=True)
    run("validate", project, "--strict")
    assert (project / "dist/Validation.png").is_file()
    print("Negative cases and cleanup", flush=True)
    damaged = work / "Damaged"
    run("new", damaged, "Check", "Pet", root / "assets/samples/black/idle/001.png")
    assert "fallback" in run("validate", damaged)
    assert "Strict validation" in run("validate", damaged, "--strict", fails=True)
    pet = damaged / "Pets/Pet"
    settings = pet / "settings.json"
    original = settings.read_text()
    settings.write_text(json.dumps(dict(json.loads(original),speed=0)))
    assert "speed" in run("validate",damaged,fails=True)
    settings.write_text(original)
    (pet / "walk").mkdir()
    for i in ("001","003"):
        shutil.copyfile(pet / "idle.png",pet / "walk" / (i+".png"))
    assert "numbering gap" in run("validate", damaged)
    points = pet / "contacts.json"
    points.write_text('{"carry":[[1,2]]}')
    assert "contacts.json" in run("validate",damaged,fails=True)
    points.unlink()
    shutil.copyfile(pet / "idle.png",pet / "biteFish.png")
    assert "biteFish" in run("validate",damaged,fails=True)
    (pet / "biteFish.png").unlink()
    (pet / "idle.png").write_bytes(b"invalid PNG")
    assert "PNG" in run("build", damaged, fails=True)
    assert not bundles(damaged)
    print("PASS · create, add, validation, offline preview, update, cleanup", flush=True)


if __name__ == "__main__":
    with tempfile.TemporaryDirectory(prefix="studio-test-") as tmp:
        os.environ.setdefault("STUDIO_MODULE_CACHE", str(Path(tmp)/"modules"))
        test(Path(tmp))
