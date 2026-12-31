import AppKit
import QuartzCore

struct Settings {
    var pet: Pet
    var size = 78
    var fps = 60
    var pointer = PointerMode.system
    var dot = DotStyle()
    var hideFullScreen = true
    var autoAvoid = true
    var hideShortcut = true
    var excluded = [String:String]()

    var scale: Double { Double(size) / 100 }

    static func load(_ pets: [Pet]) -> Settings {
        let d = UserDefaults.standard
        let size = d.integer(forKey: "size")
        let fps = d.integer(forKey: "fps")
        return Settings(pet: pets.first { $0.title == d.string(forKey:"pet") } ?? pets[0],
                        size: [55,78,116].contains(size) ? size : 78,
                        fps: [30,60,120].contains(fps) ? fps : 60,
                        pointer: PointerMode(savedValue: d.integer(forKey: "pointer")),
                        dot: DotStyle.load(d),
                        hideFullScreen:d.object(forKey:"hideFullScreen") as? Bool ?? true,
                        autoAvoid:d.object(forKey:"autoAvoid") as? Bool ?? true,
                        hideShortcut:d.object(forKey:"hideShortcut") as? Bool ?? true,
                        excluded:d.dictionary(forKey:"excludedApps") as? [String:String] ?? [:])
    }

    func save() {
        let d = UserDefaults.standard
        d.set(pet.title, forKey: "pet")
        d.set(size, forKey: "size")
        d.set(fps, forKey: "fps")
        d.set(pointer.rawValue, forKey: "pointer")
        d.set(hideFullScreen,forKey:"hideFullScreen")
        d.set(autoAvoid, forKey:"autoAvoid")
        d.set(hideShortcut, forKey:"hideShortcut")
        d.set(excluded,forKey:"excludedApps")
        dot.save(d)
    }
}

final class Player: NSObject {
    let atlas: Atlas
    let overlay = Overlay()
    private let cursor = Pointer()
    var settings: Settings
    var englishCalls = false
    var onError: ((Error) -> Void)?
    var simulatedInput: ((Double) -> (CGPoint, Bool))?
    private var rules=WindowRules()
    private var visit:WindowVisit?
    private var lastPointer:CGPoint?
    private var yielding=false
    private var heldRoute=WindowRoute.normal
    var simulatedWindows:[DesktopWindow]?
    private var companion: Companion
    private var restoreClear = false
    private var monitors = [Any]()
    private var screen: NSScreen?
    private var link: CADisplayLink?
    private var timer: Timer?
    private var nextTick = 0.0
    private var interval = 1.0 / 60
    private(set) var active = false
    private(set) var activePointer = PointerMode.system
    private(set) var frames = 0
    var isSleeping: Bool { active && link?.isPaused == true && timer == nil }

    init(atlas: Atlas, settings: Settings) {
        self.atlas = atlas
        self.settings = settings
        self.companion = Companion(pet:settings.pet)
    }

    func start(celebrate: Bool = false, restoreClear: Bool = false) {
        guard !active else { return }
        self.restoreClear = restoreClear
        active = true
        rules.invalidate()
        if simulatedInput == nil {
            let mask: NSEvent.EventTypeMask = [
                .mouseMoved, .leftMouseDown, .leftMouseUp, .leftMouseDragged,
                .rightMouseDown, .rightMouseDragged, .otherMouseDown, .otherMouseDragged, .scrollWheel
            ]
            if let global = NSEvent.addGlobalMonitorForEvents(matching: mask, handler: { [weak self] e in
                self?.receive(e)
            }) { monitors.append(global) }
            if let local = NSEvent.addLocalMonitorForEvents(matching: mask, handler: { [weak self] e in
                self?.receive(e)
                return e
            }) { monitors.append(local) }
        }
        // The first sample selects the screen and initializes its companion.
        sample()
        if active && celebrate {
            companion.press(.joy, at: NSEvent.mouseLocation, time: CACurrentMediaTime())
        }
    }

    func stop() {
        active = false
        visit=nil
        lastPointer=nil
        yielding=false
        cursor.restore()
        activePointer = .system
        monitors.forEach(NSEvent.removeMonitor)
        monitors.removeAll()
        link?.invalidate()
        link = nil
        timer?.invalidate()
        timer = nil
        screen = nil
        nextTick = 0
        companion = Companion(pet:settings.pet)
        overlay.hide()
    }

