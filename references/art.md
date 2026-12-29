# Character and motion guide · 角色素材

A transparent idle PNG is enough to start. For a full character, draw the same subject on a fixed transparent canvas, with a stable ground line and consistent scale. Test its silhouette and eyes at about 75 points tall. Keep clear padding for the ears, tail and effects. The renderer only mirrors art when its facing allows it.

单张透明 PNG 即可导入。整套动画使用同尺寸透明画布和统一脚底线，保留耳、爪、尾巴和特效的空间。动作应改变姿势。单图的跟随、弹跳和起伏仅用于补足缺失动作。

```text
Mochi/
  settings.json
  idle.png
  walk/001.png
  walk/002.png
  sleep.png
  LICENSE
  CREDITS.md
```

Use one PNG or one folder of numbered PNGs per action. Start at 001 and increment by one. Each file must contain one visible frame with transparency, up to 8192 pixels on each side. Split animated images and sprite sheets first. An existing folder can be imported by path. Only recognized images, settings, contact points and credit files are copied.

| Action | Gesture · 操作 |
| --- | --- |
| idle | Required resting loop · 必需的待机动作 |
| walk, run | Slow or fast movement · 慢移或快移 |
| pawLeft, pawRight, pawBoth | Left, right and middle click · 左、右、中键 |
| stretch | Pull · 拉拽 |
| push | Optional forehead push · 可选的低头顶推动作 |
| carry | Optional backward gait with a bite · 可选的后仰叼取动作 |
| biteFish | Optional prop layer synchronized with carry · 可选的同步小鱼图层 |
| watch, pounce, glance | Optional head tilt, leap and side glance · 可选歪头、飞扑、侧目 |
| nuzzle, startle | Optional cheek rub and startled hop · 可选蹭蹭、惊跳 |
| barrier, meow, meowRight | Window visit and speech bubbles · 试探、朝左和朝右的气泡 |
| puzzled, turnAway, walkAway, settleAway, sleepRight | [Directional clips and variants](animations.md) · 四向试探、歪头、慢走和入睡 |
| joy | Double-click or menu action · 双击或菜单表演 |
| roll, spinFall | Scroll or shake · 滚轮或快速晃动 |
| sit, lieDown, sleep, wake | Rest, lie down, fall asleep and wake · 坐下、趴下、睡觉、唤醒 |

Classic timing uses about 1.1, 2.3 and 4.4 seconds of inactivity for sit, lie down and sleep. Deep sleep freezes the first sleep frame. Movement wakes the pet. Missing run uses walk, missing sleep or lieDown uses sit, right and double paw or joy can use pawLeft. All ultimately fall back to idle. The browser previews common gestures with a smaller set of inputs. Check the signed app for final interaction timing.

## settings.json

```json
{
  "facing": "left",
  "personality": "shy",
  "drag": "pull",
  "prop": "fish",
  "anchor": 0.82,
  "height": 128,
  "gripX": 35,
  "gripY": 41
}
```

- `facing` can be `left`, `right` or `fixed`. For text and asymmetric art use fixed. 有文字或不宜左右翻转时选 fixed。
- `height` is the full canvas height at 100% in points, 32–128. Width scales proportionally up to 184. Menu sizes are 55%, 78% and 116%. 画布按比例缩放。
- `anchor` is the foot line measured from the top divided by canvas height, 0.75–1. Horizontal origin is the center. 脚底位置从顶部开始计算。
- `drag` selects the gesture. Set optional `gripX` (0–85) and `gripY` (0–99) in points from the ground anchor to the hands. The prop is drawn separately. 抓拽时对齐双手，毛线球无需画进角色帧。
- Optional `furColor` for the ginger base and `ballColor` for yarn use `#RRGGBB` strings. Tinting is applied at build time. 原始文件不变。

## Personality and props · 性格与道具

| `personality` | Motion · 表现 | Distance (pt) | Speed | Sleep (s) |
| --- | --- | ---: | ---: | ---: |
| `classic` | Tilts head after catching up · 经典，追上后歪头 | 43 | 1× | 4.4 |
| `lively` | Pounces during quick movements · 活泼，快移时扑跳 | 34 | 1.45× | 6.5 |
| `aloof` | Glances away before strolling · 高冷，先侧目再慢走 | 76 | 0.65× | 6 |
| `lazy` | Walks slowly and naps mid-chase · 慵懒，追累后打盹 | 57 | 0.5× | 2 |
| `clingy` | Nuzzles on arrival · 黏人，追上后蹭蹭 | 19 | 1.65× | 5 |
| `shy` | Jumps back on sudden approach · 胆小，突然靠近会惊跳 | 63 | 0.9× | 4.8 |

Choose with `--personality` or edit `personality`. Optional `followDistance` (12–110 pt), `speed` (0.4–2) and `sleepAfter` (1–30 s) override [profile defaults](../assets/template/Art/profiles.json). Motion lab exports `personality` for a preset. Custom mode keeps its reactions and includes all three overrides plus `customBehavior: true`. Omit the three overrides and the flag to use the preset again. Older files with overrides still work.

「预设」使用性格对应的数值。「自定义」保留同一套反应，展开跟随距离、移动速度和入睡时间。每个角色的每种性格都可保留一份本次网页里的草稿。点击「试一试」直接触发当前反应。导出只写当前选择，预设不会写入三个数值。App 的菜单偏好保存在本机，按角色区分，「还原工程设置」会清除当前角色的本机性格偏好。

