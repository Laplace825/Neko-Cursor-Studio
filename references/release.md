# Local release · 本地打包

## Versioning

Studio uses `MAJOR.MINOR.PATCH`. The repository's [VERSION](../VERSION) is the Skill version. Prefix that value with `v` for release tags and use `neko-cursor-studio-vX.Y.Z.zip` for a release archive. The stock five-cat app follows the Studio version. Custom apps have their own version and integer build number.

Studio 使用三段式版本号，仓库中的 [VERSION](../VERSION) 同时用于 Skill 和五猫发行版。发布标签在版本号前加 `v`。自定义工程独立维护版本号和构建号。

| Change · 变更 | Version · 示例 |
| --- | --- |
| Incompatible project format or command changes · 不兼容的工程格式或命令 | `1.2.3 → 2.0.0` |
| New compatible features · 兼容旧配置的新功能 | `0.1.0 → 0.2.0` |
| Fixes, wording or tuning · 修复、文案或体验微调 | `0.2.0 → 0.2.1` |

Use the highest applicable change and reset the fields to its right. `0.x.y` is the development series. Reserve `1.0.0` for the first stable Studio release. 一次发布取影响最大的改动，右侧位归零。工作中的提交和重复构建不改变版本。

## Build · 打包

The release script reads a clean Git checkout on a Mac with a logged-in desktop. Run the commands from the repository root. Set `VERSION` and update [the changelog](../docs/CHANGELOG.md) before committing. Refresh the web kit with `scripts/studio preview --refresh-demo` after changing the version, shared pack rules or pet art. Review the contents of the commit, including every pet and licence.

使用已登录图形桌面的 Mac，在主仓库根目录操作。先更新 `VERSION` 和[版本记录](../docs/CHANGELOG.md)，运行 `scripts/studio preview --refresh-demo` 更新网页内的版本和角色索引。检查素材与许可并提交。打包读取工作树干净的本地仓库，以当前提交为准。

```sh
scripts/studio doctor
python3 tests/packs.py
python3 tests/smoke.py
python3 -m venv .venv
.venv/bin/python -m pip install -r scripts/distribution/requirements.txt
.venv/bin/python scripts/release.py
```

Only maintainers need the packaging dependencies. The script archives the commit with a `neko-cursor-studio/` root, unpacks it and builds its five-cat starter. Both CPU slices target macOS 14+. After local ad hoc signing, it verifies the bundle, creates and mounts the disk image read-only, checks the guide and alias, copies the app to a temporary folder and runs the native self-test there. The self-test exercises the host CPU. Test on the other CPU before claiming runtime coverage on both.

只有维护者打包时需要上述 Python 依赖。脚本从 Skill ZIP 解压源码，严格构建五只猫，合并双架构、临时签名、校验磁盘、只读挂载、检查说明和快捷方式，再复制到临时目录自测。自测仅运行本机架构。该过程不安装、不进行 Apple 公证，也不操作远端仓库。

`dist/vX.Y.Z/` contains two files. If that directory already exists, move it aside before repeating a release. Keep artifacts out of Git. The script prints the source commit and SHA-256 digests and never creates a tag or uploads files.

- `Neko-Cursor-vX.Y.Z-macOS-universal.dmg` contains the menu bar app, a shortcut to Applications and the bilingual offline guide.
- `neko-cursor-studio-vX.Y.Z.zip` contains the complete Skill and its source.

For a later GitHub release, match the tag to the printed commit. Attach only these two files and include their hashes, the macOS minimum and the signing notice in the release notes. GitHub adds its own source archives automatically. [GitHub release documentation](https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases)

输出目录只包含 DMG 和完整 Skill ZIP，已存在时请先移走旧目录。日后发布时核对提交和标签，把两个文件的校验值、最低系统版本和未公证说明写在发布说明中。GitHub 自动生成的源码下载链接会另行显示。