    func perform(_ animation: PetAnimation) {
        guard active else { return }
        companion.perform(animation,at:CACurrentMediaTime())
        timer?.invalidate()
        timer=nil
        link?.isPaused=false
        sample()
    }

    func windowsChanged() {
        guard active, simulatedInput == nil else { return }
        rules.invalidate()
        sample()
    }

    func configureRate() {
        guard let screen, let link else { return }
        let cap = ProcessInfo.processInfo.isLowPowerModeEnabled ? 30 : settings.fps
        let hz = max(1, min(cap, screen.maximumFramesPerSecond))
        interval = 1 / Double(hz)
        nextTick = 0
        link.preferredFrameRateRange = CAFrameRateRange(minimum: Float(min(30, hz)),
                                                       maximum: Float(hz), preferred: Float(hz))
    }

    private func receive(_ event: NSEvent) {
        guard active else { return }
        if yielding {
            // Do not forward clicks to the pet while the pointer is outside its area.
            if link?.isPaused == true {
                let p=NSEvent.mouseLocation
                // Keep the low-rate timer intact while the pointer stays over
                // the same window, even for a high-frequency mouse.
                if let screen, screen.frame.contains(p),
                   WindowRoute.choose(at:p,display:screen.frame,windows:rules.windows,
                                      hideFull:settings.hideFullScreen) == heldRoute { return }
                sample()
            }
            return
        }
        if settings.pointer != .system { cursor.observe(event) }
        switch event.type {
        case .leftMouseDown, .rightMouseDown, .otherMouseDown, .scrollWheel:
            let motion: Motion
            switch event.type {
            case .leftMouseDown: motion = event.modifierFlags.contains(.control) ? .pawRight : .pawLeft
            case .rightMouseDown: motion = .pawRight
            case .otherMouseDown: motion = .pawBoth
            default: motion = .roll
            }
            companion.press(motion, at: NSEvent.mouseLocation, time: CACurrentMediaTime(),
                            clicks: motion == .pawLeft ? event.clickCount : 1)
        case .leftMouseUp:
            companion.release(at: CACurrentMediaTime())
        default: break
        }
        // Let the next display tick coalesce high-rate mouse reports. Wake immediately
        // on the first event from a slow idle animation or a completely stopped clock.
        if link?.isPaused != false {
            timer?.invalidate()
            timer = nil
            link?.isPaused = false
            sample()
        }
    }

    @objc private func vsync(_ sender: CADisplayLink) {
        // Pace against the display clock. Comparing callback arrival times instead
        // drops whole frames when a single callback arrives a few ms late.
        let timestamp = sender.targetTimestamp
        guard timestamp + 0.001 >= nextTick else { return }
        if timestamp - nextTick >= interval { nextTick = timestamp }
        nextTick += interval
        sample()
    }

    @objc private func sample() {
        guard active else { return }
        let now = CACurrentMediaTime()
        let (p, left) = simulatedInput?(now) ?? (NSEvent.mouseLocation, NSEvent.pressedMouseButtons & 1 != 0)
        do {
            try render(at: p, left: left, time: now)
        } catch {
            stop()
            onError?(error)
        }
    }

