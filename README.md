# Neko Cursor Studio

[简体中文](docs/README.zh-CN.md) · [Full guide](docs/guidance.md) · [Changelog](docs/CHANGELOG.md) · [Releases](https://github.com/Laplace825/Neko-Cursor-Studio/releases)

**Give your Mac a cat that chases the cursor.** Drag a file and watch it push a ball of yarn with its forehead. Stop moving and it curls up for a nap. Pick a black cat, calico, ginger tabby, Maine Coon or Ragdoll, or make your own with the included Codex Skill.

[![Five cats chase the pointer, push yarn and carry a fish. A new cat arrives in Studio and naps outside a window.](assets/showcase/trailer.webp)](assets/showcase/trailer.mp4)

**[▶ Watch with sound (20 seconds · 1080p MP4)](assets/showcase/trailer.mp4)**

## Try it in your browser

Download the repository or unzip the [Studio Skill ZIP](https://github.com/Laplace825/Neko-Cursor-Studio/releases/latest), then open `assets/web/index.html` locally. Choose a pet in the top right, double-click the sample file to rename it or drag it around. Drop in a `.neko` file to try a new pet offline. Your real files stay untouched.

Try **Settings → Window simulation → Excluded window**. Cross any edge and the cat taps the window, meows twice in silence, tilts its head and wanders off to sleep.

Open **Settings → Reading test** and point at a line. Your cat steps aside while you read. Tap **H** to hide it for ten seconds, or hold and release for a quick peek. Change the key under **Settings → Hide shortcut**. The Mac app defaults to **⌃⇧⌘H** under **Keep clear → Change shortcut…**.

### Try Pip in Pet Gallery

With Python 3.9+ installed, run `zsh scripts/studio preview` in the Skill folder. Open the address it prints, click the paw icon and search for **Pip**. Click **Try** to meet the mint tabby, then **End trial** to switch back. Your Mac app stays unchanged.

[Gallery sources and offline cache](docs/guidance.md#pet-gallery) · [Browse the Pets catalog](https://github.com/Laplace825/Neko-Cursor-Pets)

## Install the Mac app

Requires **macOS 14 or later** on Apple silicon or Intel. The app runs without Codex, Python or Xcode. Download the **DMG** from the [latest release](https://github.com/Laplace825/Neko-Cursor-Studio/releases/latest) or [build the five-cat app from source](docs/guidance.md#build-the-five-cat-app).

Already added your own pets? [Update from your project](docs/guidance.md#update-or-uninstall) to keep them.

1. Quit any earlier version. Open the DMG and drag **Neko Cursor.app** to **Applications**.
2. Eject the disk and open **Neko Cursor** from Applications.
3. Click the cat in the menu bar to switch pets, try a personality or pause. There’s no Dock icon.

The app is **not notarized by Apple**. If macOS can’t verify the developer, [check the source and follow the first-launch steps](docs/guidance.md#first-launch). Stop if macOS reports damage or malware.

## Make your own pet

This whole repository is a Codex Skill. You’ll need Python 3.9+ and Xcode Command Line Tools. Run these commands in the folder containing `SKILL.md`.

```sh
zsh scripts/studio doctor
zsh scripts/studio install
```

Start a new Codex conversation and try this request.

> Use `$neko-cursor-studio` to add a sleepy mint tabby named Pip to my app. When I drag a file, Pip should push a blue ball of yarn.

![A Ragdoll and a mint tabby running, pushing yarn and falling asleep](assets/showcase/poses.png)

[Add a pet to the five-cat app](docs/guidance.md#add-pets-to-the-five-cat-app) · [Share a pet](docs/guidance.md#share-a-pet) · [Create an animation](references/animations.md)

## Contributors

- [Laplace825](https://github.com/Laplace825) — creator and maintainer
- OpenAI Codex — AI collaborator on interaction design, implementation and testing

Based on [SpaceX-Vision/CatCursor](https://github.com/SpaceX-Vision/CatCursor). [MIT license](LICENSE) · [Security policy](docs/SECURITY.md) · [Third-party notices](assets/template/THIRD_PARTY_NOTICES.md)
