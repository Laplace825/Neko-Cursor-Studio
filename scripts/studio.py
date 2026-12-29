"""Portable authoring commands. macOS compilation stays inside the generated project."""
import argparse
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
import uuid

from preview import document
import neko

ROOT = Path(__file__).resolve().parents[1]
SAMPLES = ROOT / "assets" / "samples"
MOTIONS = neko.MOTIONS
BREEDS = {
    "ragdoll": r"布偶|ragdoll",
    "maine": r"缅因|緬因|maine(?:[ -]?coon)?",
    "calico": r"三花|calico",
    "orange": r"橘猫|橘貓|橘色|橙色|ginger|orange|marmalade",
    "black": r"黑猫|黑貓|黑色|black",
}
EXTRA = {
    "pug": r"\bpug\b|巴哥犬?|八哥犬",
    "dachshund": r"\bdachshund\b|腊肠犬|腊肠狗",
    "dog": r"\b(dog|puppy)\b|狗狗?|小犬",
    "rabbit": r"\b(rabbit|bunny)\b|兔子?|小兔",
    "hamster": r"\bhamster\b|仓鼠|倉鼠",
}
COLORS = {
    "蓝|blue": "#4D83EA", "紫|purple|lilac": "#A883D9", "粉|pink": "#EE91A6",
    "薄荷|mint": "#60BFA8", "红|red": "#E05559", "绿|green": "#70BD76",
    "灰|gr[ae]y|silver": "#97A4B6", "白|white": "#EEE9DC", "黄|yellow": "#F7C440",
}
VERSION = (ROOT / "VERSION").read_text().strip()
PERSONALITIES = {
    "classic": r"经典|經典|\bclassic\b", "lively": r"活泼|活潑|活跃|\b(lively|playful|energetic)\b",
    "aloof": r"高冷|\baloof\b", "lazy": r"慵懒|懒|懶|\b(lazy|sleepy)\b",
    "clingy": r"[黏粘]人|\bclingy\b", "shy": r"胆小|膽小|害羞|\b(shy|timid)\b",
}
PROPS = {
    "tennis": r"网球|網球|\btennis(?: ball)?\b", "seed": r"瓜子|\b(?:sunflower )?seed\b",
    "fish": r"鱼|魚|\bfish\b", "file": r"文件|文档|\b(file|document)\b",
    "yarn": r"毛线|绒球|毛球|yarn|\bball\b",
}
DRAGS = ("follow", "pull", "push", "carry", "yarn")
DEFAULT_PROJECT = Path.home() / "NekoCursorStudio"


def configure(parser):
    parser.add_argument("--personality", choices=PERSONALITIES)
    parser.add_argument("--drag", choices=DRAGS)
    parser.add_argument("--prop", choices=[*PROPS, "none"])


def behavior(args, text=""):
    mood = args.personality or next((key for key, pat in PERSONALITIES.items()
                                     if re.search(pat, text, re.I)), None)
    drag, prop = args.drag, args.prop
    if not drag and re.search(r"no (?:ball|yarn)|follow only|只跟随|不要球|无球", text, re.I):
        drag = "follow"
    # Treat “拖动文件时…” as the event, not the requested toy.
    text = re.sub(r"拖动(?:文件)?时|(?:when |while )?dragging (?:a )?files?\b", "", text, flags=re.I)
    if not drag:
        for key, pattern in (("carry",r"叼|衔|\b(carry|carrying|fetch)\b"),
                             ("pull",r"拽|拉住|拖[着走动]?|\b(pull|pulling|tug)\b"),
                             ("push",r"推|\b(push|pushing)\b")):
            if re.search(pattern, text, re.I):
                drag = key
                break
    if not prop and drag not in ("follow","yarn"):
        prop = next((key for key, pat in PROPS.items() if re.search(pat,text,re.I)),None)
    if prop and not drag:
        drag = {"tennis":"carry","seed":"push","fish":"pull","file":"pull",
                "yarn":"yarn","none":"follow"}[prop]
    if prop == "yarn" and drag == "push" and not args.drag:
        drag = "yarn"
    if drag == "yarn" and prop in (None,"yarn"):
        prop = None
    if ((drag == "follow" and prop not in (None,"none")) or (drag == "yarn" and prop)
            or (drag in ("push","carry") and prop == "none")):
        raise ValueError("Incompatible --drag and --prop / 拖动与道具不匹配")
    return {k:v for k,v in dict(personality=mood,drag=drag,prop=prop).items() if v}


