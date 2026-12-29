"""Best-effort, per-user storage for one Pets catalog and immutable, verified assets."""
from concurrent.futures import Future
import os
from pathlib import Path
import re
import stat
import tempfile
from threading import RLock
import time

from neko import digest

DEFAULT_DIR = Path.home() / "Library/Caches/Neko-Cursor-Studio/PetGallery/v1"
DAY = 86400
INDEX = "github-main.json"
ASSET = re.compile(r"([a-f0-9]{64})\.(png|neko)")


class GalleryCache:
    def __init__(self, folder=DEFAULT_DIR, *, max_bytes=256*1024**2, max_idle=30*DAY):
        self.root = Path(folder).expanduser().absolute()
        self.max_bytes, self.max_idle = max_bytes, max_idle
        self.lock = RLock()
        self.pending = {}
        self.next_cleanup = 0
        self.maintain()

    def usable(self):
        try:
            self.root.mkdir(parents=True, exist_ok=True, mode=0o700)
            info = self.root.lstat()
            return (stat.S_ISDIR(info.st_mode) and info.st_uid == os.getuid()
                    and not info.st_mode & 0o077)
        except OSError:
            return False

    def maintain(self, force=False):
        """Called by the preview server's idle hook and immediately after inserts."""
        if not force and time.monotonic() < self.next_cleanup:
            return
        with self.lock:
            if not force:
                self.next_cleanup = time.monotonic() + DAY
            if not self.usable():
                return
            now = time.time()
            entries, total = [], 0
            try:
                paths = list(self.root.iterdir())
            except OSError:
                return
            for path in paths:
                name = path.name
                temp = re.fullmatch(r"\.pending-[a-z0-9_]+", name)
                if not (temp or name == INDEX or ASSET.fullmatch(name)):
                    continue
                try:
                    info = path.lstat()
                    if not stat.S_ISREG(info.st_mode):
                        continue
                    if now - info.st_mtime >= (DAY if temp else self.max_idle):
                        path.unlink()
                    elif not temp:
                        entries.append((name == INDEX, info.st_mtime, path, info.st_size))
                        total += info.st_size
                except OSError:
                    continue
            if total > self.max_bytes:
                for _, _, path, size in sorted(entries):
                    try:
                        path.unlink()
                        total -= size
                    except OSError:
                        continue
                    if total <= self.max_bytes:
                        break

    def packs(self):
        """For UI badges only. Trial reads always check the full digest."""
        if not self.usable():
            return {}
        found = {}
        try:
            for path in self.root.glob("*.neko"):
                info = path.lstat()
                if stat.S_ISREG(info.st_mode) and time.time()-info.st_mtime < self.max_idle:
                    found[path.stem] = info.st_size
        except OSError:
            pass
        return found

    def read(self, name, limit, size=None):
        """Never trust a cached blob solely because its filename matches."""
        if name != INDEX and not ASSET.fullmatch(name):
            raise ValueError("Invalid cache key")
        with self.lock:
            if not self.usable():
                return None
            path = self.root/name
            try:
                info = path.lstat()
                if not stat.S_ISREG(info.st_mode):
                    return None
                if time.time()-info.st_mtime >= self.max_idle:
                    path.unlink()
                    return None
                length = limit + (65 if name == INDEX else 0)
                with path.open("rb") as f:
                    data = f.read(length+1)
                if name == INDEX:
                    expected, _, data = data.partition(b"\n")
                else:
                    expected = name.split(".")[0].encode()
                if len(data) > limit or (size is not None and len(data) != size) or digest(data).encode() != expected:
                    path.unlink()
                    return None
                os.utime(path, follow_symlinks=False)
                return data
            except OSError:
                return None

    def write(self, name, data):
        """An interrupted write or a full disk cannot destroy the last good file."""
        if name != INDEX and not ASSET.fullmatch(name):
            raise ValueError("Invalid cache key")
        if name == INDEX:
            data = digest(data).encode()+b"\n"+data
        with self.lock:
            if len(data)>self.max_bytes or not self.usable():
                return
            tmp = None
            try:
                with tempfile.NamedTemporaryFile(dir=self.root, prefix=".pending-", delete=False) as f:
                    tmp = Path(f.name)
                    f.write(data)
                tmp.replace(self.root/name)
                self.maintain(force=True)
            except OSError:
                if tmp:
                    try:
                        tmp.unlink(missing_ok=True)
                    except OSError:
                        pass

    def asset(self, sha, suffix, limit, load, *, size=None):
        """Share a single in-flight fetch, including across local and GitHub trials."""
        name = sha+suffix
        if not ASSET.fullmatch(name):
            raise ValueError("Invalid cache key")
        with self.lock:
            owner = name not in self.pending
            if owner:
                self.pending[name] = Future()
            task = self.pending[name]
        if not owner:
            return task.result()
        try:
            data = self.read(name, limit, size)
            if data is None:
                data = load()
                if len(data) > limit or (size is not None and len(data) != size) or digest(data) != sha:
                    raise ValueError("Asset does not match catalog")
                self.write(name, data)
            task.set_result(data)
            return data
        except Exception as error:
            task.set_exception(error)
            raise
        finally:
            with self.lock:
                del self.pending[name]
