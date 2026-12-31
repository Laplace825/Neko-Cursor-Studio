# Neko Cursor Studio 使用指南

[中文首页](README.zh-CN.md) · [English](guidance.md) · [更新记录](CHANGELOG.md)

- **在 Mac 上养猫** · [安装](#安装-mac-桌宠) · [首次打开](#首次打开) · [菜单栏设置](#在-mac-上使用) · [更新与卸载](#更新与卸载)
- **在网页里试养** · [离线预览](#离线预览) · [宠物画廊](#宠物画廊) · [动作和性格](#调整动作和性格) · [窗口避让和专属动作](#窗口避让和专属动作) · [角色包](#试养与分享角色包)
- **制作宠物** · [安装 Skill](#安装-skill) · [构建五猫版](#从源码构建五猫版) · [给五猫版加宠物](#给五猫版添加宠物) · [自建工程](#直接用命令创建)
- **维护工程** · [版本号](#版本号) · [开发与测试](#开发与测试)

请在包含 `SKILL.md` 的 Skill 根目录中执行下文的终端命令。可编辑工程应单独保存，示例使用 `~/NekoCursorStudio`。已有工程请换成实际路径，保留其中的 `studio.json` 和 `Pets/`。

## 安装 Mac 桌宠

在 [GitHub Releases](https://github.com/Laplace825/Neko-Cursor-Studio/releases) 选择所需文件。若暂无发行包，可以下载仓库[离线试养](#离线预览)或[从源码构建五猫版](#从源码构建五猫版)。

| 想做什么 | 选择哪个文件 | 需要什么 |
| --- | --- | --- |
| 让小猫跟着鼠标跑 | `Neko-Cursor-vX.Y.Z-macOS-universal.dmg` | macOS 14 或更新版本，Apple 芯片或 Intel |
| 制作、试养、导入或分享宠物 | `neko-cursor-studio-vX.Y.Z.zip` | 解压即完整 Skill，网页试养只需浏览器 |

**只想养猫，装 DMG 就够了。** 内含黑猫、三花猫、橘猫、缅因猫和布偶猫。无需安装 Codex、Python 或 Xcode。

1. 退出旧版，打开 DMG，将 **Neko Cursor.app** 拖到 **Applications（应用程序）**。磁盘里的 **Install · 安装说明.html** 可以离线阅读。
2. 等待复制完成，推出磁盘，从「应用程序」打开 **Neko Cursor**。
3. 在屏幕右上角菜单栏找小猫。它没有主窗口或程序坞图标。移动鼠标会跟随，单击拍爪，双击表演，拖动时顶毛线球。点菜单栏小猫可以换猫、切换性格、暂停和退出。默认保留系统指针，全屏时自动隐藏。

### 首次打开

发行版使用本地临时签名（ad hoc），没有 Developer ID 签名，也未经过 Apple 公证。只在确认来源和文件完整性后继续。如果有对应版本的 SHA-256，可用 `shasum -a 256` 加文件路径核对。

若首次打开时系统因无法验证开发者而阻止启动，请到 **系统设置 → 隐私与安全性**，向下找到 Neko Cursor，点 **仍要打开**，按系统提示确认。受管理的 Mac 可能不允许此操作。参见 [Apple 的说明](https://support.apple.com/zh-cn/102445)。

**若系统报告文件已损坏、包含恶意软件或会损害电脑，请停止。** 不要关闭系统安全防护。请重新确认下载来源及文件完整性。

## 在 Mac 上使用

- 菜单栏「指针」中的三种模式都会显示宠物。默认的「宠物 + 系统指针」保留箭头。「宠物 + 光点」用光点标出点击位置，拖动时临时显示箭头。「仅宠物」隐藏箭头和光点，保留宠物的拖动动作。按住 Option 移动可临时显示箭头。
- 在「指针 → 光点外观…」中选预设色或自定义颜色，用滑块调节不透明度（10% 至 100%，默认红色、60%）。关闭面板后保存，不会改变当前指针模式。网页的「预览设置 → 自定义光点」可随时调整。点击彩色圆环或输入色值（如 #2586FF），再调整不透明度。「显示光点」单独控制是否在模拟桌面显示。网页和 Mac 各自记住设置。
- 隐藏箭头依赖非公开 macOS 接口，不支持时会保留系统指针。远程桌面建议使用「宠物 + 系统指针」。菜单栏还可切换宠物、暂停、切换语言或调整大小和帧率。
- 单击拍爪、双击表演、拖动玩耍。静止后宠物会趴下睡觉，深睡时停止动画刷新。鼠标交互在本机处理。
- 自建应用默认使用本机架构。发行版 DMG 包含两种架构。两者都使用临时签名，未经 Apple 公证。请用可信的工程和有权分享的素材。

### 防遮挡

「防遮挡 → 自动让位」默认开启。鼠标停留约 300 毫秒，宠物会让出指针附近一小段横向区域。小幅移动时尽量留在原处。指针经过宠物时，宠物保持正常显示。附近没有空间让位时，宠物会暂时淡化。关闭此项即可使用原来的跟随方式。

轻按隐藏快捷键（默认 **Control + Shift + Command + H**）隐藏宠物、道具和光点 10 秒，再按可提前恢复。按住至少 0.35 秒，松手即恢复。为防松键事件丢失，最长连续隐藏 60 秒。隐藏期间会恢复系统指针。若快捷键不可用或已关闭，可以用菜单「防遮挡 → 隐藏 10 秒」。暂停会取消临时隐藏，恢复后仍遵循全屏和黑名单规则。

打开「防遮挡 → 更改快捷键…」，按下新组合并点「保存」。字母、数字、标点、方向键或空格需要搭配 Control、Option 或 Command 中的至少一个，也可以单独用 F1 至 F20。全局快捷键会在其他应用中生效，请避开常用组合。如果注册失败，原设置会保留。「还原默认」后需点「保存」才生效，点「取消」可放弃修改。修改已关闭的快捷键不会自动开启它。

Mac 版只注册一个组合键，按指针位置和宠物画面范围判断，不截屏、不读文字。单靠鼠标事件无法区分拖选文字和移动文件。「跟随」模式拖动时会淡化，推动、拉拽和叼取保留原动作。精细操作时可使用快捷键。已有自定义工程请先把新版模板中新增和改动的 Swift 文件合并到自己的 Sources 目录，保留自定义修改后再构建。

### 更新与卸载

更新时先退出，再用新版替换普通发行版。如果你已经加过自己的宠物，请从保留的工程构建更新，直接换成五猫版会丢失 App 中的自定义角色。卸载时退出后将 App 移到废纸篓。另存的工程和角色包可继续保留。

如果应用已安装在 `dist` 以外的位置，先运行 `scripts/studio update --check 工程目录 "/安装路径/应用名.app" 角色名`，核对后去掉 `--check` 再运行。脚本核对应用标识和角色集合，原位更新，失败时尝试回滚，成功后不保留旧版备份。用 `--keep-current` 替代角色名可保留当前选择。

## 离线预览

下载仓库后，直接打开 `assets/web/index.html`。单击选中文件、双击改名、按住拖动。右上角一次展示四只宠物，左右滑动可浏览其余角色。右侧设置可以调整大小、指针、光点和语言。整个预览可以离线运行，页面上的文件只是交互示例。

![布偶猫和右侧的预览设置](../assets/showcase/playground-zh.png)

查看自己的工程时，请打开构建产物 `dist/Preview.html`。如果浏览器限制读取本地图片，可运行 `scripts/studio preview --port 0` 预览示例。预览已构建的工程时，在命令末尾加上 `--project ~/NekoCursorStudio`。打开终端打印的本机地址，按 Ctrl+C 停止服务。重新构建后需重启服务。

在「预览设置 → 阅读测试」中切换自动让位，对比两种跟随方式。虚线框标出保护区。在日记上拖选文字时宠物会淡化，松手后恢复。

点击「预览设置 → 隐藏快捷键」旁的按键，再按字母、数字、功能键或组合键，网页会立即保存。按 Esc 取消录入，点回转箭头恢复默认的 **H**。快捷键只在页面内、输入框外生效，触屏可直接点设置里的按钮。浏览器或系统可能会优先处理部分组合。按键名称以美式键盘的物理位置显示。网页和 Mac 分开保存设置，快捷键不会写入角色包。

### 宠物画廊

运行 `scripts/studio preview`，打开终端显示的地址，点击顶栏的爪印「宠物画廊」。搜索名字、作者或标签，点「试养」后拖动小鱼干，就能看它怎么跟随或帮忙拖文件。点「结束试养」回到之前的宠物。试养仅在本页生效，不会修改 Mac App。

- **本地**读取同级 `neko-cursor-pets` 仓库的 `index.json` 和封面。两个仓库不在同一目录时，可运行 `scripts/studio preview --pets /路径/neko-cursor-pets`。改完配方后点画廊右上角刷新。
- **GitHub** 读取 [Pets 仓库](https://github.com/Laplace825/Neko-Cursor-Pets) 的 `main`。访问私有仓库时，请在 Mac 上用有读取权限的账号登录 `gh`。浏览器只连接本机服务。没有同级仓库、也未指定路径时，打开画廊会默认读取 GitHub。
- **直接打开 HTML** 时，在画廊选择 Pets 文件夹。网页离线读取索引、封面和 `dist/` 中匹配的 `.neko`。如果只有配方，请使用预览服务。

泡芙等示例会在本机用 Studio 素材生成，社区发布的角色包则在点击试养时从指定的 Release 下载。Studio 校验整包哈希、内容、封面和元数据后才切换角色。如果新版素材发生变化，可用配方指定的 Studio 版本复现原包。

#### 缓存与更新

本地预览服务会优先读取 GitHub 索引和封面缓存。打开 GitHub 画廊时会在后台检查更新，一分钟内不重复自动请求。画廊保持可见时每五分钟再检查一次，也可以点刷新立即检查。更新失败时仍可浏览上次保存的目录，试养标有「已缓存」的宠物。本地仓库的索引和封面始终直接从文件读取。

本地和 GitHub 共用角色包缓存。同一版本的角色包校验值相同时会直接复用，文件损坏或校验值变化会重新下载或生成。浏览器仍会校验和加载动画。直接打开 HTML 选择的文件夹不会写入这个缓存。

缓存保存在 `~/Library/Caches/Neko-Cursor-Studio/PetGallery/v1/`，包含私有仓库中浏览过的内容，不含 GitHub 登录凭据。服务启动时及运行期间每 24 小时会清理 30 天未使用的条目。写入后若超过 256 MiB，优先清理最久未使用的角色包和封面。关闭服务后不运行后台任务。

## 调整动作和性格

打开左上角的「动作调试」，选择动作后可暂停、以 ½× 或 ¼× 慢放、逐帧前后看，或拖动时间轴。紫点是脚底锚点，橙点是拖动时的握点。中间的桌面可以同时试跑、拖文件和观察入睡。切换角色会保留本次调整，刷新页面会清除它们。

![布偶猫的自定义性格与握点调节](../assets/showcase/motion-zh.png)

### 性格与拖动方式

在「性格」里选一项，再点「试一试」。经典会歪头，活泼会飞扑，高冷先瞥一眼再走，慵懒追累了会原地打盹，黏人会凑上来蹭蹭，胆小在指针突然靠近时会惊跳。点击或拖动可以叫醒打盹的猫。

「预设」直接使用这套性格的默认参数。「自定义」保留性格动作，单独调整跟随距离、速度和入睡时间。生成的 Mac App 也可以通过菜单栏的「性格」按角色切换或自定义。

在「动作调试」里切换拖动方式，再左右拖一拖桌面的文件。选「跟随」，小猫会正常走跑。选「推动」，小猫会低头顶毛线球。选「叼取」，小猫会咬住鱼尾，身体后仰、四肢前伸，用力倒退。「拉拽」可以空手。

### 微调与保存

每个数值都能直接输入，按 Enter 或点到别处确认，按 Esc 撤销本次输入。右侧的回转箭头只还原这一项。性格参数跟随当前预设，握点按当前拖动方式还原，脚底锚点保留原始精度。面板顶部的回转箭头仍可整组还原。

帧号从 1 开始，输入时暂停。播放倍率可填 0.1× 到 4×。右侧「预览设置」保留小、中、大三档，也可输入 55% 到 116% 之间的整数。光点色值和不透明度可以分别还原。大小和光点保存在当前浏览器，播放参数只用于预览。

只需参数时点「导出设置」。将下载的 `settings.json` 中的改动合并到对应的 `Pets/角色名/settings.json`，再运行 `scripts/studio build 工程目录`。用工程的 `dist/Preview.html` 调整已有角色，可以保留项目自定义配色。导出只包含当前角色的参数。详见[素材和旧工程升级说明](../references/art.md)。

## 窗口避让和专属动作

右侧设置的「窗口避让 · 模拟」里点「黑名单窗口」，将指针移入示例窗口。可以从上下左右四边分别试试。猫会在进入的那一侧伸爪试探，张嘴冒出两次无声气泡（中文显示「喵」，英文显示「Meow」），疑惑地歪头，转身慢慢走开，找个地方蜷起来睡。随时移出即可恢复跟随。按 Esc 退出模拟。

![四种进入方向的动画对照，实际每次显示一只猫](../assets/showcase/window.gif)

在生成的 Mac App 菜单栏打开「应用黑名单」，选择一个或多个应用，点击名单中的应用即可移除。按指针下方最上层的普通窗口判断，后台窗口也能触发。默认开启「全屏时隐藏」，按窗口是否覆盖指针所在屏幕判断。无边框铺满屏幕也可能触发。系统遮挡层和特殊浮窗可能例外。窗口外没有合适位置或角色没有整套动作时，宠物暂时隐藏，系统指针恢复。只读取窗口位置和归属信息，无需截取窗口内容。

### 定制新动作

「动作调试」只显示当前角色拥有的动作。切换到三花猫，找找「招招手」。想设计新动作，可以展开「请 Agent 定制动作」，填写描述、选好触发方式，把需求复制给 Codex。Agent 可通过 `scripts/studio animate` 将动作加入原角色并重建同一个 App。详见[制作、触发和旧工程升级](../references/animations.md)。

## 试养与分享角色包

拖入一个 `.neko` 文件，或点击右上角的「＋」。试着拖动小鱼干，看看它怎么跟随、推球或叼鱼。一次可以试养四只。打开「动作调试」调整性格和握点，点「导出 .neko」保存副本。点击「结束试养」移除当前试养角色。全程离线，不会安装到 Mac。

在 Skill 根目录运行下面的命令，可以用三花猫生成一个示例包。第二条命令校验文件并输出详情。校验下载的角色包时，请替换成实际路径。如果可信来源提供了校验值，请一并核对。

```sh
scripts/studio pack @calico --id studio/calico --name Maple --tag cat -o Maple.neko
scripts/studio verify Maple.neko --json
```

要让宠物常驻菜单，请按[给五猫版添加宠物](#给五猫版添加宠物)的步骤操作。已有自建工程也可以运行 `scripts/studio import "$HOME/NekoCursorStudio" Maple.neko` 后重新构建。首次建工程、打包自己的宠物、署名和校验方法见[角色包指南](../references/packages.md)。

## 安装 Skill

解压 Skill ZIP 或克隆本仓库。整个仓库就是 Skill。原生构建需要 macOS 14 或更高版本、包含 macOS 14+ SDK 的 Xcode 命令行工具，以及 Python 3.9 或更高版本。缺少编译器可运行 `xcode-select --install`。使用五只内置猫或导入 PNG 无需 Node.js。

用 `doctor` 检查构建环境。如果已经克隆到了 Codex 的 Skill 目录，或只用命令行构建，可以跳过 `install`。

```sh
zsh scripts/studio doctor
zsh scripts/studio install
```

默认安装到 `~/.codex/skills/neko-cursor-studio`。如果设置了 `CODEX_HOME`，就安装到它的 `skills` 目录。安装命令会保留已有的同名 Skill。新开一个 Codex 对话，输入 `$neko-cursor-studio` 并描述你想养的宠物。

> 用 `$neko-cursor-studio` 给现有工程加一只叫泡芙的薄荷色猫，拖动时推蓝色毛线球。保留其他宠物。

## 从源码构建五猫版

想从源码得到和 DMG 相同的五只猫，先按[构建环境说明](#安装-skill)运行 `doctor` 检查环境，无需安装 Codex。`starter` 只用于首次建工程，不会覆盖已有目录。后续构建请复用原工程，跳过 `starter`。

```sh
PROJECT="$HOME/NekoCursorStudio"
scripts/studio starter "$PROJECT"
scripts/studio build "$PROJECT"
open "$PROJECT/dist/Preview.html"
```

首次安装可以打开 `dist/Neko Cursor.app`，也可以将它复制到「应用程序」。只运行一份即可。从 `dist` 启动的 App 请先退出再重新构建。如果已经从 DMG 安装，请按下节步骤更新。

## 给五猫版添加宠物

App 播放内置宠物。要把 `.neko` 角色永久加入菜单，请使用与 App 版本相同的 Skill 和原工程。若仅安装过 DMG、尚无对应工程，请先[重建五猫工程](#从源码构建五猫版)。另外创建的自定义工程有不同的应用标识。

可使用[示例包](#试养与分享角色包)，或把 `Maple.neko` 换成自己的角色包路径。若 App 装在其他位置，请同时修改目标路径。

```sh
PROJECT="$HOME/NekoCursorStudio"
TARGET="/Applications/Neko Cursor.app"
scripts/studio verify Maple.neko --json
scripts/studio import "$PROJECT" Maple.neko
scripts/studio build "$PROJECT"
scripts/studio update --check "$PROJECT" "$TARGET" --keep-current
```

`--check` 只验证兼容性。检查通过后运行下面的命令完成更新，并保留当前选中的宠物。打开菜单栏就能切换到 Maple。

```sh
scripts/studio update "$PROJECT" "$TARGET" --keep-current
```

## 直接用命令创建

如果想从一只自己的猫开始，用 `create` 创建工程。默认路径为 `~/NekoCursorStudio`。若已有工程，它会把新宠物加到现有菜单。构建完成后，`dist/` 中包含本地签名的应用、ZIP、动作预览图和独立的离线网页。

```sh
scripts/studio create "做一只叫泡芙的薄荷色猫，推蓝色毛线球"
open "$HOME/NekoCursorStudio/dist/Preview.html"
open "$HOME/NekoCursorStudio/dist/Neko Cursor.app"
```

如果你正从 `dist` 运行应用，先退出再重新构建。继续往同一个菜单里加一只布偶猫。

```sh
scripts/studio create "加一只叫 Mochi 的布偶猫，推紫色毛线球" --name Mochi
scripts/studio validate "$HOME/NekoCursorStudio" --strict
```

本地命令能识别常见的中英文模型名称、配色和拖动方式。需要精确控制时使用下列参数。新角色需要不同的名字。完全自定义的形象可以用自己的透明 PNG 或动作目录，单图会配上跟随、起伏和弹跳等替代动作。

| 用法 | 命令或参数 |
| --- | --- |
| 选择内置猫 | `--art @black`、`@orange`、`@calico`、`@maine`、`@ragdoll` |
| 自定义虎斑猫毛色和球色 | `--art @orange --fur '#60BFA8' --ball '#4D83EA'` |
| 导入原创形象 | `scripts/studio create "自定义宠物" --name 豆豆 --art ~/Pictures/Bean.png --drag follow` |
| 指定项目和应用名 | 创建时用 `--project ~/MyPets`，首次可用 `--app "My Pets"` 命名 |
| 修改已有角色 | 编辑 `Pets/角色名/`，再运行 `scripts/studio validate ~/MyPets` 和 `scripts/studio build ~/MyPets` |
| 启动本地预览 | `scripts/studio preview --project ~/MyPets --port 0`，按 Ctrl+C 停止 |
| 使用其他模型 | 兔子、仓鼠和三种狗可通过[可选渲染器](../references/art.md#optional-models)生成 |

可以用一句话指定性格和拖动方式，也能把下面的选项加到 `create`、`new` 或 `add` 命令中。

```sh
scripts/studio create "做一只叫栗子的活泼三花猫，推瓜子"
scripts/studio create "布偶猫" --name 糖糖 --personality shy --drag pull --prop fish
```

## 版本号

`scripts/studio --version` 查看 Studio 版本。五猫发行版跟随 Studio 版本。普通自建工程从 `1.0.0 (1)` 开始。下面的命令会把全新自建工程的版本升到 `1.0.1 (2)`，只需在准备发布时执行一次 `--bump`。新增兼容功能用 `minor`，不兼容变更用 `major`。构建不会自动升版。[查看版本记录](CHANGELOG.md)

```sh
scripts/studio version "$HOME/NekoCursorStudio"
scripts/studio version "$HOME/NekoCursorStudio" --bump patch
scripts/studio build "$HOME/NekoCursorStudio"
```

## 开发与测试

[SKILL.md](../SKILL.md) 是 Skill 入口。角色由标准 PNG 序列和 [settings.json](../references/art.md) 组成。网页源码位于 `assets/web/`。改动内置猫咪素材后运行 `scripts/studio preview --refresh-demo` 刷新素材索引。Swift 编译工具及 Mac 应用模板位于 `assets/template/`。

用 `python3 tests/packs.py` 和 `python3 tests/gallery.py` 测试角色包。在 Mac 上运行 `python3 tests/smoke.py`，会在临时目录测试构建、更新、错误处理和清理。另有可选网页测试 `node tests/gallery.cjs http://127.0.0.1:8765/`（启动带泡芙的预览服务后）、`node tests/packs.cjs`、`node tests/preview.cjs`、`node tests/controls.cjs`、`node tests/motion.cjs`、`node tests/windows.cjs`、`node tests/meow.cjs` 和 `node tests/entries.cjs`，需要 Playwright 和 Chromium。可用 `CHROME_BIN` 指向本机 Chrome。

维护者可参考[本地发行说明](../references/release.md)生成 DMG 和 Skill ZIP。

## 致谢

本项目基于 [SpaceX-Vision/CatCursor](https://github.com/SpaceX-Vision/CatCursor) 开发，感谢原作者和贡献者提供猫咪模型、动画和原生鼠标交互实现。详细来源见[第三方声明](../assets/template/THIRD_PARTY_NOTICES.md)和 [MIT 许可](../LICENSE)。
