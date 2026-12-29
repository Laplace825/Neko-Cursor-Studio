# Pet animations · 专属动作

Work inside the existing Studio project. Read `studio.json` and `Pets/NAME/settings.json`, inspect idle frames, the foot line, facing, palette and current `Animations/*/animation.json`. Use the existing character's rig or draw original poses. Keep the first and last pose compatible with rest. Preserve the user's art and credits. Never execute code bundled with art.

在「动作调试 → 请 Agent 定制动作」里填写动作描述和触发方式，把生成的需求交给 Codex。网页只准备文字。Agent 要在原工程里制作帧、接入并验证，保留其他宠物和已有绑定。单独的素材预览请求到预览为止。

## Example · 示例

The bundled calico has a 24-frame greeting under [Animations/wave](../assets/samples/calico/Animations/wave/). For the stock cat rig see [visits.cjs](../scripts/rig/visits.cjs), especially the `wave` pose. Draw a distinct sequence for the requested pet. Keep feet fixed and animate the ears, spine, eyes and paws through anticipation, action and return. Check the silhouette at cursor size.

```sh
scripts/studio animate "$PROJECT" "Mochi" sneeze --frames "$FRAMES" --title "打喷嚏" --duration 1.35 --trigger doubleClick
scripts/studio validate "$PROJECT"
```

- `$FRAMES` is a separate directory of 2–240 transparent still PNGs named `001.png`, `002.png` and so on. Match the **original idle canvas** exactly, including padding. Use a stable ground line and transparency. Do not number from zero. Keep effects inside the frame. Duration is in seconds, from 0.1 to 15.
- Use a short ID matching `[a-z][a-z0-9_-]{0,39}`. Each folder `Pets/NAME/Animations/ID/` contains the frames and `animation.json`. The command writes the following metadata and runs the existing project build. The optional `english` title can be added by hand. Rebuild after source edits.
- `menu` is the default. Every clip appears in **Pet animations**. `click`, `doubleClick` or `rightClick` can each bind one clip per pet in place of its usual response. Drag has priority. Use a new ID by default. Only use `--replace` for a requested edit to that ID. A failed build restores the previous clip source.
- In `dist/Preview.html` use Motion lab to inspect the frames and test any binding on the desk. Verify the generated menu in the same app, try another pet, confirm that the action disappears, and review `dist/Validation.png` for baseline alignment. For a full motion set also run `validate --strict`. Respect the user's installation scope.

```json
{"id":"sneeze","title":"打喷嚏","duration":1.35,"trigger":"doubleClick"}
```

准备 2–240 张与待机画布同尺寸的透明 PNG，从 `001.png` 连续编号。`animate` 会把动作放到指定角色的 `Animations/`，重建同一款 App、ZIP 和离线预览。默认从「专属动作」手动播放，也可以绑定单击、双击或右键。每个按键只允许一个专属动作。检查快慢放、接缝、拖动打断、切换角色和实际触发效果。

## Capabilities · 角色能力

The editor lists only present motions. Classic is the neutral baseline. Its head tilt requires `watch`. The reaction preview is hidden without an authored clip. Optional features require the following sets.

| Feature · 功能 | Required clips · 所需动作 |
| --- | --- |
| Lively · 活泼 | `pounce` |
| Aloof · 高冷 | `glance` + `walk` |
| Lazy · 慵懒 | `walk` + `lieDown` + `sleep` + `wake` |
| Clingy · 黏人 | `nuzzle` |
| Shy · 胆小 | `startle` |
| Push, pull, carry · 推动、拉拽、叼取 | `push`, `stretch`, `carry` respectively |
| Wait outside · 窗口避让 | `barrier` + `meow` + `walk` + `lieDown` + `sleep` |

Set `"basicOnly": true` in `settings.json` for a pet with ordinary locomotion and no personality presets or props. Such a pet can still follow, pull empty-handed with `stretch` and play its own animations. Follow needs only `idle`. The compiler reports unsupported personality and drag selections. Change to classic and follow or supply appropriate artwork.

默认按角色已有的动作开放选项。只需基础跟随、无道具拉拽和专属动作的角色可以设置 `"basicOnly": true`。不要给其他物种套用猫的表情。没有完整避让动作或窗口外放不下时，临时隐藏角色并恢复指针。鼠标离开时立即结束避让，重新跟随。

### Four-way window visits · 四向避让

Keep these optional clips together for a directional visit. A basic 0.4.0 set still works. Only offer the advanced sequence to pets with matching art. The directions below are relative to the window. A pointer entering from above meets a downward-looking pet on the top edge.

| Clip · 动作 | Variant folders · 素材目录 | Duration · 时长 |
| --- | --- | --- |
| Try the edge · 试探 | `barrier`, `barrierTop`, `barrierBottom` | 1.54 s |
| Two silent calls · 两次喵 | `meow`, `meowRight`, `meowTop`, `meowBottom` | 2 × 0.68 s |
| Optional English speech · 可选英文气泡 | `meowEn`, `meowRightEn`, `meowTopEn`, `meowBottomEn` | 2 × 0.68 s |
| Head tilt · 疑惑歪头 | `puzzled`, `puzzledRight`, `puzzledTop`, `puzzledBottom` | 1.13 s |
| Turn · 转身 | `turnAway`, `turnAwayTop`, `turnAwayBottom` | 0.86 s |
| Side profile · 侧身慢走 | `walkAway` | 35 pt per cycle at 100% |
| Curl up · 蜷起入睡 | `settleAway`, `sleep`, `sleepRight` | 1.38 s then sleep |

For bilingual pets, add a matching English sequence for each direction. Keep the same timing and frame count. The menu language and the web language independently select which frames to show. When an English sequence is missing, that edge uses its original art. Packages with English variants require Studio 0.5.2 or later.

双语角色可在对应动作名后加 `En`，放入相同帧数和节奏的英文版。菜单和网页各自跟随所选语言，缺少某个方向的英文帧时会回退到该方向的原图。含英文帧的角色包需要 Studio 0.5.2 或更新版本。

Use a left-facing side pose for the approach and the walking loop. The side turn ends facing right. The top turn ends facing left and the bottom turn ends facing right. Author `Right` lettering in reading order. Bake the speech and question marks after flipping the body. Keep `walk` for normal pursuit. See [the rig](../scripts/rig/visits.cjs) and [calico example](../assets/samples/calico/).

黑名单窗口模拟支持四边进入。每次触发只演一只猫，离开立即恢复。先在试探的位置张嘴冒两次「喵」气泡，再歪头、转身、侧向走开，找地方睡下。使用独立的侧身步态，按移动距离推进帧序。问号、文字和睡眠标记保持正向。

## Upgrade · 升级

For 0.4.0 and 0.3 projects, compare and merge `assets/template/Sources/` (including `WindowRules.swift`) and `assets/template/Compiler/main.swift` into the existing project. Merge the clip folders in the table above from the matching bundled cat when appropriate. Optionally merge the calico greeting. For earlier releases follow [the art guide](art.md) as well. Keep `studio.json`, bundle identity, existing art, preferences and source edits intact. Rebuild with this Skill to refresh the offline page.

旧工程有独立的源码。先合并以上文件，再补齐对应角色的素材并重建。更新 Skill 不会替换已安装的 App。
