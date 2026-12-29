"""Local tests for the preview server. No checkout, token or network needed."""
from concurrent.futures import ThreadPoolExecutor
from threading import Event
import time
import os
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]/"scripts"))
import gallery
import neko
from gallery_cache import DAY, GalleryCache


class CatalogTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        self.cache_dir = self.root/"cache"
        self.restart()
        self.cover = (neko.ROOT/"assets/samples/black/sit/001.png").read_bytes()
        self.path = self.root/"Previews/owner/bean.png"
        self.path.parent.mkdir(parents=True)
        self.path.write_bytes(self.cover)
        self.url = "https://github.com/Owner/Pets/releases/download/bean-v1.0.0/Bean.neko"
        self.row = dict(id="owner/bean", preview="Previews/owner/bean.png", version="1.0.0",
                        author="Owner", name="Bean", species="cat", license="MIT", tags=["tabby"],
                        formatVersion=1, minStudioVersion="0.5.2", bytes=28, frames=1, url=self.url,
                        sha256=neko.digest(b"x"*28), previewSha256=neko.digest(self.cover))
        self.index = self.root/"index.json"

    def load(self):
        self.index.write_text(json.dumps(dict(schemaVersion=1, pets=[self.row])))
        return self.get("index")

    def get(self, action):
        suffix = "/"+self.row["sha256"] if action != "index" else ""
        return self.server.get("/gallery/local/"+action+suffix)

    def test_fetch_only_selected_pinned_asset(self):
        with patch.object(gallery, "public", return_value=b"x"*28) as fetch:
            status, _, data = self.load()
            self.assertEqual(status, 200)
            self.assertNotIn("url", json.loads(data)[0])
            self.assertEqual(self.get("cover")[2], self.cover)
            fetch.assert_not_called()
            self.assertEqual(self.get("pack")[2], b"x"*28)
            fetch.assert_called_once_with(self.url, 28)
            self.assertEqual(self.get("pack")[2], b"x"*28)
            fetch.assert_called_once()
            (self.cache_dir/(self.row["sha256"]+".neko")).unlink()
            fetch.return_value = b"y"*28
            self.assertEqual(self.get("pack")[0], 422)

    def test_reject_bad_catalog(self):
        for field, value in [("id","../bean"), ("preview","../../top-secret"),
                             ("url",self.url.replace("github.com","example.org")),
                             ("url",self.url.replace("Owner","Other")),
                             ("url",self.url.replace("v1.0.0","v1.0.2")),
                             ("bytes",32*1024**2), ("sha256","not-a-digest"), ("install","run")]:
            with self.subTest(field=field), patch.dict(self.row, {field:value}):
                self.assertEqual(self.load()[0],422)

    def test_reject_stale_or_linked_previews(self):
        self.assertEqual(self.get("pack")[0],404)
        self.load()
        self.path.write_bytes(b"changed")
        self.assertEqual(self.get("cover")[0],422)
        self.path.unlink()
        self.path.symlink_to(self.index)
        self.assertEqual(self.get("cover")[0],422)
        self.index.write_text('{"schemaVersion":1,"pets":[]}')
        self.get("index")
        self.assertEqual(self.get("pack")[0],404)

    def remote(self, path, limit):
        return (self.root/path).read_bytes()

    def github(self, action):
        target = "/gallery/github/"+action
        if action in ("cover", "pack"):
            target += "/"+self.row["sha256"]
        return self.server.get(target)

    def restart(self):
        self.server = gallery.Gallery(self.root, self.cache_dir)

    def test_warm_start_offline_and_recovery(self):
        self.load()
        with patch.object(gallery, "remote_file", side_effect=self.remote) as request, \
                patch.object(gallery, "download", return_value=b"x"*28) as fetch:
            self.assertFalse(json.loads(self.github("index")[2])[0]["cached"])
            self.assertEqual(self.github("check")[0],200)
            self.assertEqual(self.github("cover")[2],self.cover)
            self.assertEqual(self.github("pack")[2],b"x"*28)
            self.assertEqual(request.call_count,2)
            self.restart()
            request.reset_mock()
            request.side_effect = OSError("offline")
            self.assertTrue(json.loads(self.github("index")[2])[0]["cached"])
            self.assertEqual(self.github("cover")[2],self.cover)
            self.assertEqual(self.github("pack")[2],b"x"*28)
            request.assert_not_called()
            self.assertEqual(self.github("check")[0],502)
            request.side_effect = lambda *_:b'{"schemaVersion":4}'
            self.assertEqual(self.github("refresh")[0],422)
            self.restart()
            self.assertEqual(self.github("index")[0],200)
            self.assertEqual(self.github("pack")[2],b"x"*28)
            fetch.assert_called_once()
            request.side_effect = self.remote
            self.index.write_text('{"schemaVersion":1,"pets":[]}')
            self.assertEqual(json.loads(self.github("refresh")[2]),[])
            self.assertEqual(self.github("pack")[0],404)

    def test_changed_manifest_and_cover_invalidate_separately(self):
        self.load()
        with patch.object(gallery, "remote_file", side_effect=self.remote) as read, \
                patch.object(gallery, "download", return_value=b"x"*28) as fetch:
            self.github("index")
            self.github("cover")
            self.github("pack")
            self.row.update(sha256=neko.digest(b"y"*28),version="1.0.1",url=self.url.replace("1.0.0","1.0.1"))
            self.load()
            self.assertFalse(json.loads(self.github("refresh")[2])[0]["cached"])
            self.assertEqual(self.github("cover")[2],self.cover)
            self.assertEqual(read.call_count,3)
            fetch.return_value=b"y"*28
            self.assertEqual(self.github("pack")[2],b"y"*28)
            self.assertEqual(fetch.call_count,2)
            self.assertEqual(self.get("pack")[2],b"y"*28)
            self.assertEqual(fetch.call_count,2)
            newer = (neko.ROOT/"assets/samples/orange/sit/001.png").read_bytes()
            self.row.update(previewSha256=neko.digest(newer),sha256=neko.digest(b"z"*28))
            self.path.write_bytes(newer)
            self.load()
            self.github("refresh")
            self.assertEqual(self.github("cover")[2],newer)
            self.assertEqual(read.call_count,5)

    def test_corrupt_cache_is_never_served(self):
        self.load()
        with patch.object(gallery,"remote_file",side_effect=self.remote) as read, \
                patch.object(gallery,"download",return_value=b"x"*28) as fetch:
            for action in ("index","cover","pack"):
                self.assertEqual(self.github(action)[0],200)
            for path in self.cache_dir.iterdir():
                path.write_bytes(b"!"*path.stat().st_size)
            self.restart()
            self.assertEqual(self.github("index")[0],200)
            self.assertEqual(self.github("cover")[2],self.cover)
            fetch.return_value=b"?"*28
            self.assertEqual(self.github("pack")[0],422)
            self.assertFalse(any(self.cache_dir.glob("*.neko")))
            self.assertEqual(read.call_count,4)
            self.assertEqual(fetch.call_count,2)

    def test_one_fetch_for_concurrent_tabs(self):
        self.load()
        ready,finish = Event(), Event()
        def slow(_):
            ready.set()
            self.assertTrue(finish.wait(3))
            return b"x"*28
        with patch.object(gallery,"download",side_effect=slow) as fetch, ThreadPoolExecutor(2) as pool:
            first = pool.submit(self.get,"pack")
            self.assertTrue(ready.wait(3))
            second = pool.submit(self.get,"pack")
            finish.set()
            self.assertEqual(first.result()[2],b"x"*28)
            self.assertEqual(second.result()[2],b"x"*28)
            fetch.assert_called_once()

    def test_background_sync_does_not_block_cache(self):
        self.load()
        with patch.object(gallery,"remote_file",side_effect=self.remote):
            self.github("index")
            self.github("cover")
        self.restart()
        self.github("index")
        ready,finish = Event(), Event()
        def slow(*args):
            ready.set()
            self.assertTrue(finish.wait(3))
            return self.remote(*args)
        with patch.object(gallery,"remote_file",side_effect=slow), ThreadPoolExecutor(2) as pool:
            check = pool.submit(self.github,"check")
            self.assertTrue(ready.wait(3))
            try:
                self.assertEqual(pool.submit(self.github,"index").result(timeout=1)[0],200)
                self.assertEqual(pool.submit(self.github,"cover").result(timeout=1)[2],self.cover)
            finally:
                finish.set()
            self.assertEqual(check.result()[0],200)

    def test_cleanup_retains_recent_entries_and_unrelated_files(self):
        cache = GalleryCache(self.cache_dir,max_bytes=80)
        names = [neko.digest(b)+"."+ext for b,ext in [(b"a"*30,"neko"),(b"b"*30,"png"),(b"c"*30,"neko")]]
        cache.write(names[0],b"a"*30)
        cache.write(names[1],b"b"*30)
        for i,name in enumerate(names[:2]):
            old=time.time()-(4-i)*DAY
            os.utime(self.cache_dir/name,(old,old))
        self.assertEqual(cache.read(names[0],30),b"a"*30)
        cache.write(names[2],b"c"*30)
        self.assertTrue((self.cache_dir/names[0]).exists())
        self.assertFalse((self.cache_dir/names[1]).exists())
        other=self.cache_dir/"my-own.neko"
        other.write_bytes(b"untouched")
        link=self.cache_dir/names[1]
        link.symlink_to(other)
        old=time.time()-31*DAY
        for file in (other,self.cache_dir/names[0]):
            os.utime(file,(old,old))
        cache.maintain()
        self.assertTrue((self.cache_dir/names[0]).exists())
        with patch('gallery_cache.time.monotonic',return_value=cache.next_cleanup+1):
            cache.maintain()
        self.assertFalse((self.cache_dir/names[0]).exists())
        self.assertTrue(link.is_symlink())
        self.assertEqual(other.read_bytes(),b"untouched")
        self.assertTrue((self.cache_dir/names[2]).exists())

    def test_unavailable_cache_and_failed_write(self):
        self.load()
        with patch.object(gallery,"download",return_value=b"x"*28), \
                patch("gallery_cache.tempfile.NamedTemporaryFile",side_effect=OSError("no space")):
            self.assertEqual(self.get("pack")[2],b"x"*28)
        with tempfile.TemporaryDirectory() as external:
            link = self.root/"symlink"
            link.symlink_to(external)
            store = GalleryCache(link)
            store.write("f"*64+".png",b"data")
            self.assertEqual(list(Path(external).iterdir()),[])

    def test_recipe_from_an_earlier_studio(self):
        self.row.pop("url")
        self.row.update(id="laplace825/bean",preview="Previews/laplace825/bean.png",
                        studio=dict(sample="black", version="0.5.3", options={"personality":"lazy"}))
        target = self.root/self.row["preview"]
        target.parent.mkdir()
        self.path.rename(target)
        pack = gallery.sample(self.row,self.cover)
        self.row.update(bytes=len(pack),sha256=neko.digest(pack))
        self.assertEqual(self.load()[0],200)
        self.assertEqual(self.get("pack")[2],pack)
        with patch.object(gallery,"sample",side_effect=AssertionError("unnecessary rebuild")):
            self.assertEqual(self.get("pack")[2],pack)
        self.row["studio"]["sample"]="../black"
        self.assertEqual(self.load()[0],422)


if __name__ == "__main__":
    unittest.main()
