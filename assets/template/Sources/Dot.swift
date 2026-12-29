import AppKit

/// Opaque sRGB + a separate, integral opacity in percent. Never let a stale
/// preference make the only visible pointer disappear.
struct DotStyle: Equatable {
    static let red = 0xff0c14
    static let palette = [red, 0xff8a1f, 0x19b779, 0x2586ff, 0x8753ee, 0xf14694]
    let rgb: Int
    let opacity: Int

    init(rgb: Int = red, opacity: Int = 60) {
        self.rgb = (0...0xffffff).contains(rgb) ? rgb : Self.red
        self.opacity = min(100, max(10, opacity))
    }

    static func load(_ defaults: UserDefaults = .standard) -> Self {
        Self(rgb: defaults.object(forKey: "dotRGB") as? Int ?? red,
             opacity: defaults.object(forKey: "dotOpacity") as? Int ?? 60)
    }

    func save(_ defaults: UserDefaults = .standard) {
        defaults.set(rgb, forKey: "dotRGB")
        defaults.set(opacity, forKey: "dotOpacity")
    }

    var alpha: Float { Float(opacity) / 100 }
    var color: NSColor {
        func channel(_ bit: Int) -> CGFloat { CGFloat((rgb >> bit) & 255) / 255 }
        return NSColor(srgbRed: channel(16), green: channel(8), blue: channel(0), alpha: 1)
    }

    func image() -> CGImage? {
        let size = CGSize(width: 48, height: 48)
        let ink = color
        let image = NSImage(size: size, flipped: false) { _ in
            NSGraphicsContext.current?.cgContext.scaleBy(x: 2, y: 2)
            let bounds = CGRect(x: 0, y: 0, width: 24, height: 24)
            NSGradient(starting: ink.withAlphaComponent(0.8), ending: ink.withAlphaComponent(0))?
                .draw(in: NSBezierPath(ovalIn: bounds), relativeCenterPosition: .zero)
            for (inset, paint) in [(7.0, NSColor.white), (8.5, ink), (11.0, NSColor.white)] {
                paint.setFill()
                NSBezierPath(ovalIn: bounds.insetBy(dx: inset, dy: inset)).fill()
            }
            return true
        }
        return image.cgImage(forProposedRect: nil, context: nil, hints: nil)
    }
}

// Preview the same sprite at desktop size on light and dark backgrounds.
private final class DotPreview: NSView {
    private var image: NSImage?
    private var style: DotStyle?
    func update(_ value: DotStyle) {
        if style?.rgb != value.rgb, let pixels = value.image() {
            image = NSImage(cgImage: pixels, size: NSSize(width: 24, height: 24))
        }
        style = value
        needsDisplay = true
    }
    override func draw(_ dirtyRect: NSRect) {
        NSBezierPath(roundedRect: bounds, xRadius: 10, yRadius: 10).addClip()
        for (index, background) in [0xeceefa, 0x282a42].enumerated() {
            let rect = NSRect(x: CGFloat(index) * bounds.width/2, y: 0, width: bounds.width/2, height: bounds.height)
            DotStyle(rgb: background).color.setFill()
            rect.fill()
            image?.draw(in: NSRect(x: rect.midX-12, y: rect.midY-12, width: 24, height: 24),
                        from: .zero, operation: .sourceOver, fraction: CGFloat(style?.alpha ?? 1))
        }
    }
}

/// A single, transient panel. Opening it restores the arrow while the user
/// edits. The color well supplies the full system picker in addition to presets.
final class DotEditor: NSObject, NSWindowDelegate {
    let panel = NSPanel(contentRect: NSRect(x: 0, y: 0, width: 332, height: 271),
                        styleMask: [.titled, .closable], backing: .buffered, defer: false)
    private let preview = DotPreview(frame: NSRect(x: 20, y: 200, width: 292, height: 54))
    private let picker = NSColorWell(frame: NSRect(x: 267, y: 121, width: 45, height: 28))
    private let hex = NSTextField(labelWithString: "")
    private let percent = NSTextField(labelWithString: "")
    private let slider = NSSlider(value: 60, minValue: 10, maxValue: 100, target: nil, action: nil)
    private var swatches = [NSButton]()
    private var value: DotStyle
    var onClose: ((DotStyle) -> Void)?

