"""Read-only, on-demand access to the Pets catalog for the loopback preview."""
import argparse
import base64
import json
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import zlib
from threading import BoundedSemaphore, Lock
import time
from urllib.parse import urlsplit
from urllib.request import build_opener, HTTPRedirectHandler

import neko
from gallery_cache import GalleryCache, INDEX, DEFAULT_DIR

REPO = "Laplace825/Neko-Cursor-Pets"
ROOT = Path(__file__).resolve().parents[1]
INDEX_LIMIT = 4 * 1024**2
PNG_LIMIT = 256 * 1024
SHA = r"[a-f0-9]{64}"
KEY = r"[a-z0-9](?:[a-z0-9-]{0,37}[a-z0-9])?/" + neko.SLUG
ASSET = re.compile(r"https://github\.com/([a-zA-Z0-9-]+/[a-zA-Z0-9_-][a-zA-Z0-9_.-]{0,99})"
                   r"/releases/download/([a-zA-Z0-9_.-]+)/([a-zA-Z0-9][a-zA-Z0-9_.-]{0,159}\.neko)")


def require(ok):
    if not ok:
        raise ValueError("Invalid gallery data")


def local_file(root, name, limit):
    path = root / name
    if not path.exists():
        raise FileNotFoundError(name)
    require(path.is_file() and path.resolve() == path and path.stat().st_size <= limit)
    with path.open("rb") as f:
        data = f.read(limit + 1)
    require(len(data) <= limit)
    return data


class AssetRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        dest = urlsplit(newurl)
        require(dest.scheme == "https" and dest.netloc in (
            "github.com", "release-assets.githubusercontent.com", "objects.githubusercontent.com"))
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def public(url, limit):
    with build_opener(AssetRedirect()).open(url, timeout=20) as response:
        data = response.read(limit + 1)
    require(len(data) <= limit)
    return data


def github(path, limit, accept="application/vnd.github+json"):
    # Only this fixed repository can use the user's local GitHub CLI credentials.
    result = subprocess.run(["gh", "api", "--hostname", "github.com", f"repos/{REPO}/{path}",
                             "-H", "Accept: " + accept], timeout=30, check=True,
                            stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, stdin=subprocess.DEVNULL)
    require(len(result.stdout) <= limit)
    return result.stdout


def remote_file(name, limit):
    if shutil.which("gh"):
        try:
            info = json.loads(github("contents/" + name + "?ref=main", 2*limit))
            require(info["type"] == "file" and info["size"] <= limit)
            if info.get("encoding") == "base64":
                data = base64.b64decode(info["content"].replace("\n", ""), validate=True)
            else:
                data = github("contents/"+name+"?ref=main", limit, "application/vnd.github.raw")
            require(len(data) == info["size"])
            return data
        except subprocess.CalledProcessError:
            pass  # A public catalog also works without a signed-in gh.
    return public(f"https://raw.githubusercontent.com/{REPO}/main/{name}", limit)


def release(item):
    match = ASSET.fullmatch(item["url"])
    owner, slug = item["id"].split("/")
    require(match and match[1].split("/")[0].lower() == owner)
    require(match[2] in ("v"+item["version"], slug+"-v"+item["version"]))
    return match


def download(item):
    repo, tag, name = release(item).groups()
    size = item["bytes"]
    if repo.lower() == REPO.lower() and shutil.which("gh"):
        try:
            info = json.loads(github("releases/tags/"+tag, INDEX_LIMIT, "application/vnd.github+json"))
            asset = next((a for a in info["assets"] if a["name"] == name), None)
            require(asset and asset["size"] == size and type(asset["id"]) is int)
            return github("releases/assets/"+str(asset["id"]), size, "application/octet-stream")
        except subprocess.CalledProcessError:
            pass
    return public(item["url"], size)


def validate(item):
    require(isinstance(item, dict))
    source = "studio" if "studio" in item else "url"
    require(set(item) == neko.META | {"preview", "previewSha256", "sha256", "bytes", "frames", source})
    require(all(neko.text(item[k]) for k in ("author", "species", "name", "license")))
    name = item["name"]
    require(not name.startswith((".", "-")) and not re.search(r"[/\\:]", name) and len(name.encode()) <= 160)
    require(re.fullmatch(KEY, item["id"]) and item["preview"] == "Previews/"+item["id"]+".png")
    require(all(re.fullmatch(SHA, item[k]) for k in ("sha256", "previewSha256")))
    require(type(item["bytes"]) is int and 22 <= item["bytes"] <= neko.RULES["maxArchive"])
    require(type(item["frames"]) is int and 0 < item["frames"] < neko.RULES["maxEntries"])
    require(isinstance(item["tags"], list) and len(item["tags"]) <= 16
            and all(neko.text(t, 32) for t in item["tags"]))
    require(type(item['formatVersion']) is int and item['formatVersion'] == neko.RULES['formatVersion'])
    neko.version(item["version"])
    neko.version(item["minStudioVersion"])
    if source == "url":
        release(item)
    else:
        spec = item["studio"]
        require(item["id"].startswith(REPO.split("/")[0].lower()+"/"))
        require(isinstance(spec, dict) and set(spec) == {"options", "sample", "version"})
        require(spec["sample"] in ("orange", "black", "calico", "maine", "ragdoll"))
        require(isinstance(spec["options"], dict) and set(spec["options"]) <=
                {"drag", "personality", "prop", "furColor", "ballColor"})
        neko.version(spec["version"])


