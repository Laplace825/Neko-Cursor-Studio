# Release notes · 版本记录

Studio uses `MAJOR.MINOR.PATCH`. The repository's [VERSION](VERSION) is the Skill version. Prefix that value with `v` for release tags and use `neko-cursor-studio-vX.Y.Z.zip` for a release archive. Generated apps have their own version and integer build number.

| Change · 变更 | Version · 示例 |
| --- | --- |
| Incompatible project format or command changes · 不兼容的工程格式或命令 | `1.2.3 → 2.0.0` |
| New compatible features · 兼容旧配置的新功能 | `0.1.0 → 0.2.0` |
| Fixes, wording or tuning · 修复、文案或体验微调 | `0.2.0 → 0.2.1` |

Use the highest applicable change and reset the fields to its right. `0.x.y` is the development series. Reserve `1.0.0` for the first stable Studio release. 一次发布取影响最大的改动，右侧位归零。工作中的提交和重复构建不改变版本。

## 0.5.2

- Both silent speech bubbles follow the app or web language for all five cats, on all four edges. English uses “Meow” and Chinese uses “喵”. Older pets without localized frames keep their original art.
- 五只猫遇到黑名单窗口时，两次无声气泡跟随界面语言。四个方向均支持「喵」和「Meow」，动作调试暂停时切换语言也能看到变化。没有英文帧的角色保留原图。

## 0.5.1

- Package the five-cat menu bar app for Apple silicon and Intel in one DMG. The disk includes an offline installation guide in English and Simplified Chinese.
- Build a complete Skill ZIP from the same Git commit. `scripts/studio starter` recreates the stock project for later customization.
- 五猫版 DMG 同时支持 Apple 芯片和 Intel。新增离线双语安装说明，并在菜单中显示版本号。五只猫的名称跟随菜单语言。
- Skill ZIP 与 App 使用同一份源代码。新增 `starter` 命令，能重建同一应用标识的五猫工程，方便以后添加角色。

## 0.5.0

- Share a pet as a versioned `.neko` file. `pack`, `verify` and `import` support PNG sequences, custom actions, grip tracks, settings and credits. A failed import leaves the roster unchanged.
- Drag a pack onto the playground, switch between up to four trials and export a tuned copy. End a trial to free its images. [Package guide](references/packages.md)
- 新增带版本的 `.neko` 角色包。命令行可以打包、校验和导入，保留动作、握点、性格、配色及署名。导入失败或同名时保留原有角色。
- 将角色包拖到网页即可试养。可同时试养四只，调好性格和拖动参数后导出副本。结束试养会释放临时素材。

- Web sliders accept precise values and have individual resets. Type a frame number or playback speed in Motion lab. The panels and switches respect reduced motion.
- 网页滑块支持数值输入与逐项还原。动作调试可以输入帧号和播放倍率。面板、滑块和开关新增过渡动画，并支持「减少动态效果」。

## 0.4.1

- All five cats now react at the edge crossed by the pointer. The web preview and the native player track fast crossings, even when the first inside sample is near another edge.
- Two silent meows lead into a puzzled head tilt, a turn and a slow profile walk. The cat curls up to sleep outside the window. Moving the pointer out interrupts any stage.
- 五只猫支持从上下左右四边试探。喵两声后，猫会疑惑地歪头，转身侧向慢走，最后蜷起来睡觉。鼠标移出窗口即可恢复跟随。
- 修正本地预览中正面横移的问题。旧角色仍可使用已有的基础避让动作。

## 0.4.0

- The generated Mac app can hide over full-screen windows and wait outside excluded apps. 生成的 Mac App 新增全屏隐藏和按鼠标所在窗口触发的应用黑名单。
- Five cats try the edge, meow twice in silence and find a place to sleep. 五只猫会试探、张嘴冒两次「喵」气泡，然后走开睡觉。移出即恢复跟随。
- Pet-specific controls, window simulations, an animation request form and `studio animate` support new gestures in the existing app. 选项按角色素材显示，网页可模拟窗口和生成定制需求，三花猫新增专属挥爪。

## 0.3.0

- The five cats can tilt their heads, pounce, glance away, nuzzle and jump back. A lazy cat can stop mid-chase for a short nap. Click or drag to interrupt. 五只猫新增歪头、飞扑、侧目、蹭蹭和惊跳。慵懒猫会慢走，追累了会停下打盹，点击或拖动能打断。
- Motion lab separates presets from custom distance, speed and sleep timing. Try each reaction on the desktop. 「动作调试」可试演性格反应，切回预设时保留本次自定义草稿。
- New macOS builds include a per-pet Personality menu. 新生成的 Mac App 支持按角色保存性格和自定义参数，也能还原工程设置。已有工程的升级步骤见[素材说明](references/art.md)。

## 0.2.2

- Follow uses ordinary walks, runs and idle poses throughout a drag. 跟随模式下，拖动文件时正常走跑，停下后待机。
- The five cats push with their forehead and lean back to pull with their teeth. 小猫低头顶球，叼住鱼尾时仰身后退、四肢前伸。只有推动会在松手后保留惯性。
- The offline playground, frame controls and macOS template share the same clips and contact points. 自定义角色可以继续使用旧动作。旧工程的合并步骤见[素材说明](references/art.md)。

## 0.2.1

Keep dot customization visible even when the dot is off. Pick a color or paste a hex value and check opacity against light and dark backgrounds. 网页预览常驻「自定义光点」，支持输入色值，调整外观时保留显示开关的状态。

## 0.2.0

- Add lively, aloof, lazy, clingy and shy personalities alongside classic behavior. 五种性格与经典模式共用可调整的跟随距离、速度和入睡时间。
- Add Motion lab with frame stepping, playback rates, anchor and grip editing, and per-pet JSON export. 动作调试面板可在离线演示和工程预览中使用。
- Support follow, push, pull and carry with yarn, tennis balls, sunflower seeds, fish and files. 旧的 `drag: "yarn"` 仍可用。
- Query Studio and project versions. New apps start at `1.0.0 (1)`. 生成的 App 仅在明确升版时递增版本号和构建号。

## 0.1.0

Initial local Studio template, five cats, bilingual preview, native macOS builder, validation and in-place updates. 首版包含离线预览、指针与光点外观设置。