    init(style: DotStyle, chinese: Bool) {
        value = style
        super.init()
        func tr(_ zh: String, _ en: String) -> String { chinese ? zh : en }
        panel.title = tr("光点外观", "Dot appearance")
        panel.isReleasedWhenClosed = false
        panel.isFloatingPanel = true
        panel.hidesOnDeactivate = false
        panel.delegate = self
        let view = panel.contentView!
        view.addSubview(preview)
        func heading(_ text: String, _ detail: NSTextField, y: CGFloat) {
            let label = NSTextField(labelWithString: text)
            label.font = .systemFont(ofSize: 13, weight: .medium)
            label.frame = NSRect(x: 20, y: y, width: 180, height: 19)
            detail.frame = NSRect(x: 209, y: y, width: 103, height: 19)
            detail.alignment = .right
            detail.font = .monospacedSystemFont(ofSize: 12, weight: .regular)
            detail.textColor = .secondaryLabelColor
            view.addSubview(label)
            view.addSubview(detail)
        }
        heading(tr("颜色", "Color"), hex, y: 164)
        let labels = chinese ? ["红色","橙色","绿色","蓝色","紫色","粉色"] :
                               ["Red","Orange","Green","Blue","Purple","Pink"]
        for (i,rgb) in DotStyle.palette.enumerated() {
            let button = NSButton(title: "", target: self, action: #selector(selectSwatch(_:)))
            button.tag = rgb
            button.isBordered = false
            button.imagePosition = .imageOnly
            button.frame = NSRect(x: 18 + i*40, y: 119, width: 32, height: 32)
            button.toolTip = labels[i]
            button.setAccessibilityLabel(labels[i])
            swatches.append(button)
            view.addSubview(button)
        }
        picker.colorWellStyle = .minimal
        picker.target = self
        picker.action = #selector(chooseColor(_:))
        picker.toolTip = tr("自定义颜色", "Custom color")
        picker.setAccessibilityLabel(picker.toolTip)
        view.addSubview(picker)
        let opacity = tr("不透明度", "Opacity")
        heading(opacity, percent, y: 87)
        slider.isContinuous = true
        slider.target = self
        slider.action = #selector(slide(_:))
        slider.setAccessibilityLabel(opacity)
        slider.frame = NSRect(x: 18, y: 60, width: 296, height: 24)
        view.addSubview(slider)
        let reset = NSButton(title: tr("恢复默认", "Reset"), target: self, action: #selector(resetStyle))
        reset.frame = NSRect(x: 13, y: 12, width: 112, height: 32)
        view.addSubview(reset)
        let done = NSButton(title: tr("完成", "Done"), target: panel, action: #selector(NSWindow.performClose(_:)))
        done.frame = NSRect(x: 226, y: 12, width: 92, height: 32)
        done.keyEquivalent = "\r"
        view.addSubview(done)
        refresh()
    }

    private func refresh() {
        preview.update(value)
        percent.stringValue = "\(value.opacity)%"
        slider.doubleValue = Double(value.opacity)
        let newHex = String(format: "#%06X", value.rgb)
        guard newHex != hex.stringValue else { return }
        hex.stringValue = newHex
        picker.color = value.color
        for button in swatches {
            let selected = button.tag == value.rgb
            let color = DotStyle(rgb: button.tag).color
            button.image = NSImage(size: CGSize(width: 32, height: 32), flipped: false) { bounds in
                color.setFill()
                NSBezierPath(ovalIn: bounds.insetBy(dx: 4, dy: 4)).fill()
                if selected {
                    color.setStroke()
                    let ring = NSBezierPath(ovalIn: bounds.insetBy(dx: 1, dy: 1))
                    ring.lineWidth = 2
                    ring.stroke()
                }
                return true
            }
            button.setAccessibilityValue(selected ? 1 : 0)
        }
    }

    @objc private func selectSwatch(_ button: NSButton) {
        value = DotStyle(rgb: button.tag, opacity: value.opacity)
        refresh()
    }
    @objc private func chooseColor(_ well: NSColorWell) {
        guard let c = well.color.usingColorSpace(.sRGB) else { return }
        func channel(_ v: CGFloat) -> Int { Int(min(255, max(0, (v*255).rounded()))) }
        let rgb = channel(c.redComponent) << 16 | channel(c.greenComponent) << 8 | channel(c.blueComponent)
        value = DotStyle(rgb: rgb, opacity: value.opacity)
        refresh()
    }
    @objc private func slide(_ sender: NSSlider) {
        value = DotStyle(rgb: value.rgb, opacity: Int(sender.doubleValue.rounded()))
        refresh()
    }
    @objc private func resetStyle() { value = DotStyle(); refresh() }

    func show() {
        panel.center()
        NSApp.activate()
        panel.makeKeyAndOrderFront(nil)
    }

    func windowWillClose(_ notification: Notification) {
        picker.deactivate()
        if NSColorPanel.sharedColorPanelExists { NSColorPanel.shared.orderOut(nil) }
        onClose?(value)
    }
}