    func render(at p: CGPoint, left: Bool, time: Double) throws {
        if screen?.frame.contains(p) != true {
            let displays = NSScreen.screens
            // The top pixel of a screen may sit exactly on the half-open maxY edge.
            let next = displays.first { $0.frame.contains(p) }
                ?? displays.first { $0.frame.insetBy(dx: -1, dy: -1).contains(p) }
                ?? NSScreen.main
            guard let next else { stop(); return }
            if next !== screen {
                link?.invalidate()
                screen = next
                visit=nil
                lastPointer=nil
                rules.invalidate()
                resetCompanion()
                let clock = next.displayLink(target: self, selector: #selector(vsync(_:)))
                link = clock
                configureRate()
                clock.add(to: .main, forMode: .common)
            }
        }
        guard let screen else { return }
        if companion.pet != settings.pet { resetCompanion() }
        let previous=lastPointer
        lastPointer=p
        let route:WindowRoute
        if simulatedInput != nil {
            route = .choose(at:p,display:screen.frame,windows:simulatedWindows ?? [],hideFull:settings.hideFullScreen)
        } else {
            route = rules.route(at:p,display:screen.frame,settings:settings,time:time)
        }
        heldRoute=route
        if route != .normal {
            if !yielding {
                yielding=true
                companion=Companion(pet:settings.pet)
                cursor.restore()
                activePointer = .system
                overlay.hide()
            }
            if case .outside(let window)=route, settings.pet.boundaryReady {
                let obstacles=(simulatedWindows ?? rules.windows).filter(\.excluded).map(\.frame)
                if visit?.window != window || visit?.scale != settings.scale ||
                   (visit.map { v in obstacles.contains { $0.intersects(v.zone) } } ?? false) {
                    visit=WindowVisit(window:window,point:p,visible:screen.visibleFrame,
                                      obstacles:obstacles,scale:settings.scale,time:time,choice:Double.random(in:0...1),
                                      previous:previous,directional:settings.pet.directionalVisit)
                }
            } else { visit=nil }
            if let visit {
                let scene=visit.scene(at:time,pet:settings.pet,englishCalls:englishCalls)
                try overlay.draw(scene,pointer:p,showDot:false,atlas:atlas,pet:settings.pet,scale:settings.scale)
                frames+=1
                schedule(scene.delay)
            } else {
                overlay.hide()
                schedule(0.5)
            }
            return
        }
        if yielding {
            yielding=false
            visit=nil
            resetCompanion()
        }
        let scene = companion.step(pointer: p, left: left, screen: screen.frame,
                                   scale: settings.scale, time: time, visible: screen.visibleFrame)
        // Keep a push or bite intact. Mouse data alone cannot distinguish a
        // file drag from a text selection. Follow-only has no prop to preserve.
        let dim = settings.autoAvoid && (scene.dragging
            ? settings.pet.options.behavior == .follow
            : companion.noRoom || covers(p, scene: scene))
        var requested = settings.pointer.requested(dragging: scene.dragging, optionDown: cursor.optionDown)
        if dim && requested == .petOnly { requested = .system }
        if requested == .laser && !overlay.prepareLaser(settings.dot) { requested = .system }
        activePointer = simulatedInput != nil ? requested : cursor.apply(requested)
        try overlay.draw(scene, pointer: p, showDot: activePointer == .laser,
                         atlas: atlas, pet: settings.pet, scale: settings.scale, dim: dim)
        frames += 1
        schedule(scene.delay)
    }

    private func resetCompanion() {
        let pet = settings.pet
        companion = Companion(pet: pet, bounds: settings.autoAvoid ? atlas.restingBounds(for: pet) : nil,
                              restoreClear: restoreClear)
        restoreClear = false
    }

    private func covers(_ p: CGPoint, scene: Scene) -> Bool {
        let f = atlas.frames[atlas.id(for: scene.character, pet: settings.pet)]
        let ratio = atlas.scale / settings.scale
        let local = CGPoint(x: (p.x - scene.foot.x) * ratio * (scene.character.mirrored ? -1 : 1),
                            y: (scene.foot.y - p.y) * ratio)
        // Ignore transparent corners and a few pixels of trim around the tail.
        return CGRect(x: f.x, y: f.y, width: f.width, height: f.height)
            .insetBy(dx: Double(f.width) * 0.12, dy: Double(f.height) * 0.08).contains(local)
    }

    private func schedule(_ delay:Double?) {
        timer?.invalidate()
        timer = nil
        if let delay {
            link?.isPaused = true
            nextTick = 0
            if delay > 0 {
                let wake = Timer(timeInterval: delay, target: self, selector: #selector(slowTick(_:)),
                                 userInfo: nil, repeats: false)
                wake.tolerance = delay * 0.1
                timer = wake
                RunLoop.main.add(wake, forMode: .common)
            } else {
                // Core Animation retains the displayed image. Let the rest go.
                atlas.purge()
            }
        } else if link?.isPaused == true {
            link?.isPaused = false
        }
    }

    @objc private func slowTick(_ sender: Timer) { sample() }
}
