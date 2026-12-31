import AppKit
import QuartzCore
import UniformTypeIdentifiers

final class App: NSObject, NSApplicationDelegate, NSMenuDelegate {
    private var item: NSStatusItem!
    private var player: Player!
    private var settings: Settings!
    private var name: String { player.atlas.book.project.name }
    private var language = UserDefaults.standard.string(forKey: "studioLanguage") ?? "system"
    private var chinese: Bool {
        language == "zh" || (language == "system" && Locale.preferredLanguages.first?.hasPrefix("zh") == true)
    }
    private func tr(_ zh: String, _ en: String) -> String { chinese ? zh : en }
    private var paused = false
    private var menuOpen = false
    private var dotEditor: DotEditor?
    private var editingSettings=false
    private var pendingJoy = false
    private var pendingAnimation: PetAnimation?
    private var screenAsleep = false
    private var sessionInactive = false
    private let shortcut = HideShortcut()
    private var recordingShortcut = false
    private var hide = HideGesture()
    private var hideTimer: Timer?
    private var returning = false
    func applicationDidFinishLaunching(_ note: Notification) {
        let testing = CommandLine.arguments.contains("--self-test")
        if !testing, let id = Bundle.main.bundleIdentifier,
           NSRunningApplication.runningApplications(withBundleIdentifier: id).contains(where: {
               $0.processIdentifier != ProcessInfo.processInfo.processIdentifier
           }) {
            NSApp.terminate(nil)
            return
        }
        do {
            let folder = Bundle.main.resourceURL!.appendingPathComponent("Frames")
            let atlas = try Atlas(folder:folder)
            settings = testing ? Settings(pet:atlas.pets[0]) : Settings.load(atlas.pets)
            if !testing, let choice=PersonalityChoice.read(settings.pet.title) {
                settings.pet=choice.applying(to:settings.pet,profiles:atlas.book.profiles ?? [:])
            }
            player = Player(atlas:atlas, settings:settings)
            if testing { try selfTest(player); exit(0) }
        } catch {
            if testing { fputs(error.localizedDescription + "\n", stderr); exit(1) }
            NSAlert(error:error).runModal()
            NSApp.terminate(nil)
            return
        }
        player.onError = { [weak self] error in
            self?.paused = true
            self?.refreshStatus()
            NSAlert(error: error).runModal()
        }
        item = NSStatusBar.system.statusItem(withLength: NSStatusItem.squareLength)
        let menu = NSMenu(title: name)
        menu.delegate = self
        menu.autoenablesItems = false
        item.menu = menu
        shortcut.receive = { [weak self] pressed in
            guard let self else { return }
            let now = CACurrentMediaTime()
            if pressed { self.hide.press(at: now) }
            else { self.hide.release(at: now) }
            self.hideChanged()
        }
        refreshStatus()
        let center = NSWorkspace.shared.notificationCenter
        for name in [NSWorkspace.screensDidSleepNotification, NSWorkspace.screensDidWakeNotification,
                     NSWorkspace.sessionDidResignActiveNotification, NSWorkspace.sessionDidBecomeActiveNotification] {
            center.addObserver(self, selector: #selector(sessionChanged(_:)), name: name, object: nil)
        }
        for name in [NSWorkspace.didActivateApplicationNotification,NSWorkspace.activeSpaceDidChangeNotification,
                     NSWorkspace.didTerminateApplicationNotification] {
            center.addObserver(self,selector:#selector(windowsChanged),name:name,object:nil)
        }
        NotificationCenter.default.addObserver(self, selector: #selector(powerChanged),
                                               name: .NSProcessInfoPowerStateDidChange, object: nil)
        pendingJoy = false
        synchronize()
    }

    func applicationWillTerminate(_ note: Notification) {
        shortcut.remove()
        hideTimer?.invalidate()
        player?.stop()
        NSWorkspace.shared.notificationCenter.removeObserver(self)
        NotificationCenter.default.removeObserver(self)
    }

    func applicationDidChangeScreenParameters(_ note: Notification) {
        guard item != nil else { return }
        player.stop()
        synchronize()
    }

    @objc private func sessionChanged(_ note: Notification) {
        switch note.name {
        case NSWorkspace.screensDidSleepNotification: screenAsleep = true
        case NSWorkspace.screensDidWakeNotification: screenAsleep = false
        case NSWorkspace.sessionDidResignActiveNotification: sessionInactive = true
        case NSWorkspace.sessionDidBecomeActiveNotification: sessionInactive = false
        default: break
        }
        synchronize()
    }

    @objc private func windowsChanged() { player.windowsChanged() }

    @objc private func powerChanged() {
        DispatchQueue.main.async { [weak self] in
            self?.player.configureRate()
            self?.refreshStatus()
        }
    }

    @objc private func hideBriefly() {
        hide.toggle(at: CACurrentMediaTime())
        hideChanged()
    }

    private func hideChanged() {
        hideTimer?.invalidate()
        hideTimer = nil
        if let end = hide.deadline {
            returning = true
            let timer = Timer(timeInterval: max(0.01, end - CACurrentMediaTime()), repeats: false) { [weak self] _ in
                guard let self else { return }
                self.hide.expire(at: CACurrentMediaTime())
                self.hideChanged()
            }
            RunLoop.main.add(timer, forMode: .common)
            hideTimer = timer
        }
        refreshStatus()
        synchronize()
    }

    private func synchronize() {
        let inactive = paused || screenAsleep || sessionInactive
        if inactive || recordingShortcut || !settings.hideShortcut { shortcut.remove() }
        else if !shortcut.registered { shortcut.install(settings.hideBinding) }
        if inactive {
            hideTimer?.invalidate()
            hideTimer = nil
            hide = HideGesture()
            returning = false
            refreshStatus()
        }
        if menuOpen || editingSettings || recordingShortcut || dotEditor != nil || inactive || hide.hidden {
            player.stop()
            if paused || screenAsleep || sessionInactive { player.atlas.purge() }
        } else {
            player.settings = settings
            player.englishCalls = !chinese
            player.start(celebrate: pendingJoy, restoreClear: returning)
            returning = false
            if let animation=pendingAnimation { player.perform(animation); pendingAnimation=nil }
            pendingJoy = false
        }
    }

    private func portrait(of pet: Pet, height: CGFloat) -> NSImage? {
        let id = player.atlas.id(for: Pose(motion: .sit, progress: 0), pet: pet)
        guard let img = try? player.atlas.image(id) else { return nil }
        return NSImage(cgImage: img, size: NSSize(width: height * CGFloat(img.width) / CGFloat(img.height),
                                                height: height))
    }

    // Keep preferences keyed by the original project titles across languages.
    private func displayTitle(_ pet: Pet) -> String {
        guard chinese, player.atlas.book.project.identifier == "local.cursorstudio.Laplace825-Neko-Cursor" else {
            return pet.title
        }
        return ["Black Cat":"黑猫", "Calico":"三花猫", "Ginger":"橘猫",
                "Maine Coon":"缅因猫", "Ragdoll":"布偶猫"][pet.title] ?? pet.title
    }

    private func refreshStatus() {
        if hide.hidden && !paused {
            item.button?.image = NSImage(systemSymbolName: "eye.slash", accessibilityDescription: name)
            item.button?.toolTip = tr("宠物暂时隐藏 · 在「防遮挡」中恢复", "Pet hidden briefly · Restore in Keep clear")
            return
        }
        let icon = paused ? nil : portrait(of:settings.pet,height:19)
        item.button?.image = icon ?? NSImage(systemSymbolName:paused ? "pause.circle" : "pawprint.fill",
                                             accessibilityDescription:name)
        let pet = displayTitle(settings.pet)
        let limit = ProcessInfo.processInfo.isLowPowerModeEnabled ? 30 : settings.fps
        item.button?.toolTip = paused ? tr("\(name) · 已暂停", "\(name) · Paused") : tr("\(name) · \(pet) · 最高 \(limit) 帧/秒", "\(name) · \(pet) · Up to \(limit) fps")
    }

    func menuWillOpen(_ menu: NSMenu) {
        menuOpen = true
        synchronize()
    }

    func menuDidClose(_ menu: NSMenu) {
        // AppKit dispatches the chosen action after tracking ends.
        DispatchQueue.main.async { [weak self] in
            self?.menuOpen = false
            self?.synchronize()
        }
    }

    func menuNeedsUpdate(_ menu: NSMenu) {
        menu.removeAllItems()
        func row(_ title: String, _ action: Selector? = nil, tag: Int = 0, on: Bool = false,
                 icon: String? = nil, key: String = "", parent: NSMenu? = nil) -> NSMenuItem {
            let entry = (parent ?? menu).addItem(withTitle: title, action: action, keyEquivalent: key)
            entry.target = self
            entry.tag = tag
            entry.state = on ? .on : .off
            if let icon { entry.image = NSImage(systemSymbolName: icon, accessibilityDescription: nil) }
            return entry
        }
        let version = Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String
        menu.addItem(.sectionHeader(title: name + (version.map { "  ·  v\($0)" } ?? "")))
        _ = row(paused ? tr("继续追逐", "Resume") : tr("暂停跟随", "Pause"), #selector(togglePause),
                icon: paused ? "play.fill" : "pause.fill", key: "p")
        if settings.pet.has("joy") {
            let preview = row(tr("表演一下", "Play animation"), #selector(celebrate), icon: "face.smiling")
            if settings.pet.animations?.contains(where: { $0.trigger == .doubleClick }) != true {
                preview.toolTip = tr("双击鼠标左键也能触发这个动作", "You can also double-click to play this animation.")
            }
            preview.isEnabled = !paused
        }
        if let animations=settings.pet.animations, !animations.isEmpty {
            let extra=NSMenu()
            for (i,a) in animations.enumerated() {
                row(chinese ? a.title : (a.english ?? a.title),#selector(playAnimation(_:)),tag:i,parent:extra).isEnabled = !paused
            }
            row(tr("专属动作","Pet animations"),icon:"sparkles").submenu=extra
        }
        menu.addItem(.separator())
        for (index, pet) in player.atlas.pets.enumerated() {
            let choice = row(displayTitle(pet), #selector(changePet(_:)),
                             tag: index, on: settings.pet.title == pet.title)
            choice.image = portrait(of: pet, height: 26)
        }
        let moods=NSMenu()
        let o=settings.pet.options
        let mood=o.personality ?? .classic
        let custom=o.customBehavior == true
        for (index,option) in Options.Personality.allCases.enumerated() where settings.pet.supports(option) {
            _ = row(option.label(chinese),#selector(changePersonality(_:)),tag:index,
                    on:!custom && mood == option,parent:moods)
        }
        if o.basicOnly != true && (moods.items.count > 1 || settings.pet.has("watch")) {
            moods.addItem(.separator())
            _ = row(tr("自定义…","Customize…"),#selector(customizePersonality),on:custom,parent:moods)
            _ = row(tr("还原工程设置","Restore project settings"),#selector(restorePersonality),parent:moods)
            let label=custom ? tr("自定义","Custom") : mood.label(chinese)
            row(tr("性格 · \(label)","Personality · \(label)"),icon:"heart").submenu=moods
        }
        let sizes = [(55,tr("小", "Small")), (78,tr("中", "Medium")), (116,tr("大", "Large"))]
        let sizeMenu = NSMenu()
        for (value,title) in sizes {
            _ = row(title, #selector(changeSize(_:)), tag: value, on: settings.size == value, parent: sizeMenu)
        }
        let size = sizes.first { $0.0 == settings.size }!.1
        row(tr("大小 · \(size)", "Size · \(size)"), icon: "arrow.up.left.and.arrow.down.right").submenu = sizeMenu
        menu.addItem(.separator())
        let modes: [(PointerMode, String, String)] = [
            (.system, tr("宠物 + 系统指针", "Pet + system pointer"),
             tr("宠物跟随系统指针，不显示光点。远程桌面推荐此模式。", "Your pet follows the system pointer without a dot. Recommended for remote desktops.")),
            (.laser, tr("宠物 + 光点", "Pet + dot"),
             tr("光点标出点击位置，宠物跟随光点。拖动时临时显示系统指针。", "Your pet follows a dot at the click location. The system pointer returns while dragging.")),
            (.petOnly, tr("仅宠物", "Pet only"),
             tr("隐藏系统指针和光点，保留宠物的拖动动作。按住 ⌥ 移动鼠标可临时显示指针。", "Hide the pointer and dot while keeping pet drag animations. Hold Option and move to reveal the pointer."))
        ]
        let pointerMenu = NSMenu()
        for (mode, title, hint) in modes {
            let entry = row(title, #selector(changePointer(_:)), tag: mode.rawValue, on: settings.pointer == mode,
                            parent: pointerMenu)
            entry.toolTip = hint
        }
        pointerMenu.addItem(.separator())
        let appearance = row(tr("光点外观…", "Dot appearance…"), #selector(editDot), parent: pointerMenu)
        appearance.toolTip = tr("调整光点的颜色和不透明度，不会切换指针模式。", "Adjust dot color and opacity without changing the pointer mode.")
        if let pixels = settings.dot.image() {
            appearance.image = NSImage(cgImage: pixels, size: NSSize(width: 21, height: 21))
        }
        let pointer = row(tr("指针", "Pointer"), icon: "cursorarrow")
        pointer.toolTip = tr("三种模式都会显示宠物。可选择用系统指针或光点标出点击位置。", "All three modes show your pet. Choose how to mark the click location.")
        pointer.submenu = pointerMenu
        let clear = NSMenu()
        let avoid = row(tr("自动让位", "Auto step aside"), #selector(toggleAvoid),
                        on: settings.autoAvoid, parent: clear)
        avoid.toolTip = tr("鼠标停下时，宠物会让出指针所在的一行。", "When the pointer rests, leave space around its line.")
        clear.addItem(.separator())
        let temporary = row(hide.hidden ? tr("立即恢复", "Show now") : tr("隐藏 10 秒", "Hide for 10 seconds"),
                            #selector(hideBriefly), parent: clear)
        temporary.isEnabled = !paused
        let unavailable = settings.hideShortcut && !shortcut.registered && !paused
        let keyTitle = unavailable ? tr("快捷键不可用", "Shortcut unavailable") : tr("快捷键", "Shortcut")
        let key = row(keyTitle + " · " + settings.hideBinding.label,
                      #selector(toggleShortcut), on: settings.hideShortcut, parent: clear)
        _ = row(tr("更改快捷键…", "Change shortcut…"), #selector(editShortcut), parent: clear)
        key.toolTip = tr("轻按隐藏 10 秒，再按恢复。长按时松开即恢复。", "Tap to hide for 10 seconds, tap again to restore. Hold and release for a quick peek.")
        row(tr("防遮挡", "Keep clear"), icon: "eye", parent: menu).submenu = clear
        _ = row(tr("全屏时隐藏","Hide in full screen"),#selector(toggleFullScreen),
                on:settings.hideFullScreen,icon:"arrow.up.left.and.arrow.down.right.square")
        let excluded=NSMenu()
        _ = row(tr("添加应用…","Add apps…"),#selector(addExcluded),parent:excluded)
        if !settings.excluded.isEmpty {
            excluded.addItem(.separator())
            excluded.addItem(.sectionHeader(title:tr("点击移出黑名单","Click to remove")))
            for (id,title) in settings.excluded.sorted(by:{ $0.value.localizedStandardCompare($1.value) == .orderedAscending }) {
                let entry=row(title,#selector(removeExcluded(_:)),on:true,parent:excluded)
                entry.representedObject=id
                entry.toolTip=id
            }
        }
        let count=settings.excluded.count
        let block=row(tr("应用黑名单 · \(count)","Excluded apps · \(count)"),icon:"rectangle.slash")
        block.toolTip=tr("鼠标进入这些窗口时宠物留在外面，离开后继续跟随。","Your pet waits outside these windows until the pointer leaves.")
        block.submenu=excluded
        let rates = NSMenu()
        for (value,title) in [(30,tr("节能", "Power saver")), (60,tr("均衡", "Balanced")), (120,tr("流畅", "Smooth"))] {
            _ = row(tr("\(title) · \(value) 帧/秒", "\(title) · \(value) fps"), #selector(changeRate(_:)), tag: value, on: settings.fps == value, parent: rates)
        }
        let low = ProcessInfo.processInfo.isLowPowerModeEnabled
        if low {
            rates.addItem(.separator())
            rates.addItem(.sectionHeader(title: tr("系统低电量模式限制为 30 帧/秒", "Low Power Mode limits playback to 30 fps")))
        }
        row(tr("帧率上限 · \(low ? 30 : settings.fps)", "Frame rate · \(low ? 30 : settings.fps)"), icon: "speedometer").submenu = rates
        menu.addItem(.separator())
        let languages = NSMenu()
        for (index, label) in [tr("跟随系统","System"), "English", "简体中文"].enumerated() {
            _ = row(label, #selector(changeLanguage(_:)), tag:index,
                    on: language == ["system","en","zh"][index], parent:languages)
        }
        row(tr("语言","Language"), icon: "globe").submenu = languages
        _ = row(tr("退出 \(name)", "Quit \(name)"), #selector(quit), icon: "power", key: "q")
    }

    private func changed() {
        settings.save()
        player.settings = settings
        player.configureRate()
        refreshStatus()
    }

    @objc private func toggleAvoid() {
        settings.autoAvoid.toggle()
        changed()
    }
    @objc private func toggleShortcut() {
        settings.hideShortcut.toggle()
        if !settings.hideShortcut && hide.hidden { hideBriefly() }
        changed()
    }
    @objc private func editShortcut() {
        recordingShortcut = true
        hideTimer?.invalidate()
        hideTimer = nil
        hide = HideGesture()
        refreshStatus()
        synchronize()
        defer { recordingShortcut = false; synchronize() }
        let editor = ShortcutEditor(current: settings.hideBinding, chinese: chinese)
        guard let choice = editor.run() else { return }
        // Try the new registration before saving it. On failure or cancellation
        // synchronize() restores the last working choice and its enabled state.
        guard shortcut.install(choice) else {
            let alert = NSAlert()
            alert.messageText = tr("无法使用这个快捷键", "Shortcut unavailable")
            alert.informativeText = tr("这个组合键可能已被占用。已保留原设置，请尝试其他组合。",
                                       "This shortcut may be in use. Your previous setting was kept. Try another combination.")
            alert.runModal()
            return
        }
        settings.hideBinding = choice
        changed()
    }
    @objc private func toggleFullScreen() {
        settings.hideFullScreen.toggle()
        changed()
    }
    @objc private func addExcluded() {
        editingSettings=true
        synchronize()
        defer { editingSettings=false; synchronize() }
        let panel=NSOpenPanel()
        panel.allowedContentTypes=[.applicationBundle]
        panel.allowsMultipleSelection=true
        panel.canChooseDirectories=false
        panel.directoryURL=URL(fileURLWithPath:"/Applications")
        panel.prompt=tr("添加","Add")
        panel.message=tr("选择宠物不能进入的应用窗口","Select apps your pet should stay outside")
        NSApp.activate(ignoringOtherApps:true)
        guard panel.runModal() == .OK else { return }
        for url in panel.urls {
            guard let id=Bundle(url:url)?.bundleIdentifier, id != Bundle.main.bundleIdentifier else { continue }
            settings.excluded[id]=url.deletingPathExtension().lastPathComponent
        }
        changed()
    }
    @objc private func removeExcluded(_ item:NSMenuItem) {
        if let id=item.representedObject as? String { settings.excluded.removeValue(forKey:id); changed() }
    }
    @objc private func togglePause() {
        paused.toggle()
        refreshStatus()
        synchronize()
    }
    @objc private func playAnimation(_ item:NSMenuItem) {
        pendingAnimation=settings.pet.animations?[item.tag]
    }
    @objc private func celebrate() { pendingJoy = true }
    @objc private func changePet(_ item: NSMenuItem) {
        let pet=player.atlas.pets[item.tag]
        settings.pet=PersonalityChoice.read(pet.title)?.applying(to:pet,profiles:player.atlas.book.profiles ?? [:]) ?? pet
        pendingJoy = false
        changed()
    }
    private func applyPersonality(_ value:PersonalityChoice?) {
        guard let original=player.atlas.pets.first(where:{ $0.title == settings.pet.title }) else { return }
        PersonalityChoice.save(value,for:original.title)
        settings.pet=value?.applying(to:original,profiles:player.atlas.book.profiles ?? [:]) ?? original
        changed()
    }
    @objc private func changePersonality(_ item:NSMenuItem) {
        applyPersonality(PersonalityChoice(mood:Options.Personality.allCases[item.tag],custom:nil))
    }
    @objc private func restorePersonality() { applyPersonality(nil) }
    @objc private func customizePersonality() {
        editingSettings=true
        synchronize()
        defer { editingSettings=false; synchronize() }
        let mood=settings.pet.options.personality ?? .classic
        let draft=PersonalityChoice.read(settings.pet.title,draft:mood)?.custom
        let editor=PersonalityEditor(pet:settings.pet,chinese:chinese,draft:draft)
        if let choice=editor.run() { applyPersonality(choice) }
    }
    @objc private func editDot() {
        if let editor = dotEditor { editor.show(); return }
        let editor = DotEditor(style: settings.dot, chinese: chinese)
        dotEditor = editor
        synchronize()
        editor.onClose = { [weak self] style in
            guard let self else { return }
            self.settings.dot = style
            style.save()
            self.player.settings = self.settings
            self.dotEditor = nil
            self.synchronize()
        }
        editor.show()
    }

    @objc private func changeSize(_ item: NSMenuItem) { settings.size = item.tag; changed() }
    @objc private func changePointer(_ item: NSMenuItem) { settings.pointer = PointerMode(rawValue: item.tag)!; changed() }
    @objc private func changeRate(_ item: NSMenuItem) { settings.fps = item.tag; changed() }
    @objc private func changeLanguage(_ item: NSMenuItem) {
        language = ["system","en","zh"][item.tag]
        UserDefaults.standard.set(language, forKey:"studioLanguage")
        refreshStatus()
    }
    @objc private func quit() { NSApp.terminate(nil) }
}

func selfTest(_ player: Player) throws {
    guard let screen = NSScreen.main else { throw StudioError("请在登录的 Mac 桌面运行。") }
    let point=CGPoint(x:screen.frame.midX,y:screen.frame.midY)
    let next=CGPoint(x:point.x+40,y:point.y+10)
    player.simulatedInput = { _ in (point,false) }
    guard let profiles=player.atlas.book.profiles else { throw StudioError("Missing personality profiles") }
    for pet in player.atlas.pets {
        for mood in Options.Personality.allCases where pet.supports(mood) {
            let chosen=PersonalityChoice(mood:mood,custom:nil).applying(to:pet,profiles:profiles)
            let editor=PersonalityEditor(pet:chosen,chinese:true,draft:nil)
            let edited=editor.choice.applying(to:pet,profiles:profiles)
            guard chosen.options.personality == mood, chosen.options.customBehavior == false,
                  edited.options.customBehavior == true, edited.options.speed == chosen.options.speed,
                  edited.options.followDistance == chosen.options.followDistance,
                  edited.options.sleepAfter == chosen.options.sleepAfter
            else { throw StudioError("Personality editor check failed") }
        }
        player.settings.pet=pet
        player.start(celebrate:true)
        let t=CACurrentMediaTime()
        try player.render(at:point,left:false,time:t+0.25)
        guard player.overlay.visibility == (true,false,false) else {throw StudioError("角色预览失败")}
        player.settings.pointer = .laser
        player.settings.dot = DotStyle(rgb: 0x2586ff, opacity: 35)
        try player.render(at:point,left:false,time:t+0.26)
        guard player.overlay.visibility == (true,false,true),
              player.overlay.dotStyle == player.settings.dot, player.overlay.dotOpacity == 0.35
        else { throw StudioError("Dot appearance test failed") }
        player.settings.pointer = .system
        try player.render(at:point,left:true,time:t+0.27)
        try player.render(at:next,left:true,time:t+0.3)
        guard player.overlay.visibility == (true,pet.options.object != .none,false) else {throw StudioError("拖动失败")}
        try player.render(at:next,left:false,time:t+0.4)
        try player.render(at:next,left:false,time:t+9+(pet.options.sleepAfter ?? 4.4))
        guard player.isSleeping else {throw StudioError("休眠失败")}
        player.settings.hideFullScreen=true
        player.settings.pointer = .laser
        player.simulatedWindows=[DesktopWindow(id:1,frame:screen.frame,excluded:false)]
        try player.render(at:point,left:false,time:t+50)
        guard player.overlay.visibility == (false,false,false), player.activePointer == .system
        else { throw StudioError("Full screen visibility failed") }
        player.settings.hideFullScreen=false
        try player.render(at:point,left:false,time:t+51)
        guard player.overlay.visibility == (true,false,true) else { throw StudioError("Full screen opt out failed") }
        let area=CGRect(x:point.x-80,y:point.y-70,width:160,height:140)
        player.simulatedWindows=[DesktopWindow(id:2,frame:area,excluded:true)]
        for dt in [0,1.32,1.82,2.5,3.5,4.45,5.5,8.1,10.2,16] {
            try player.render(at:point,left:false,time:t+52+dt)
            guard player.overlay.visibility == (pet.boundaryReady,false,false), player.activePointer == .system
            else { throw StudioError("Window boundary check failed") }
        }
        try player.render(at:CGPoint(x:point.x+90,y:point.y),left:false,time:t+69)
        guard player.overlay.visibility == (true,false,true) else {throw StudioError("Window exit failed")}
        player.simulatedWindows=nil
        player.stop()
        player.settings.pointer = .petOnly
        player.start()
        let hover = CGPoint(x: point.x + (pet.options.followDistance ?? 43) * player.settings.scale,
                            y: point.y + 34 * player.settings.scale)
        try player.render(at: hover, left: false, time: CACurrentMediaTime())
        guard player.overlay.petOpacity == 1, player.activePointer == .petOnly else {
            throw StudioError("Hover changed pet opacity or pointer mode")
        }
        player.stop()
        player.start(restoreClear:true)
        guard player.overlay.visibility == (true,false,false), player.activePointer == .petOnly,
              player.overlay.petOpacity == 1 else { throw StudioError("Safe return failed") }
        player.stop()
        guard player.overlay.visibility == (false,false,false), player.activePointer == .system else {
            throw StudioError("Temporary hide failed to restore the pointer")
        }
        player.settings.pointer = .system
        print("PASS · \(pet.title) · \(pet.options.drag.rawValue)")
    }
}

let app = NSApplication.shared
let delegate = App()
app.delegate = delegate
app.run()