def version(args):
    if not args.project:
        if args.bump:
            raise ValueError("Specify a project to bump / 升版需要指定工程")
        print("Neko Cursor Studio " + VERSION)
        return
    project = location(args.project)
    info = project_info(project)
    value, build = info.get("version","1.0.0"), info.get("build",1)
    if (not re.fullmatch(r"(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)",value)
            or type(build) is not int or build < 1):
        raise ValueError("Check version and build in studio.json")
    if args.bump:
        require_current_template(project)
        parts = list(map(int,value.split(".")))
        i = ("major","minor","patch").index(args.bump)
        parts[i:] = [parts[i]+1] + [0]*(2-i)
        value, build = ".".join(map(str, parts)), build+1
        info.update(version=value, build=build)
        with tempfile.TemporaryDirectory(dir=project) as tmp:
            output = Path(tmp) / "studio.json"
            write_json(output, info)
            output.replace(project / "studio.json")
    print(f"{info['name']} {value} ({build})")


def check_name(name):
    if (not name.strip() or name.startswith((".", "-")) or name.strip() != name
            or re.search(r"[/:\\\x00-\x1f\x7f]", name) or len(name.encode()) > 160):
        raise ValueError(f"Invalid name / 名称无效 · {name!r}")
    return name


def location(path):
    p = Path(path).expanduser().resolve()
    if ROOT == p or ROOT in p.parents:
        raise ValueError("Choose a project outside the Skill / 请在 Skill 外创建工程")
    return p


def require_current_template(project):
    if not (project / "Art/profiles.json").is_file():
        raise ValueError("Merge the 0.2 template before using these features / 请先合并新版模板 · references/art.md")


def project_info(project):
    meta = json.loads((project / "studio.json").read_text())
    check_name(meta["name"])
    if (not re.fullmatch(r"local\.cursorstudio\.[A-Za-z0-9-]+", meta["identifier"])
            or not (project / "Pets").is_dir() or (project / "Pets").is_symlink()):
        raise ValueError("Invalid Studio project / 工程无效")
    return meta


