"""Local Studio preview. Serve a single self-contained document on loopback."""
import argparse
import base64
import json
import struct
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

HTML = Path(__file__).resolve().parents[1] / "assets/web/index.html"


def project_cast(project):
    project = project.expanduser().resolve(strict=True)
    def read(relative):
        path = (project / relative).resolve(strict=True)
        path.relative_to(project)
        return path.read_bytes()

    name = json.loads(read("studio.json"))["name"]
    if not name or Path(name).name != name:
        raise ValueError("应用名无效")
    frames = Path("dist") / (name + ".app") / "Contents/Resources/Frames"
    book = json.loads(read(frames / "index.json"))
    if not book["pets"] or not book["frames"]:
        raise ValueError("工程中没有可用角色")
    # Retain the creator and licence when re-exporting a compiled project.
    for pet in book["pets"]:
        title = pet["title"]
        if Path(title).name != title or title in (".", ".."):
            raise ValueError("Invalid pet name")
        info = {}
        for key in ("manifest.json", "LICENSE", "CREDITS.md"):
            path = project / "Pets" / title / key
            if not path.is_file():
                continue
            path.resolve().relative_to(project)
            if path.stat().st_size > 262144 or path.is_symlink() or path.parent.is_symlink():
                raise ValueError("Invalid pet metadata")
            if key == "manifest.json":
                info["manifest"] = json.loads(path.read_text(encoding="utf-8"))
                info["manifest"].pop("files", None)
            else:
                info[key] = path.read_text(encoding="utf-8")
        pet["packInfo"] = info
    for i, frame in enumerate(book["frames"]):
        png = read(frames / ("%d.png" % i))
        if not png.startswith(b"\x89PNG\r\n\x1a\n"):
            raise ValueError("工程中有无效的 PNG")
        frame["url"] = "data:image/png;base64," + base64.b64encode(png).decode("ascii")
    # Titles come from user-selected file names. Keep them inside the JSON element.
    return json.dumps(book, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")


def kit(embedded=False):
    assets = HTML.parents[1]
    art = assets / "template/Art"
    props = {}
    for key in ("yarn","tennis","seed","fish","file"):
        folder = art / ("Yarn" if key == "yarn" else "Props/" + key)
        props[key] = [("data:image/png;base64," + base64.b64encode(path.read_bytes()).decode("ascii")
                       if embedded else "../" + path.relative_to(assets).as_posix())
                      for path in sorted(folder.glob("*.png"))]
        if not props[key]:
            raise ValueError("Missing prop: " + key)
    return json.dumps(dict(profiles=json.loads((art / "profiles.json").read_text()),props=props,
                           version=(assets.parent / "VERSION").read_text().strip(),
                           pack=json.loads((assets / "pack.json").read_text()),
                           license=(assets.parent / "LICENSE").read_text(),
                           credits=(assets / "template/THIRD_PARTY_NOTICES.md").read_text()),
                      separators=(",",":")).replace("<", "\\u003c")


def demo(embedded=False):
    assets = HTML.parents[1]
    book = {"pets": [], "frames": [], "demo": True}
    def add(paths, options=None):
        ids = []
        for path in sorted(paths):
            raw = path.read_bytes()
            w,h = struct.unpack(">II",raw[16:24])
            url = ("data:image/png;base64," + base64.b64encode(raw).decode("ascii") if embedded
                   else "../" + path.relative_to(assets).as_posix())
            ids.append(len(book["frames"]))
            book["frames"].append(dict(width=w, height=h, x=-w//2 if options else -47,
                y=-round(h*options["anchor"]) if options else -85, url=url))
        if not ids:
            raise ValueError("Missing demo frames")
        return ids

    for name, zh, en in [("black","黑猫","Black"), ("orange","橘猫","Ginger"), ("calico","三花猫","Calico"),
                         ("maine","缅因猫","Maine Coon"), ("ragdoll","布偶猫","Ragdoll")]:
        base = assets / "samples" / name
        options = json.loads((base/"settings.json").read_text())
        clips = {key: add((base/key).glob("*.png"), options)
                 for key in "idle walk run pawLeft pawRight pawBoth sit stretch joy lieDown sleep wake roll spinFall push carry biteFish watch pounce glance nuzzle startle walkAway settleAway sleepRight barrier barrierTop barrierBottom meow meowTop meowBottom meowRight meowEn meowTopEn meowBottomEn meowRightEn puzzled puzzledTop puzzledBottom puzzledRight turnAway turnAwayTop turnAwayBottom".split()}

        animations = []
        for meta in sorted((base / "Animations").glob("*/animation.json")):
            entry = json.loads(meta.read_text())
            clips["custom." + entry["id"]] = add(meta.parent.glob("*.png"), options)
            animations.append(entry)
        book["pets"].append(dict(title=zh,english=en,options=options,clips=clips,animations=animations,
                                contacts=json.loads((base/"contacts.json").read_text())))
    return json.dumps(book, ensure_ascii=False, separators=(",",":"))


def document(project):
    page = HTML.read_text(encoding="utf-8")
    data = project_cast(project) if project else demo(embedded=True)
    # Never execute pet names as markup, even for a locally generated document.
    page = page.replace('<script src="kit.js"></script>', '<script>window.STUDIO_KIT='+kit(True)+';</script>')
    for name in ("landscape", "language", "controls", "motion", "pack", "avoidance", "preview", "gallery"):
        src = (HTML.parent / (name + ".js")).read_text(encoding="utf-8")
        page = page.replace('<script src="'+name+'.js"></script>', '<script>\n'+src+'\n</script>')
    page = page.replace('<script src="demo.js"></script>',
                        '<script>window.STUDIO_CAST='+data.replace("<", "\\u003c")+';</script>')
    return page.encode("utf-8")


def main():
    parser = argparse.ArgumentParser(prog="studio preview", description="Local preview / 启动本地桌宠预览")
    parser.add_argument("--refresh-demo", action="store_true", help="Rebuild the built-in frame index")
    parser.add_argument("--project", type=Path, help="已构建的 Studio 工程目录")
    parser.add_argument("--port", type=int, default=8765, help="本地端口，默认 8765，传 0 自动选择")
    parser.add_argument("--pets", type=Path, help="Local Neko-Cursor-Pets catalog / 本地宠物目录")
    args = parser.parse_args()
    if args.refresh_demo:
        (HTML.parent / "kit.js").write_text("// Generated by scripts/studio preview --refresh-demo\nwindow.STUDIO_KIT="+kit(True)+";\n", encoding="utf-8")
        (HTML.parent / "demo.js").write_text("// Generated by scripts/studio preview --refresh-demo\nwindow.STUDIO_CAST="+demo()+";\n", encoding="utf-8")
        return
    try:
        from gallery import Gallery
        folder = args.pets or HTML.parents[3]/"neko-cursor-pets"
        gallery = Gallery(folder)
        default = b"local" if args.pets or (folder/"index.json").is_file() else b"github"
        page = document(args.project).replace(b"<body>", b'<body data-gallery="'+default+b'">', 1)
    except (OSError, ValueError, KeyError, TypeError) as error:
        parser.error("预览加载失败，请检查路径并先构建工程。%s" % error)

    class Handler(BaseHTTPRequestHandler):
        def respond(self, head=False):
            host = self.headers.get("Host", "")
            if host not in (f"127.0.0.1:{self.server.server_port}", f"localhost:{self.server.server_port}"):
                return self.send_error(403)
            path = self.path.split("?")[0]
            if path in ("/", "/index.html"):
                status, mime, data = 200, "text/html; charset=utf-8", page
            elif not head and path.startswith("/gallery/"):
                # Require a same-origin fetch. No CORS or ambient browser credentials.
                if (self.headers.get("X-Neko-Gallery") != "1"
                        or self.headers.get("Origin", "http://"+host) != "http://"+host
                        or self.headers.get("Sec-Fetch-Site", "same-origin") != "same-origin"):
                    return self.send_error(403)
                status, mime, data = gallery.get(path)
            else:
                return self.send_error(404)
            self.send_response(status)
            self.send_header("Content-Type", mime)
            self.send_header("Content-Length", str(len(data)))
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("Cross-Origin-Resource-Policy", "same-origin")
            self.send_header("Content-Security-Policy", "default-src 'none'; img-src data: blob:; "
                             "connect-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; "
                             "frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
            self.end_headers()
            if not head:
                try:
                    self.wfile.write(data)
                except (BrokenPipeError, ConnectionResetError):
                    pass

        def do_HEAD(self):
            self.respond(head=True)

        def do_GET(self):
            self.respond()

    class PreviewServer(ThreadingHTTPServer):
        def service_actions(self):
            super().service_actions()
            gallery.cache.maintain()

    try:
        with PreviewServer(("127.0.0.1", args.port), Handler) as server:
            print("Neko Cursor Studio  http://127.0.0.1:%d/  ·  Ctrl+C 停止" % server.server_port, flush=True)
            server.serve_forever()
    except (OSError, OverflowError) as error:
        parser.error("启动失败，端口占用时可加 --port 0 自动选择。%s" % error)
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
