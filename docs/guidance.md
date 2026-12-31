# Neko Cursor Studio guide

[Home](../README.md) · [简体中文](guidance.zh-CN.md) · [Changelog](CHANGELOG.md)

- **Play on a Mac** · [Install](#install-the-mac-app) · [First launch](#first-launch) · [Menu bar](#on-your-mac) · [Update or uninstall](#update-or-uninstall)
- **Try a pet** · [Offline playground](#try-the-playground) · [Pet Gallery](#pet-gallery) · [Personality and motion](#tune-movement-and-personality) · [Window rules and custom actions](#window-rules-and-custom-actions) · [Pet packs](#share-a-pet)
- **Create a pet** · [Install the Skill](#install-the-skill) · [Build the five-cat app](#build-the-five-cat-app) · [Add pets to it](#add-pets-to-the-five-cat-app) · [Start a custom project](#build-locally-without-codex)
- **Maintain a project** · [Versions](#versions) · [Development and testing](#development)

Run terminal commands from the Skill folder containing `SKILL.md`. Keep your editable project outside that folder. The examples use `~/NekoCursorStudio`. If you already have a project, use its path and keep its `studio.json` and `Pets/` together.

## Install the Mac app

Choose a file from [GitHub Releases](https://github.com/Laplace825/Neko-Cursor-Studio/releases). If a release is unavailable, download the repository to [try the playground](#try-the-playground) or [build the five-cat app](#build-the-five-cat-app).

| Goal | File | Requirements |
| --- | --- | --- |
| Get a cat that follows your cursor | `Neko-Cursor-vX.Y.Z-macOS-universal.dmg` | macOS 14 or later on Apple silicon or Intel |
| Create, try, import or share pets | `neko-cursor-studio-vX.Y.Z.zip` | Unzip for the complete Skill. The playground only needs a browser. |

**The DMG alone is enough to play.** It includes a black cat, a calico, a ginger tabby, a Maine Coon and a Ragdoll. No Codex, Python or Xcode required.

1. Quit any earlier copy. Open the DMG and drag **Neko Cursor.app** onto **Applications**. The disk also contains an offline guide, **Install · 安装说明.html**.
2. Wait for the copy to finish, eject the disk, then open **Neko Cursor** from Applications.
3. Look for a cat in the menu bar. The app has no main window or Dock icon. Move the pointer, click, double-click or drag a file to play. Click the cat to switch pets, change personalities, pause or quit. By default the system pointer stays visible and the cat hides in full screen.

### First launch

The app is ad hoc signed, without a Developer ID signature or Apple notarization. Proceed only if you trust the source and have checked the file. If the release lists a SHA-256 digest, compare it with the output of `shasum -a 256` followed by the path to the DMG.

If macOS blocks the first launch because it can’t verify the developer, go to **System Settings → Privacy & Security**, scroll to Neko Cursor, choose **Open Anyway**, and confirm when prompted. Managed Macs may restrict this option. See [Apple Support](https://support.apple.com/en-us/102445).

**Stop if macOS reports damage or malware.** Keep system protections enabled and verify the source and file integrity.

## On your Mac

- Every **Pointer** mode keeps your pet visible. **Pet + system pointer** is the default. **Pet + dot** marks the click location with a dot and shows the pointer while dragging. **Pet only** hides both markers and keeps drag animations. Hold Option and move to reveal the pointer temporarily.
- Choose **Pointer → Dot appearance…** to try six presets or a custom color on light and dark backgrounds. Opacity ranges from 10% to 100% and defaults to 60% with a red dot. Closing the panel saves the style. Changing the style leaves the pointer mode unchanged. In the playground, **Settings → Customize dot** is always available. Click the color wheel or enter a hex value like #2586FF, then adjust opacity. **Show dot** controls visibility on the playground.
- Hiding the pointer relies on a private macOS interface. If unavailable, the pointer stays visible. Use **Pet + system pointer** on remote desktops.
- Click to swipe, double-click to celebrate, drag to play and stop moving to let your pet fall asleep. Deep sleep stops animation refresh. The menu includes pause, size, pointer, language and frame rate controls.
- By default, custom builds target the local Mac. The release DMG contains both architectures. Both use ad hoc signing without Apple notarization. The app processes input locally. Build trusted source and use art you have permission to share.

### Keep clear

**Keep clear → Auto step aside** is on by default. Pause the pointer for about 300 ms and your pet leaves a small horizontal area around it clear. Small movements within that area keep the same resting spot. Moving the pointer over your pet keeps it fully visible. If there is no room to step aside, it fades temporarily. Turn this option off to restore the original follow behavior.

Tap the hide shortcut (default **Control + Shift + Command + H**) to hide the pet, prop and dot for ten seconds. Tap again to bring them back early. Hold for at least 0.35 seconds to hide until release. A 60-second safety limit handles missed releases. The system pointer returns while hidden. If the shortcut is unavailable or you disable it, use **Keep clear → Hide for 10 seconds**. Pausing cancels a temporary hide. Full-screen and excluded-app rules still apply on return.

Choose **Keep clear → Change shortcut…**, press the new combination and click **Save**. Include Control, Option or Command with a letter, digit, punctuation key, arrow or Space. You can also use F1–F20 alone. This shortcut is global, so avoid keys you use in other apps. If registration fails, the previous setting stays in place. **Reset to default** takes effect when saved. **Cancel** discards edits. Changing a disabled shortcut leaves it disabled.

The Mac app registers one shortcut and uses pointer coordinates and sprite bounds. It takes no screenshots and reads no text. It cannot tell a text selection from a file drag. Follow-only drags fade, while push, pull and carry keep their animation. Use the shortcut for precision work. To upgrade a custom project, merge the new and changed Swift files from the template into your Sources directory before rebuilding. Preserve your own changes.

### Update or uninstall

To update, quit and replace the stock app. If you have added your own pets, rebuild from your saved project to keep them. Replacing a custom build with this DMG restores the five stock pets. To uninstall, quit the app and move it to the Trash. You can keep your projects and pet packs.

For an installed copy outside `dist`, use `scripts/studio update --check PROJECT "/path/to/App.app" PET`, then repeat without `--check`. The updater verifies the bundle and existing pets, attempts rollback on failure, and retains no old version after success. Use `--keep-current` instead of a name to preserve the selection. Only matching Studio projects can update their own apps.

## Try the playground

Open `assets/web/index.html` from a downloaded copy of the repository. Click the sample file to select it, double-click to rename it or drag it across the desktop. The picker shows four pets at a time. Scroll sideways to see the rest. Switch between English and Chinese in Settings. The playground works offline. It never renames a real file.

![Offline desktop playground with a Ragdoll and floating settings](../assets/showcase/playground.png)

Open a project's `dist/Preview.html` to test its actual roster. If the browser blocks local images, run `scripts/studio preview --port 0` for the samples or add `--project ~/NekoCursorStudio` for a built project. Open the printed loopback URL. Stop the server with Ctrl+C and restart it after rebuilding.

Use **Settings → Reading test** to compare both follow behaviors. The dashed box marks the protected line. Select text in the note to fade the pet, then release to resume.

In **Settings → Hide shortcut**, click the current key and press a letter, digit, function key or combination. The page saves it immediately. Esc cancels recording and the reset arrow restores **H**. The shortcut works only in the playground, outside text fields. Some combinations are reserved by the browser or system. Key labels use physical US keyboard positions. Browser and Mac preferences are independent and never included in exported pets.

### Pet Gallery

Run `scripts/studio preview`. Open the printed address and click the paw icon **Pet Gallery**. Search by name, author or tag, then click **Try**. Drag the sample file to check how the pet interacts. **End trial** returns to your previous pet. A trial stays in this tab and leaves your Mac app unchanged.

- **Local** reads `index.json` and covers from a sibling `neko-cursor-pets` checkout. For a different location, run `scripts/studio preview --pets /path/to/neko-cursor-pets`. Refresh the gallery after changing the catalog.
- **GitHub** reads the [Pets catalog](https://github.com/Laplace825/Neko-Cursor-Pets) on `main`. For a private repository, sign in to `gh` on the Mac with a GitHub account that has read access. The browser talks only to the local server. If neither a sibling checkout nor an explicit path exists, opening the gallery requests GitHub.
- **Offline HTML** lets you select the Pets folder. The browser reads the index, covers and matching `.neko` files from `dist/` locally. If you only have a recipe, use the preview server.

The server builds sample recipes such as Pip from Studio artwork. For a community release it fetches the pinned attachment on demand. Studio checks the hash, pack contents, cover and metadata before switching. If the artwork has changed, use the Studio version in the recipe to reproduce the original pack.

#### Cache and updates

The preview server shows saved GitHub listings and covers first. It checks for updates in the background when the GitHub gallery opens, skipping repeat checks within a minute. While visible, the gallery checks every five minutes. Click Refresh to check immediately. If a check fails, you can still browse the last saved catalog and try pets marked **Cached**. Local checkout listings and covers are read directly from disk.

Local and GitHub trials share verified packs. Unchanged packs with matching checksums are reused. Corrupt or changed files are fetched or built again. The browser still validates and loads frames. Folders selected in the standalone HTML never write to this cache.

`~/Library/Caches/Neko-Cursor-Studio/PetGallery/v1/` can contain private catalog data and artwork. It stores no GitHub credentials. The preview server removes entries unused for 30 days on startup and every 24 hours while running. Above 256 MiB it evicts the least recently used packs and covers first. No cleanup task runs after the server exits.

## Tune movement and personality

Open **Motion lab** on the left. Choose a clip, pause, play at ½× or ¼×, step in either direction, or scrub the timeline. The purple point marks the feet. Orange marks the grip in the drag preview. Try following and dragging on the desktop while you edit. Each pet keeps its changes until the page reloads.

![A Ragdoll with custom tracking and grip values in Motion lab](../assets/showcase/motion.png)

### Personalities and drag modes

Select a personality and click **Try it**. Classic tilts its head. Lively pounces. Aloof glances away before following. Lazy may pause to nap while chasing. Clingy nuzzles the pointer, and Shy jumps back when approached suddenly. A click or drag interrupts a nap.

**Preset** uses the personality defaults. **Custom** keeps its reactions and lets you tune distance, speed and time to sleep. Generated Mac apps also have a **Personality** menu with separate settings for each pet.

Choose a **Drag** mode and try moving the sample file in both directions. The five cats follow at a normal gait, push the yarn with their foreheads or bite the fish by its tail and lean back. **Pull** can also be used without a prop.

### Fine-tune and save

Type a value and press Enter or click elsewhere to apply it. Escape cancels the edit. The arrow beside a value resets just that field. Tracking uses the current personality preset, grip coordinates follow the drag mode, and the foot line retains the pet’s original precision. Use the arrow at the top of a panel to reset the group.

Enter a frame number starting at 1 to pause and jump to that frame. Set playback speed from 0.1× to 4×. In **Settings**, choose Small, Medium or Large, or enter a whole percentage from 55% to 116%. Dot color and opacity have separate resets. Size and dot settings stay in the browser. Playback controls affect the preview only.

Open the project’s `dist/Preview.html` to keep existing color choices. Click **Export JSON** in Motion lab to download `settings.json`. Merge the settings into the matching `Pets/PET_NAME/settings.json` and run `scripts/studio build PROJECT`. Only the selected pet's settings are exported. See the [artwork and migration guide](../references/art.md).

## Window rules and custom actions

In **Settings → Window simulation**, select **Excluded window** and move the pointer inside. Try all four edges. The cat paws at the edge you crossed, shows two silent bubbles (“Meow” or “喵” to match the interface language), tilts its head and turns to stroll away for a nap. Leave at any point to resume following. Press Escape to end the simulation.

![Four examples shown together, one for each window edge](../assets/showcase/window.gif)

In a generated Mac app, choose **Excluded apps** in the menu bar to add apps or click an entry to remove it. The topmost ordinary window under the pointer wins, including inactive windows. **Hide in full screen** defaults to on. It checks whether the window covers the current display, so borderless windows can qualify too. Special overlays may behave differently. Without room or suitable art the pet hides temporarily and returns the system pointer. Detection uses window geometry and ownership without capturing pixels.

### Request a new action

Motion lab offers controls for the selected pet's artwork. Select the calico to try **Wave**. To design another action, open **Request an animation**, choose a trigger and copy your request to Codex. The agent can use `scripts/studio animate` to add it to the existing app. See [animation authoring and upgrades](../references/animations.md).

## Share a pet

Drop a `.neko` file anywhere on the playground or click **+** to try it. Switch between up to four trials and test the pet with the pretend file. **Motion lab → Export .neko** saves your adjustments. Click **End trial** to remove that pet. Nothing is uploaded or installed.

To make a sample pack, run the commands below from the Skill root. The second command checks the archive and prints its details. For a downloaded pack, use the actual file path and compare the checksum with a trusted source if one is available.

```sh
scripts/studio pack @calico --id studio/calico --name Maple --tag cat -o Maple.neko
scripts/studio verify Maple.neko --json
```

To keep the new pet, [import it into the five-cat app](#add-pets-to-the-five-cat-app) or run `scripts/studio import "$HOME/NekoCursorStudio" Maple.neko` in the Skill folder and rebuild your existing project. The [package guide](../references/packages.md) covers creating a first project, preserving attribution and verifying downloads.

## Install the Skill

Download and unzip the Skill ZIP or clone the repository. The repository root is the Skill root. Native builds require macOS 14+, Xcode Command Line Tools with a macOS 14+ SDK and Python 3.9+. Run `xcode-select --install` if the compiler tools are missing. The five sample cats and PNG imports work without Node.js.

Run `doctor` to check your Mac. Skip `install` if you already cloned the repository directly into your Codex skills directory or are building without Codex.

```sh
zsh scripts/studio doctor
zsh scripts/studio install
```

The installer copies the Skill into `$CODEX_HOME/skills/neko-cursor-studio` or, by default, `~/.codex/skills/neko-cursor-studio`. It refuses to overwrite an existing copy. Start a new Codex conversation and mention `$neko-cursor-studio`.

> Use `$neko-cursor-studio` to add a mint cat named Pip to my existing project. Give it a blue ball of yarn. Keep my other pets.

## Build the five-cat app

Use this path if you want the same five cats as the DMG. Follow the [build requirements](#install-the-skill) and run `doctor` first. No Codex installation is required. The `starter` command creates a project once and refuses to overwrite an existing directory. For subsequent builds, reuse your project and skip `starter`.

```sh
PROJECT="$HOME/NekoCursorStudio"
scripts/studio starter "$PROJECT"
scripts/studio build "$PROJECT"
open "$PROJECT/dist/Preview.html"
```

For a first install, open `dist/Neko Cursor.app` or copy it to Applications. Run only one copy. Quit a running copy from `dist` before rebuilding. If the DMG app is already installed, use the update steps below.

## Add pets to the five-cat app

The installed app plays bundled pets. To add a `.neko` pack permanently, use the matching Studio version and your original project. If you only have the stock DMG installation, [create its matching project](#build-the-five-cat-app) first. A fresh custom project has a different app identifier.

Use the [sample pack](#share-a-pet) or replace `Maple.neko` with the path to your own pack. Replace the target path if the installed app lives elsewhere.

```sh
PROJECT="$HOME/NekoCursorStudio"
TARGET="/Applications/Neko Cursor.app"
scripts/studio verify Maple.neko --json
scripts/studio import "$PROJECT" Maple.neko
scripts/studio build "$PROJECT"
scripts/studio update --check "$PROJECT" "$TARGET" --keep-current
```

`--check` verifies compatibility without replacing the installed app. After a successful check, run this command to update it and preserve the selected pet. Switch to Maple from the menu bar.

```sh
scripts/studio update "$PROJECT" "$TARGET" --keep-current
```

## Build locally without Codex

For a project that starts with just your own pet, use `create`. The first command creates `~/NekoCursorStudio` if needed and builds a locally signed app, a ZIP, a contact sheet and a self-contained HTML preview in `dist/`. If the project already exists, `create` adds the pet to it.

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
| Generate additional pets | See [optional models](../references/art.md#optional-models) for rabbit, hamster and dog rigs |

Describe a personality and toy or pass explicit flags to `create`, `new` or `add`.

```sh
scripts/studio create "a lively calico named Hazel pushing a sunflower seed"
scripts/studio create "a ragdoll" --name Sugar --personality shy --drag pull --prop fish
```

## Versions

`scripts/studio --version` prints the Skill version. The five-cat release tracks the Studio version. A new custom project starts at `1.0.0 (1)`. The commands below change a fresh custom project to `1.0.1 (2)`. Only run `--bump` when preparing a release. Use `minor` for new features and `major` for breaking changes. Building alone leaves the numbers unchanged. [Release notes](CHANGELOG.md)

```sh
scripts/studio version "$HOME/NekoCursorStudio"
scripts/studio version "$HOME/NekoCursorStudio" --bump patch
scripts/studio build "$HOME/NekoCursorStudio"
```

## Development

The portable format is a folder of PNG sequences and [settings.json](../references/art.md). Web preview sources live under `assets/web/`. Refresh the demo frame list with `scripts/studio preview --refresh-demo` after editing the samples. The Swift compiler and macOS app are in `assets/template/`. The Skill starts at [SKILL.md](../SKILL.md).

Run `python3 tests/packs.py` and `python3 tests/gallery.py` to check package handling and `python3 tests/smoke.py` on macOS to build and update an isolated test app. For optional browser tests, make Playwright and Chromium available to Node, then run `node tests/gallery.cjs http://127.0.0.1:8765/` (with the Pip preview running), `node tests/packs.cjs`, `node tests/preview.cjs`, `node tests/controls.cjs`, `node tests/motion.cjs`, `node tests/windows.cjs`, `node tests/meow.cjs` and `node tests/entries.cjs`. Set `CHROME_BIN` to use a local Chrome executable. The browser test uses local files.

For a local two-file release, follow the [maintainer guide](../references/release.md).

## Credits

Based on [SpaceX-Vision/CatCursor](https://github.com/SpaceX-Vision/CatCursor). Thank you to the CatCursor contributors for the rig, animation and native cursor work. See [third-party notices](../assets/template/THIRD_PARTY_NOTICES.md) and the [MIT license](../LICENSE).