def sample(item, cover):
    """Mirror the deterministic Studio recipe. Never execute scripts from Pets."""
    spec = item["studio"]
    with tempfile.TemporaryDirectory() as tmp:
        folder, output = Path(tmp)/"art", Path(tmp)/"trial.neko"
        shutil.copytree(ROOT/"assets/samples"/spec["sample"], folder, symlinks=True,
                        ignore=shutil.ignore_patterns(".*"))
        require(not any(p.is_symlink() for p in folder.rglob("*")))
        settings = folder/"settings.json"
        options = json.loads(settings.read_bytes())
        # Match Studio's original insertion order, regardless of the catalog's JSON order.
        for key in ("drag", "personality", "prop", "furColor", "ballColor"):
            if key in spec["options"]:
                options[key] = spec["options"][key]
        settings.write_bytes((json.dumps(options, indent=2)+"\n").encode())
        (folder/"preview.png").write_bytes(cover)
        args = argparse.Namespace(**{k:item[k] for k in neko.META}, output=output)
        neko.pack(folder, item["name"], args, built_in=True)
        return output.read_bytes()


def parse_index(raw):
    data = json.loads(raw)
    require(isinstance(data, dict) and data.get("schemaVersion") == 1 and isinstance(data.get("pets"), list))
    rows, names = {}, set()
    for item in data["pets"]:
        validate(item)
        require(item["id"] not in names and item["sha256"] not in rows)
        names.add(item["id"])
        rows[item["sha256"]] = item
    return rows


class Catalog:
    def __init__(self, root=None, cache=None):
        self.root = root
        self.cache = cache or GalleryCache()
        self.rows = None
        self.workers = BoundedSemaphore(4)
        self.refresh_lock = Lock()
        self.checked = None

    def snapshot(self, action):
        if self.root:
            # Local edits, including removals, must be visible immediately.
            self.rows = parse_index(local_file(self.root, "index.json", INDEX_LIMIT))
            return self.rows
        if action == "index" and self.rows is not None:
            return self.rows
        requested = time.monotonic()
        with self.refresh_lock:
            if action == "index":
                if self.rows is not None:
                    return self.rows
                raw = self.cache.read(INDEX, INDEX_LIMIT)
                if raw is not None:
                    try:
                        self.rows = parse_index(raw)
                        return self.rows
                    except (ValueError, KeyError, TypeError, RecursionError):
                        pass
            # Coalesce concurrent checks. Manual refresh bypasses the one-minute cooldown.
            if self.checked is not None and requested-self.checked < (0 if action=="refresh" else 60):
                return self.rows
            self.checked = None
            raw = remote_file("index.json", INDEX_LIMIT)
            rows = parse_index(raw)
            self.cache.write(INDEX, raw)
            self.rows, self.checked = rows, time.monotonic()
            return rows

    def index(self, action="index"):
        rows = self.snapshot(action)
        packs = self.cache.packs()
        # The browser receives no download URLs or local paths.
        fields = neko.META | {"sha256", "previewSha256", "bytes", "frames"}
        return json.dumps([dict({k:item[k] for k in fields}, cached=packs.get(sha)==item["bytes"])
                           for sha,item in rows.items()], sort_keys=True).encode()

    def cover(self, item):
        def read():
            data = (local_file(self.root, item["preview"], PNG_LIMIT) if self.root
                    else remote_file(item["preview"], PNG_LIMIT))
            require(neko.digest(data) == item["previewSha256"])
            require(max(neko.png(data, "preview.png", 1024**2, preview=True)) <= 1024)
            return data
        if self.root:
            return read()
        # A changed cover has a new digest in the refreshed index.
        return self.cache.asset(item["previewSha256"], ".png", PNG_LIMIT, read)

    def package(self, item):
        require(neko.version(item["minStudioVersion"]) <= neko.version(neko.VERSION))
        def load():
            return sample(item, self.cover(item)) if "studio" in item else download(item)
        # The digest pins the entire manifest (including ID and version) and files.
        return self.cache.asset(item["sha256"], ".neko", neko.RULES["maxArchive"],
                                load, size=item["bytes"])


class Gallery:
    def __init__(self, folder, cache_dir=DEFAULT_DIR):
        self.cache = GalleryCache(cache_dir)
        self.catalogs = {"github": Catalog(cache=self.cache),
                         "local": Catalog(folder.expanduser().resolve(), self.cache)}

    def get(self, path):
        match = re.fullmatch(r"/gallery/(github|local)/(index|check|refresh|cover|pack)(?:/("+SHA+r"))?", path)
        if not match:
            return 404, "text/plain", b""
        source, action, key = match.groups()
        catalog = self.catalogs[source]
        if not catalog.workers.acquire(blocking=False):
            return 429, "text/plain", b""
        try:
            if key is None and (action == "index" or (source == "github" and action in ("check","refresh"))):
                return 200, "application/json", catalog.index(action)
            item = (catalog.rows or {}).get(key)
            if item and action == "cover":
                return 200, "image/png", catalog.cover(item)
            if item and action == "pack":
                return 200, "application/octet-stream", catalog.package(item)
            return 404, "text/plain", b""
        except (OSError, subprocess.SubprocessError, RecursionError):
            return 502, "text/plain", b""
        except (ValueError, TypeError, KeyError, zlib.error):
            return 422, "text/plain", b""
        finally:
            catalog.workers.release()
