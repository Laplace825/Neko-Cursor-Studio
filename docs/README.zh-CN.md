# Neko Cursor Studio

[English](../README.md) · [使用指南](guidance.zh-CN.md) · [更新记录](CHANGELOG.md) · [版本下载](https://github.com/Laplace825/Neko-Cursor-Studio/releases)

**在 Mac 上养一只追着鼠标跑的猫。** 拖动文件，它会低头帮你顶毛线球。你停下来，它就找个地方蜷起来睡觉。黑猫、三花、橘猫、缅因、布偶任你选，也可以用仓库里的 Codex Skill 做一只自己的猫。

[![五只猫追着指针跑，顶毛线球、叼鱼，在 Studio 试养新猫，最后在窗口外睡着](../assets/showcase/trailer.webp)](../assets/showcase/trailer.mp4)

**[▶ 看有声宣传片（20 秒 · 1080p MP4）](../assets/showcase/trailer.mp4)**

## 先在浏览器里试养

下载仓库或解压 [Studio Skill ZIP](https://github.com/Laplace825/Neko-Cursor-Studio/releases/latest)，在本地打开 `assets/web/index.html`。从右上角选一只猫，双击示例文件改名，按住拖一拖。还可以把 `.neko` 角色包直接拖进页面试养。整个过程支持离线操作，不会改动真实文件。

试试右侧「预览设置 → 窗口避让 · 模拟 → 黑名单窗口」。鼠标从哪一边进去，猫就在哪一边伸爪试探。它无声地「喵」两下，歪歪头，转身找地方睡觉去了。

打开「预览设置 → 阅读测试」，把鼠标停在一行字上，小猫会给你让个位置。网页里轻按 **H** 隐藏 10 秒，也可以长按，松手就回来。点击「隐藏快捷键」旁的按键即可修改。Mac App 默认用 **⌃⇧⌘H**，可在菜单栏「防遮挡 → 更改快捷键…」中修改。

### 在宠物画廊试养泡芙

准备好 Python 3.9+，在 Skill 目录运行 `zsh scripts/studio preview`，打开终端显示的地址。点击顶栏爪印，搜索「Pip」或「薄荷色」，点「试养」就能看到这只薄荷色虎斑猫。点「结束试养」切回原来的宠物，Mac App 保持原样。

[画廊来源与离线缓存](guidance.zh-CN.md#宠物画廊) · [浏览 Pets 目录](https://github.com/Laplace825/Neko-Cursor-Pets)

## 安装 Mac 桌宠

支持 **macOS 14 及以上版本**，兼容 Apple 芯片和 Intel。App 可独立运行，无需安装 Codex。从[最新版本](https://github.com/Laplace825/Neko-Cursor-Studio/releases/latest)下载 **DMG**，也可以[从源码构建五猫版](guidance.zh-CN.md#从源码构建五猫版)。

如果已经加过自己的宠物，请[从原工程更新](guidance.zh-CN.md#更新与卸载)，以保留自定义角色。

1. 退出旧版，打开 DMG，把 **Neko Cursor.app** 拖到 **Applications（应用程序）**。
2. 推出磁盘，从「应用程序」打开 **Neko Cursor**。
3. 点屏幕右上角的菜单栏小猫，就能换猫、试试不同性格或暂停跟随。程序坞里没有图标。

App **未经 Apple 公证**。若系统提示无法验证开发者，请[核实来源并按首次打开说明操作](guidance.zh-CN.md#首次打开)。若提示文件已损坏或包含恶意软件，请停止安装。

## 做一只自己的猫

整个仓库就是一个 Codex Skill。准备好 Python 3.9+ 和 Xcode 命令行工具，在包含 `SKILL.md` 的目录中运行以下命令。

```sh
zsh scripts/studio doctor
zsh scripts/studio install
```

新开一个 Codex 对话，试着这样说。

> 用 `$neko-cursor-studio` 给我的 App 加一只叫泡芙的薄荷色虎斑猫，性格慵懒，拖动文件时帮我顶蓝色毛线球。

![布偶猫和薄荷色虎斑猫跑动、顶毛线球和睡觉的样子](../assets/showcase/poses.png)

[给五猫版添加宠物](guidance.zh-CN.md#给五猫版添加宠物) · [分享角色包](guidance.zh-CN.md#试养与分享角色包) · [创作专属动作](../references/animations.md)

## 贡献者

- [Laplace825](https://github.com/Laplace825) · 项目发起人和维护者
- OpenAI Codex · AI 协作者，参与交互设计、开发和测试

本项目基于 [SpaceX-Vision/CatCursor](https://github.com/SpaceX-Vision/CatCursor) 开发。[MIT 许可](../LICENSE) · [安全反馈](SECURITY.md) · [第三方声明](../assets/template/THIRD_PARTY_NOTICES.md)
