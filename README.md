# Neko Cursor Studio

[简体中文](README.zh-CN.md) · [Artwork guide](references/art.md) · [MIT](LICENSE)

**Describe a pet and watch it chase your cursor.** This repository is a complete Codex Skill for creating native Mac menu bar companions. Start with one of five animated cats, bring a transparent PNG or draw your own motion sequences. All pets share one app.

![Mochi with purple yarn and a mint tabby with blue yarn in six poses](assets/showcase/poses.png)

> Use $neko-cursor-studio to make a mint cat named Pip. Give it a blue ball of yarn to push when I drag a file.

## Install the Mac app

Choose a file from [GitHub Releases](https://github.com/Laplace825/Neko-Cursor-Studio/releases). If no build is available yet, you can [install the Skill](#install-the-skill) or [build from source](#build-locally-without-codex).

| Goal | File | Requirements |
| --- | --- | --- |
| Get a cat that follows your cursor | `Neko-Cursor-vX.Y.Z-macOS-universal.dmg` | macOS 14 or later on Apple silicon or Intel |
| Create, try, import or share pets | `neko-cursor-studio-vX.Y.Z.zip` | Unzip for the complete Skill. The playground only needs a browser. |

**The DMG alone is enough to play.** It includes a black cat, a calico, a ginger tabby, a Maine Coon and a Ragdoll. No Codex, Python or Xcode required.

1. Quit any earlier copy. Open the DMG and drag **Neko Cursor.app** onto **Applications**. The disk also contains an offline guide, **Install · 安装说明.html**.
2. Wait for the copy to finish, eject the disk, then open **Neko Cursor** from Applications.
3. Look for a cat in the menu bar. The app has no main window or Dock icon. Move the pointer, click, double-click or drag a file to play. Click the cat to switch pets, change personalities, pause or quit. By default the system pointer stays visible and the cat hides in full screen.

### If macOS cannot verify the developer

The app is ad hoc signed, without a Developer ID signature or Apple notarization. Proceed only if you trust the source and have checked the file. If the release lists a SHA-256 digest, compare it with the output of `shasum -a 256` followed by the path to the DMG.

After trying to open the app once, go to **System Settings → Privacy & Security**, scroll to Neko Cursor, choose **Open Anyway**, and confirm when prompted. Managed Macs may restrict this option. See [Apple Support](https://support.apple.com/en-us/102445).

**Stop if macOS reports damage or malware.** Keep system protections enabled and verify the source and file integrity.

To update, quit and replace the stock app. If you have added your own pets, rebuild from your saved project to keep them. Replacing a custom build with this DMG restores the five stock pets. To uninstall, quit the app and move it to the Trash. You can keep your projects and pet packs.

## Try the playground

Open `assets/web/index.html` from a downloaded copy of the repository. Click, rename or drag the pretend file, scroll through the pet picker and try the three sizes. Switch between English and Chinese in Settings. The playground works offline. It never renames a real file.

![Offline desktop playground with a Ragdoll and floating settings](assets/showcase/playground.png)

## Share a pet

Drop a `.neko` file anywhere on the playground or click **+** to try it. Switch between up to four trials and test the pet with the pretend file. **Motion lab → Export .neko** saves your adjustments. Click **End trial** to remove that pet. Nothing is uploaded or installed.

```sh
scripts/studio pack @calico --id studio/calico --name Maple --tag cat -o Maple.neko
scripts/studio verify Maple.neko --json
```

Add it to an existing project with `scripts/studio import "$HOME/NekoCursorStudio" Maple.neko`, then run `scripts/studio build "$HOME/NekoCursorStudio"`. The [package guide](references/packages.md) covers creating a first project, preserving attribution and verifying downloads.

## Tune movement and personality

Open **Motion lab** on the left. Choose a clip, pause, play at ½× or ¼×, step in either direction, or scrub the timeline. The purple point marks the feet. Orange marks the grip in the drag preview. Try following and dragging on the desktop while you edit. Each pet keeps its changes until the page reloads.

Select a personality and click **Try it**. Classic tilts its head. Lively pounces. Aloof glances away before following. Lazy may pause to nap while chasing. Clingy nuzzles the pointer, and Shy jumps back when approached suddenly. A click or drag interrupts a nap.

**Preset** uses the personality defaults. **Custom** keeps its reactions and lets you tune distance, speed and time to sleep. Generated Mac apps also have a **Personality** menu with separate settings for each pet.

Type a value and press Enter or click elsewhere to apply it. Escape cancels the edit. The arrow beside a value resets just that field. Tracking uses the current personality preset, grip coordinates follow the drag mode, and the foot line retains the pet’s original precision. Use the arrow at the top of a panel to reset the group.

Enter a frame number starting at 1 to pause and jump to that frame. Set playback speed from 0.1× to 4×. In **Settings**, choose Small, Medium or Large, or enter a whole percentage from 55% to 116%. Dot color and opacity have separate resets. Size and dot settings stay in the browser. Playback controls affect the preview only.

![A Ragdoll with custom tracking and grip values in Motion lab](assets/showcase/motion.png)

While dragging the file, switch **Drag** between **Follow**, **Push** and **Carry**. The five cats follow at a normal gait, push the yarn with their foreheads or bite the fish by its tail and lean back. **Pull** can also be used without a prop.

Describe a personality and toy or pass explicit flags to `create`, `new` or `add`.

```sh
scripts/studio create "a lively calico named Maple pushing a sunflower seed"
scripts/studio create "a ragdoll" --name Sugar --personality shy --drag pull --prop fish
```

Use the project's `dist/Preview.html` to keep existing color choices. Click **Export JSON** in Motion lab to download `settings.json`, place the downloaded file in the corresponding `Pets/PET_NAME/` and run `scripts/studio build PROJECT`. Only the selected pet's settings are exported. See the [artwork and migration guide](references/art.md).

## Window rules and custom actions

In **Settings → Window simulation**, select **Excluded window** and move the pointer inside. Try all four edges. The cat paws at the edge you crossed, shows two silent bubbles (“Meow” or “喵” to match the interface language), tilts its head and turns to stroll away for a nap. Leave at any point to resume following. Press Escape to end the simulation.

![Four examples shown together, one for each window edge](assets/showcase/window.gif)

In a generated Mac app, choose **Excluded apps** in the menu bar to add apps or click an entry to remove it. The topmost ordinary window under the pointer wins, including inactive windows. **Hide in full screen** defaults to on. It checks whether the window covers the current display, so borderless windows can qualify too. Special overlays may behave differently. Without room or suitable art the pet hides temporarily and returns the system pointer. Detection uses window geometry and ownership without capturing pixels.

Motion lab offers controls for the selected pet's artwork. Select the calico to try **Wave**. To design another action, open **Request an animation**, choose a trigger and copy your request to Codex. The agent can use `scripts/studio animate` to add it to the existing app. See [animation authoring and upgrades](references/animations.md).

## Versions

`scripts/studio --version` prints the Skill version. The five-cat release tracks the Studio version. A new custom project starts at `1.0.0 (1)`. For example, these commands prepare a fix release at `1.0.1 (2)`. Use `minor` for new features and `major` for breaking changes. Building alone leaves the numbers unchanged. [Release notes](CHANGELOG.md)

```sh
scripts/studio version "$HOME/NekoCursorStudio"
scripts/studio version "$HOME/NekoCursorStudio" --bump patch
scripts/studio build "$HOME/NekoCursorStudio"
```


## Install the Skill

Unzip the Skill ZIP or clone this repository. The repository root is the Skill root. In its root directory run the following commands. The installer copies the Skill into `$CODEX_HOME/skills/neko-cursor-studio` or `~/.codex/skills/neko-cursor-studio` and refuses to overwrite an existing copy. If you already cloned it there, skip the install command.

```sh
zsh scripts/studio doctor
zsh scripts/studio install
```

Open a new Codex conversation and mention `$neko-cursor-studio`. Keep source projects outside the Skill directory so you can update the Skill independently. Native builds require macOS 14 or newer, Xcode Command Line Tools with a macOS 14+ SDK, and Python 3.9+. Run `xcode-select --install` for missing compiler tools. The generated app runs without Python, Node.js or a browser.

### Add pets to the five-cat app

Use the same Skill version as your installed app. If you already have a matching project, keep working in it. For a fresh installation from the DMG, run `starter` once to recreate the editable five-cat project with the matching bundle ID. This command refuses to overwrite an existing directory.

```sh
PROJECT="$HOME/NekoCursorStudio"
scripts/studio starter "$PROJECT"
scripts/studio build "$PROJECT"
scripts/studio update --check "$PROJECT" "/Applications/Neko Cursor.app" --keep-current
```

The last command checks compatibility without changing your installation. Import a pet with `scripts/studio import "$PROJECT" Maple.neko`, build again and repeat the check. To apply the update, run the checked command without `--check`. The standalone app plays bundled pets. Try `.neko` files in the playground and use the Skill to add them permanently.

## Build locally without Codex

From this repository, one command creates an editable project and builds a signed local app, a ZIP, a contact sheet and a self-contained HTML preview.

```sh
scripts/studio create "a mint cat named Pip with a blue ball"
open "$HOME/NekoCursorStudio/dist/Preview.html"
open "$HOME/NekoCursorStudio/dist/Neko Cursor.app"
```

Add another pet to the same project. Quit any running copy from `dist` before rebuilding it. Switch pets in the menu bar.

```sh
scripts/studio create "a ragdoll named Mochi with a purple ball"
scripts/studio validate "$HOME/NekoCursorStudio" --strict
```

The offline prompt parser recognizes common English and Chinese names for supported models, coat and yarn colors, and drag actions. For precise control, pass `--name`, `--art`, `--drag`, `--fur` or `--ball`. Use a new name for each addition. For a custom design, supply a transparent PNG or an action folder. One PNG gets fallback movement. To animate individual limbs, supply additional poses.

| Task | Command or input |
| --- | --- |
| Choose a built-in cat | `--art @black`, `@orange`, `@calico`, `@maine` or `@ragdoll` |
| Customize a ginger coat and yarn | `--art @orange --fur '#60BFA8' --ball '#4D83EA'` |
| Import your art | `scripts/studio create "my pet" --name Bean --art ~/Pictures/Bean.png --drag follow` |
| Use a specific project | `--project ~/MyPets` on create. Set its app name once with `--app "My Pets"` |
| Edit or review a pet | Change `Pets/<name>/`, then run `scripts/studio validate ~/MyPets` and `scripts/studio build ~/MyPets` |
| Serve a built project on loopback | `scripts/studio preview --project ~/MyPets --port 0` and Ctrl+C to stop |
| Generate additional pets | See [optional models](references/art.md#optional-models) for rabbit, hamster and dog rigs |

## On your Mac

- Every **Pointer** mode keeps your pet visible. **Pet + system pointer** is the default. **Pet + dot** marks the click location with a dot and shows the pointer while dragging. **Pet only** hides both markers and keeps drag animations. Hold Option and move to reveal the pointer temporarily.
- Choose **Pointer → Dot appearance…** to try six presets or a custom color on light and dark backgrounds. Opacity ranges from 10% to 100% and defaults to 60% with a red dot. Closing the panel saves the style. Changing the style leaves the pointer mode unchanged. In the playground, **Settings → Customize dot** is always available. Click the color wheel or enter a hex value like #2586FF, then adjust opacity. **Show dot** controls visibility on the playground.
- Hiding the pointer relies on a private macOS interface. If unavailable, the pointer stays visible. Use **Pet + system pointer** on remote desktops.
- Click to swipe, double-click to celebrate, drag to play and stop moving to let your pet fall asleep. Deep sleep stops animation refresh. The menu includes pause, size, pointer, language and frame rate controls.
- By default, custom builds target the local Mac. The release DMG contains both architectures. Both use ad hoc signing without Apple notarization. The app processes input locally. Build trusted source and use art you have permission to share.
- For an installed copy outside `dist`, use `scripts/studio update --check PROJECT "/path/to/App.app" PET`, then repeat without `--check`. The updater verifies the bundle and existing pets, attempts rollback on failure, and retains no old version after success. Use `--keep-current` instead of a name to preserve the selection. Only matching Studio projects can update their own apps.

## Development

The portable format is a folder of PNG sequences and [settings.json](references/art.md). Web preview sources live under `assets/web/`. Refresh the demo frame list with `scripts/studio preview --refresh-demo` after editing the samples. The Swift compiler and macOS app are in `assets/template/`. The Skill starts at [SKILL.md](SKILL.md).

Run `python3 tests/packs.py` to check package handling and `python3 tests/smoke.py` on macOS to build and update an isolated test app. For optional browser tests, make Playwright and Chromium available to Node, then run `node tests/packs.cjs`, `node tests/preview.cjs`, `node tests/controls.cjs`, `node tests/motion.cjs`, `node tests/windows.cjs`, `node tests/meow.cjs` and `node tests/entries.cjs`. Set `CHROME_BIN` to use a local Chrome executable. The browser test uses local files.

For a local two-file release, follow the [maintainer guide](references/release.md).

## Credits

Based on [SpaceX-Vision/CatCursor](https://github.com/SpaceX-Vision/CatCursor). Thank you to the CatCursor contributors for the rig, animation and native cursor work. See [third-party notices](THIRD_PARTY_NOTICES.md) and the [MIT license](LICENSE).