def write_json(path, obj):
    path.write_text(json.dumps(obj, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def copy_art(art, folder, changes):
    if isinstance(art,dict):
        neko.unpack(art,folder)
        if not changes:
            return
        opts=json.loads((folder/'settings.json').read_text())
        return apply_options(folder,opts,changes)
    if art.lower().endswith(".neko"):
        return copy_art(neko.read_package(art)[1],folder,changes)
    if art.startswith("@") and art[1:] in EXTRA:
        if not shutil.which("node"):
            raise ValueError("Install Node.js for this optional model / 此扩展模型需要 Node.js")
        rig = ROOT / "scripts/rig"
        if subprocess.run(["node","-e","require('@napi-rs/canvas')"],cwd=rig,
                          stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL).returncode:
            raise ValueError("Optional renderer / 扩展模型需要先运行 npm ci --prefix scripts/rig --ignore-scripts")
        with tempfile.TemporaryDirectory(prefix="studio-rig-") as tmp:
            output = Path(tmp) / "art"
            subprocess.run(["node",str(rig/"render.cjs"),art[1:],str(output)],check=True)
            return copy_art(str(output),folder,changes)
    source = SAMPLES / art[1:] if art.startswith("@") and art[1:] in BREEDS else Path(art).expanduser()
    opts = {"facing": "fixed", "height": 96, "anchor": 0.92, "drag": "follow"}
    if source.is_file() and source.suffix.lower() == ".png":
        shutil.copyfile(source, folder / "idle.png")
    elif source.is_dir():
        for key in MOTIONS:
            for src in (source / key, source / (key + ".png")):
                if not src.exists():
                    continue
                if src.is_symlink():
                    raise ValueError(f"Use local artwork files, not links · {src}")
                if src.is_dir() and src.name == key:
                    dst = folder / key
                    dst.mkdir()
                    for f in src.iterdir():
                        if f.is_file() and f.suffix.lower() == ".png" and not f.is_symlink():
                            shutil.copyfile(f, dst / f.name)
                elif src.is_file() and src.name.endswith(".png"):
                    shutil.copyfile(src, folder / src.name)
        import_animations(source, folder)
        settings = source / "settings.json"
        if settings.exists() and not settings.is_symlink():
            opts = json.loads(settings.read_text())
        for name in ("LICENSE", "CREDITS.md", "contacts.json"):
            f = source / name
            if f.is_file() and not f.is_symlink():
                shutil.copyfile(f, folder / name)
    else:
        raise ValueError(f"Expected a .neko, PNG, action folder or @sample / 请提供素材 · {art}")
    if not ((folder / "idle.png").is_file() or any((folder / "idle").glob("*.[pP][nN][gG]"))):
        raise ValueError("Missing idle.png or idle/ / 缺少待机动作")
    if art.startswith("@") and art[1:] in BREEDS:
        shutil.copyfile(ROOT/"LICENSE",folder/"LICENSE")
        shutil.copyfile(ROOT/"THIRD_PARTY_NOTICES.md",folder/"CREDITS.md")
    apply_options(folder,opts,changes)


def apply_options(folder,opts,changes):
    if "drag" in changes:
        for field in ("prop", "gripX", "gripY"):
            opts.pop(field, None)
        if changes["drag"] == "carry" and (folder / "biteFish").is_dir():
            opts["prop"] = "fish"
    if "personality" in changes:
        for field in ("speed","sleepAfter","followDistance","customBehavior"):
            opts.pop(field,None)
    opts.update(changes)
    write_json(folder / "settings.json", opts)


def add(project, title, pet, art, changes):
    check_name(pet)
    if title is not None:
        check_name(title)
        if project.exists():
            raise ValueError(f"Project already exists / 未覆盖已有工程 · {project}")
        project.parent.mkdir(parents=True, exist_ok=True)
        with tempfile.TemporaryDirectory(dir=project.parent, prefix=".studio-") as work:
            src = Path(work) / "project"
            shutil.copytree(ROOT / "assets/template", src)
            write_json(src / "studio.json", {"name": title, "version": "1.0.0", "build": 1, "identifier": "local.cursorstudio." + str(uuid.uuid4())})
            dest = src / "Pets" / pet
            dest.mkdir(parents=True)
            copy_art(art, dest, changes)
            src.rename(project)
    else:
        project_info(project)
        if "personality" in changes or "prop" in changes or changes.get("drag") in ("push","carry"):
            require_current_template(project)
        dest = project / "Pets" / pet
        if dest.exists() or dest.is_symlink():
            raise ValueError(f"Pet already exists / 角色已存在 · {dest}")
        with tempfile.TemporaryDirectory(dir=dest.parent, prefix=".import-") as work:
            staging = Path(work) / pet
            staging.mkdir()
            copy_art(art, staging, changes)
            staging.rename(dest)
    print("Added / 已添加", project / "Pets" / pet, flush=True)


# The release App and a local project recreated from the same release share
# these keys. Regular "new" projects continue to use independent UUIDs.
STARTER_ID = "local.cursorstudio.Laplace825-Neko-Cursor"
STARTER_PETS = {"Black Cat": "black", "Calico": "calico", "Ginger": "orange",
                "Maine Coon": "maine", "Ragdoll": "ragdoll"}


def starter(project):
    if project.exists() or project.is_symlink():
        raise ValueError(f"Project already exists / 未覆盖已有工程 · {project}")
    project.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=project.parent, prefix=".starter-") as tmp:
        stage = Path(tmp) / "project"
        shutil.copytree(ROOT / "assets/template", stage)
        major, minor, patch = map(int, VERSION.split("."))
        write_json(stage / "studio.json", {
            "name": "Neko Cursor", "identifier": STARTER_ID, "version": VERSION,
            "build": major*1000000 + minor*1000 + patch + 1,
        })
        for title, sample in STARTER_PETS.items():
            dest = stage / "Pets" / title
            dest.mkdir(parents=True)
            copy_art("@"+sample, dest, {})
        stage.rename(project)
    print("Five-cat project / 五猫版工程", project)


def describe(args):
    text = args.prompt.strip()
    if not text:
        raise ValueError("Please describe the pet / 请输入角色描述")
    match = re.search(r"(?:叫做?|取名为?|名为|named\s+|called\s+)\s*[「“\"']?([\w-]{1,36}?)(?=的|[，。、！？\s」”\"\'!,?.]|$)", text, re.I)
    name = args.name or (match.group(1) if match else None)
    if match:
        text = text[:match.start()] + " " + text[match.end():]
    changes = behavior(args,text)
    # Parse colour near the toy separately from the coat.
    ball = re.search(r"(蓝|紫|粉|薄荷|红|绿|灰|白|黄)(?:色)?的?(?:毛线|绒|毛)?球|"
                     r"\b(blue|lilac|purple|mint|pink|red|green|gr[ae]y|silver|white|yellow)\s+(?:yarn|ball)\b", text, re.I)
    coat_text = text
    if ball:
        coat_text = text[:ball.start()] + text[ball.end():]
        changes["ballColor"] = next(v for k, v in COLORS.items() if re.search(k, ball.group(), re.I))
    extra = next((k for k,pattern in EXTRA.items() if re.search(pattern,coat_text,re.I)),None)
    if args.art or extra:
        art = args.art or "@"+extra
        if art.lower().endswith(".neko"):
            manifest, art, _ = neko.read_package(art)
            name = name or manifest["name"]
        else:
            name = name or (art[1:].title() if art.startswith("@") else Path(art).stem)
    else:
        breed = next((k for k, pat in BREEDS.items() if re.search(pat, coat_text, re.I)), None)
        cat = re.search(r"猫|貓|布偶|缅因|三花|\b(?:cat|kitten|kitty|ragdoll|calico|maine[- ]coon|tabby)s?\b", coat_text, re.I)
        if not cat:
            raise ValueError("Custom species need original art. Use --art PACK_PNG_OR_FOLDER / 其他物种请用 --art 提供角色包、原创图片或动作目录")
        if not breed:
            breed = "orange"
            for pattern, color in COLORS.items():
                if re.search(pattern, coat_text, re.I):
                    changes["furColor"] = color
                    break
        art = "@" + breed
        name = name or ({"black":"黑猫", "orange":"橘猫", "maine":"缅因猫", "calico":"三花猫", "ragdoll":"布偶猫"}[breed] if re.search("[一-龥]", text) else {"black":"Black", "orange":"Ginger", "maine":"Maine Coon",
                        "ragdoll":"Ragdoll", "calico":"Calico"}[breed])
    if args.fur:
        changes["furColor"] = args.fur
    if args.ball:
        changes["ballColor"] = args.ball
        if changes.get("prop","yarn") != "yarn" or args.drag in ("follow","carry","pull"):
            raise ValueError("--ball requires yarn / --ball 只用于毛线球")
        changes["drag"] = args.drag or "yarn"
    for key in ("furColor", "ballColor"):
        if key in changes and not re.fullmatch("#[0-9a-fA-F]{6}", changes[key]):
            raise ValueError(f"{key} requires #RRGGBB")
    if "furColor" in changes and art != "@orange":
        raise ValueError("Fur tint uses the ginger base / 自选毛色请使用 @orange")
    print("Design / 造型", args.art or art, name, changes, flush=True)
    return name, art, changes


def build(project, validate=False, strict=False):
    name = project_info(project)["name"]
    cmd = ["zsh", str(project / "build.sh")]
    if validate:
        cmd.append("--validate")
    if strict:
        cmd.append("--strict")
    subprocess.run(cmd, check=True)
    if not validate:
        output = project / "dist/Preview.html"
        with tempfile.TemporaryDirectory(dir=output.parent) as tmp:
            html = Path(tmp) / "Preview.html"
            html.write_bytes(document(project))
            html.replace(output)
        print("Offline preview / 离线预览", output)
        print("App", project / "dist" / (name + ".app"))



def animation_id(key):
    if not re.fullmatch(r"[a-z][a-z0-9_-]{0,39}", key):
        raise ValueError("Animation ID must be a lowercase slug / 动作标识仅允许小写字母开头，限 40 位")
    return key


def import_animations(source, folder):
    base = source / "Animations"
    if not base.is_dir():
        return
    if base.is_symlink():
        raise ValueError("Use local animation folders")
    for entry in base.iterdir():
        if entry.name.startswith("."):
            continue
        if entry.is_symlink() or not entry.is_dir():
            raise ValueError("Invalid animation folder: " + entry.name)
        target = folder / "Animations" / animation_id(entry.name)
        target.mkdir(parents=True)
        for f in entry.iterdir():
            if f.is_file() and not f.is_symlink() and (f.name == "animation.json" or f.suffix.lower() == ".png"):
                shutil.copyfile(f, target / f.name)


def animate(project, args):
    project_info(project)
    pet = project / "Pets" / check_name(args.pet)
    base = pet / "Animations"
    if not pet.is_dir() or pet.is_symlink() or base.is_symlink():
        raise ValueError("Select an existing pet / 请选择工程中已有的角色")
    if not (project / "Sources/WindowRules.swift").is_file():
        raise ValueError("Merge the Studio 0.4 template first / 请先合并 0.4 模板 · references/animations.md")
    key = animation_id(args.key)
    dest = base / key
    if dest.is_symlink() or (dest.exists() and (not args.replace or not dest.is_dir())):
        raise ValueError("Animation already exists. Choose another ID or explicitly use --replace.")
    if not 0.1 <= args.duration <= 15:
        raise ValueError("Expected duration in seconds from 0.1 to 15")
    title = args.title.strip()
    if not 1 <= len(title) <= 48 or not title.isprintable():
        raise ValueError("Expected a short, single-line title")
    if args.frames.expanduser().is_symlink():
        raise ValueError("Choose a local frame directory")
    source = args.frames.expanduser().resolve(strict=True)
    if not source.is_dir() or dest in source.parents or source == dest:
        raise ValueError("Choose a separate frame directory")
    files = sorted((f for f in source.iterdir() if not f.name.startswith(".") and f.suffix.lower()==".png"),
                   key=lambda f:f.name)
    if not 2 <= len(files) <= 240:
        raise ValueError("Expected 2–240 transparent frames / 需要 2–240 张透明 PNG")
    base.mkdir(exist_ok=True)
    # Stage on the same volume. The compiler ignores hidden folders.
    with tempfile.TemporaryDirectory(dir=base,prefix=".animate-") as work:
        staging = Path(work) / "new"
        old = Path(work) / "old"
        staging.mkdir()
        for i,f in enumerate(files,1):
            if not f.is_file() or f.is_symlink() or f.name.lower() != f"{i:03}.png":
                raise ValueError("Use consecutive filenames starting at 001.png / 请从 001.png 连续编号")
            shutil.copyfile(f, staging / f.name)
        write_json(staging/"animation.json",dict(id=key,title=title,duration=args.duration,trigger=args.trigger))
        if dest.exists():
            dest.rename(old)
        try:
            staging.rename(dest)
            build(project)
        except BaseException:
            if dest.exists():
                dest.rename(staging)
            if old.exists():
                old.rename(dest)
            raise
    print(f"Animation / 已接入 {args.pet} · {title} · {len(files)} frames · {args.trigger}")


def main():
    parser = argparse.ArgumentParser(prog="studio", description="Neko Cursor Studio · macOS 14+",
        epilog="Also: doctor | preview [--project PATH] | update [--check] PROJECT TARGET PET")
    parser.add_argument("--version",action="version",version="Neko Cursor Studio " + VERSION)
    sub = parser.add_subparsers(dest="cmd", required=True)
    neko.configure(sub)
    p = sub.add_parser("starter", help="Recreate the five-cat release project without installing it")
    p.add_argument("project", nargs="?", default=DEFAULT_PROJECT)
    p = sub.add_parser("version", help="Show Studio version or inspect/bump a generated app")
    p.add_argument("project",nargs="?")
    p.add_argument("--bump",choices=["major","minor","patch"])
    p = sub.add_parser("create", help="Describe a cat, or supply artwork. Add to the same project and build.")
    p.add_argument("prompt")
    p.add_argument("--project", default=DEFAULT_PROJECT)
    p.add_argument("--app", default="Neko Cursor")
    p.add_argument("--name")
    p.add_argument("--art", help="@black @orange @calico @maine @ragdoll, optional rigs, or .neko/PNG/folder")
    configure(p)
    p.add_argument("--fur", help="Tint @orange with #RRGGBB")
    p.add_argument("--ball", help="Yarn colour #RRGGBB")
    for cmd in ("add", "new", "build", "validate"):
        p = sub.add_parser(cmd)
        p.add_argument("project")
        if cmd in ("build","validate"):
            p.add_argument("--strict", action="store_true", help="Reject incomplete action sets and suspicious frames")
        else:
            if cmd == "new":
                p.add_argument("app")
            p.add_argument("name")
            p.add_argument("art")
            configure(p)
    p = sub.add_parser("animate", help="Add a numbered PNG sequence to an existing pet and rebuild")
    p.add_argument("project")
    p.add_argument("pet")
    p.add_argument("key")
    p.add_argument("--frames", type=Path, required=True)
    p.add_argument("--title", required=True)
    p.add_argument("--duration", type=float, default=1.2)
    p.add_argument("--trigger", choices=("menu","click","doubleClick","rightClick"), default="menu")
    p.add_argument("--replace", action="store_true")
    sub.add_parser("install", help="Copy this Skill without overwriting an existing one")
    args = parser.parse_args()
    if args.cmd == "verify":
        return neko.verify(args)
    if args.cmd in ("pack", "export"):
        src=Path(args.source).expanduser()
        if args.pet:
            project=location(src)
            project_info(project)
            src=project/"Pets"/check_name(args.pet)
        if not args.pet and (args.source.startswith("@") or (src.is_file() and src.suffix.lower()==".png")):
            with tempfile.TemporaryDirectory() as work:
                copy_art(args.source,Path(work),{})
                return neko.pack(Path(work),args.source[1:] if args.source.startswith("@") else src.stem,args,
                                 args.source.startswith("@") and args.source[1:] in BREEDS)
        return neko.pack(src,src.name,args)
    if args.cmd == "version":
        return version(args)
    if args.cmd == "install":
        dest = Path(os.environ.get("CODEX_HOME", Path.home() / ".codex")) / "skills/neko-cursor-studio"
        if dest.exists() or dest.is_symlink():
            raise ValueError(f"Already installed / 未覆盖现有 Skill · {dest}")
        if ROOT in dest.resolve().parents:
            raise ValueError("Choose a CODEX_HOME outside this Skill")
        dest.parent.mkdir(parents=True, exist_ok=True)
        with tempfile.TemporaryDirectory(dir=dest.parent, prefix=".neko-install-") as tmp:
            stage = Path(tmp) / "neko-cursor-studio"
            stage.mkdir()
            for filename in ("VERSION", "CHANGELOG.md", "LICENSE", "THIRD_PARTY_NOTICES.md", "SKILL.md", "README.md", "README.zh-CN.md"):
                shutil.copyfile(ROOT / filename, stage / filename)
            for directory in ("agents", "assets", "references", "scripts", "tests"):
                shutil.copytree(ROOT / directory, stage / directory,
                                ignore=shutil.ignore_patterns(".build","dist","node_modules",
                                                             "__pycache__", ".DS_Store", "._*"))
            stage.rename(dest)
        print(dest)
        return
    project = location(args.project)
    if args.cmd == "starter":
        return starter(project)
    if args.cmd == "import":
        meta,files,_=neko.read_package(args.file,args.sha256)
        return add(project,None,args.name or meta["name"],files,{})
    if args.cmd == "animate":
        return animate(project, args)
    if args.cmd == "create":
        name, art, changes = describe(args)
        add(project, None if project.exists() else args.app, name, art, changes)
        build(project)
    elif args.cmd in ("add", "new"):
        add(project, getattr(args, "app", None), args.name, args.art, behavior(args))
    else:
        build(project, args.cmd == "validate", args.strict)


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, TypeError, KeyError, subprocess.CalledProcessError) as e:
        sys.exit(f"Studio · {e}")