The lazy preset limits movement to 175 pt/s at full size. A 4-second nap uses `lieDown`, `sleep` and `wake` after a sustained chase. Travel counts only while pursuing a moving pointer. Clicking or dragging interrupts the nap. 自定义角色可以省略专属动作。选项按已有素材显示，经典跟随可用单张待机图。

| `drag` | `prop` default · 默认道具 | Motion · 动作 |
| --- | --- | --- |
| `follow` | `none` | Walk or run normally, then idle · 正常走跑，停下待机，不使用道具 |
| `push` | `yarn` | Push with the forehead, then release with momentum · 低头顶推，松手后有惯性 |
| `pull` | `none` | Lead the drag with a grip · 拉拽，可空手 |
| `carry` | `fish` with `biteFish`, otherwise `tennis` | Grip with the mouth and back up · 叼住后仰，四肢向前蹬 |

Choose `yarn`, `tennis`, `seed`, `fish` or `file` with `--prop` or `prop`. Legacy `"drag": "yarn"` means push a ball of yarn. Use `none` only with follow or pull. Adjust the effort to match the artwork by moving the grip. A file prop is a drawing. No real files are read or moved by dragging. 道具依次是毛线球、网球、瓜子、小鱼和文件。拉拽使用 `stretch`。缺少对应动作时请选择跟随，或先补齐素材。新道具原图可用 `node scripts/rig/props.cjs` 重新生成。

### Optional drag art · 可选拖动素材

Use identical canvases, frame counts and foot anchors for `carry/` and the transparent prop layer `biteFish/`. Keep the pet out of the prop layer. With no overlay, the regular fish sprite remains available. The separate `contacts.json` maps `push` and `carry` to one `[forward, up]` pair per frame, in points on a 128 pt canvas with a baseline at 105 pt. The rig exports these points automatically. Without this file, the regular grip settings position the prop. Missing push and carry clips fall back to stretch and walk respectively.

`contacts.json` 中每帧的两个数值分别是向前和向上的距离。参考画布高 128 pt，脚底线位于距顶部 105 pt 处。五只猫的接触点由骨架生成。握点滑块在默认值的基础上微调道具，翻转时自动同步。`biteFish/` 只画鱼和嘴边细节，与 `carry/` 的画布、脚底线和帧数一致。自制角色可以省略接触点和小鱼图层。

## Older projects · 旧工程

For 0.4 window rules, per-pet controls and custom clips, see [Pet animations · 专属动作与升级步骤](animations.md).

For the 0.3 personality features, merge `Sources/Personality.swift`, `Sources/Atlas.swift`, `Sources/Companion.swift`, `Sources/main.swift`, `Compiler/main.swift` and `Art/profiles.json` from the template. Bring over `watch/`, `pounce/`, `glance/`, `nuzzle/` and `startle/` from the corresponding cat in `assets/samples/`. Keep your own art, settings and bundle ID, then validate and rebuild.

要给已有工程加入 0.3 的性格功能，请合并上述文件。五只内置猫可以从各自的示例目录补上五组专属动作。保留已有定制、配置和应用标识，验证后重建。更早的工程还需按下文合并拖动功能。

For 0.2.0–0.2.1 projects, merge the updated `Sources/Atlas.swift`, `Sources/Companion.swift`, `Sources/Overlay.swift` and `Compiler/main.swift`. For each matching bundled cat, also copy `push/`, `carry/`, `biteFish/` and `contacts.json` from `assets/samples/` into its pet folder. Keep the existing settings and custom artwork. Rebuild, then test both directions in `dist/Preview.html`.

0.2.0 和 0.2.1 工程需要合并上述四个 Swift 文件。使用内置猫时，把对应品种的三个新动作目录和接触点文件一并复制到原角色目录。保留已有配置和定制素材，重新构建后在预览里分别向左右拖动。

Studio projects own their source code. For a pre-0.2 project, compare and merge `Sources/`, `Compiler/`, `Art/`, `THIRD_PARTY_NOTICES.md` and `build.sh` from [the template](../assets/template/) before using these features. Keep `studio.json`, `Pets/`, project-specific art and changes. The new builder accepts older metadata and settings. With no version fields it uses `1.0.0` and build `1`. Verify with `studio validate` and `studio build`.

旧工程使用自己的源码，更新 Skill 不会覆盖工程。请先按上面的文件清单逐项对比合并，保留原工程标识、角色、定制素材和代码。正常构建无需修改旧版配置。

## Optional models

The repository includes a procedural rig adapted from CatCursor. In the Skill directory install the optional locked Node dependencies once, then use the model as an art source. Use a supported Node release with npm. The five bundled cat samples, PNG import, and all native apps work without Node.

```sh
npm ci --prefix scripts/rig --ignore-scripts
node scripts/rig/render.cjs rabbit "$HOME/Clover-art"
scripts/studio create "a rabbit named Clover" --art "$HOME/Clover-art"
```

You can also pass `@dog`, `@pug`, `@dachshund`, `@hamster` or `@rabbit` to create/add/new after installing the renderer. The renderer writes transparent PNGs with one ground anchor for every action. Keep original artwork and licensing information when editing. Use only images you have permission to redistribute.

移到另一台 Mac 时复制整个用户工程，跳过 `.build/` 和 `dist/`。保留 `studio.json` 内的工程标识。跨平台复用角色时只需复制 `Pets/角色名` 下的 PNG、配置和署名文件，毛线球素材在 `Art/Yarn`。
