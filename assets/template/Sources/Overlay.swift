import AppKit
import QuartzCore

// One window per sprite keeps the backing stores small even with multiple 5K displays.
private final class Panel: NSPanel {
    let sprite = CALayer()
    private var centre: CGPoint?
    private static let padding = 96.0

    init(size: CGSize, level: Int) {
        let frame = CGRect(origin: .zero, size: size).insetBy(dx: -Self.padding, dy: -Self.padding)
        super.init(contentRect: frame,
                   styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
        backgroundColor = .clear
        isOpaque = false
        hasShadow = false
        hidesOnDeactivate = false
        ignoresMouseEvents = true
        collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .stationary, .ignoresCycle]
        self.level = .init(rawValue: Int(CGWindowLevelForKey(.cursorWindow)) + level)
        animationBehavior = .none
        isReleasedWhenClosed = false
        let view = NSView(frame: CGRect(origin: .zero, size: frame.size))
        view.layer = CALayer()
        view.wantsLayer = true
        view.layer?.addSublayer(sprite)
        contentView = view
    }

    override var canBecomeKey: Bool { false }
    override var canBecomeMain: Bool { false }
    override func constrainFrameRect(_ frameRect: NSRect, to screen: NSScreen?) -> NSRect { frameRect }

    func place(at p: CGPoint, offset: CGPoint = .zero) {
        // Moving a CALayer is cheaper than repositioning a window on every report.
        // Recenter the window only when the sprite has used up its travel margin.
        let x = p.x.rounded(), y = p.y.rounded()
        let pad = Self.padding
        if let c = centre, abs(x - c.x) <= pad && abs(y - c.y) <= pad {
            sprite.position = CGPoint(x: pad + x - c.x + offset.x, y: pad + y - c.y + offset.y)
        } else {
            centre = CGPoint(x: x, y: y)
            sprite.position = CGPoint(x: pad + offset.x, y: pad + offset.y)
            setFrameOrigin(CGPoint(x: x - pad, y: y - pad))
        }
        if !isVisible { orderFrontRegardless() }
    }

    func hide() {
        centre = nil
        if isVisible { orderOut(nil) }
    }
}

private final class Sprite {
    let panel: Panel
    private var offset = CGPoint.zero
    private let anchor: CGPoint
    private(set) var lastID = -1
    private var lastScale = 0.0
    private var flipped = false

    init(size: CGSize, anchor: CGPoint, level: Int) {
        panel = Panel(size: size, level: level)
        self.anchor = anchor
    }

    func show(_ pose: Pose, at point: CGPoint, atlas: Atlas, pet: Pet, scale: Double,
              opacity: Double = 1) throws {
        let id = atlas.id(for: pose, pet: pet)
        let layer = panel.sprite
        if id != lastID || scale != lastScale || pose.mirrored != flipped {
            let frame = atlas.frames[id]
            let ratio = scale / atlas.scale
            let x = Double(frame.x) + Double(frame.width) / 2
            let y = Double(frame.y) + Double(frame.height) / 2
            layer.contents = try atlas.image(id)
            layer.bounds = CGRect(x: 0, y: 0, width: Double(frame.width) * ratio,
                                 height: Double(frame.height) * ratio)
            offset = CGPoint(x: anchor.x + (pose.mirrored ? -x : x) * ratio, y: anchor.y - y * ratio)
            if pose.mirrored != flipped {
                layer.setAffineTransform(CGAffineTransform(scaleX: pose.mirrored ? -1 : 1, y: 1))
            }
            lastID = id
            lastScale = scale
            flipped = pose.mirrored
        }
        if layer.opacity != Float(opacity) { layer.opacity = Float(opacity) }
        panel.place(at: CGPoint(x: point.x - anchor.x, y: point.y - anchor.y), offset: offset)
    }
}

final class Overlay {
    private let character = Sprite(size: CGSize(width: 230, height: 196), anchor: CGPoint(x: 115, y: 43), level: -3)
    private let ball = Sprite(size: CGSize(width: 230, height: 196), anchor: CGPoint(x: 115, y: 43), level: -2)
    private var laser: Panel?

    private(set) var dotStyle: DotStyle?

    // Avoid drawing or allocating on the cursor's display-tick path. A change
    // to opacity alone leaves the existing 2× bitmap and panel in place.
    func prepareLaser(_ style: DotStyle) -> Bool {
        if dotStyle == style { return true }
        let size = CGSize(width: 24, height: 24)
        let panel = laser ?? Panel(size: size, level: -1)
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        defer { CATransaction.commit() }
        if dotStyle?.rgb != style.rgb {
            guard let image = style.image() else { return false }
            panel.sprite.bounds = CGRect(origin: .zero, size: size)
            panel.sprite.contents = image
        }
        panel.sprite.opacity = style.alpha
        laser = panel
        dotStyle = style
        return true
    }

    func draw(_ scene: Scene, pointer: CGPoint, showDot: Bool,
              atlas: Atlas, pet: Pet, scale: Double, dim: Bool = false) throws {
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        defer { CATransaction.commit() }
        let alpha = dim ? 0.15 : 1
        try character.show(scene.character, at: scene.foot, atlas: atlas, pet: pet, scale: scale, opacity: alpha)
        if let p = scene.ball {
            let layer = pet.fishLayer && scene.character.motion == .carry
            let mirror = pet.options.object == .fish && scene.foot.x < p.x
            let prop = layer ? Pose(motion:.biteFish, progress:scene.character.progress, mirrored:scene.character.mirrored)
                             : Pose(motion:.ball, progress:scene.spin, mirrored:mirror)
            try ball.show(prop, at: p,
                          atlas: atlas, pet: pet, scale: scale, opacity: scene.opacity * alpha)
        } else {
            ball.panel.hide()
        }
        if showDot && !scene.dragging {
            laser?.place(at: CGPoint(x: pointer.x - 12, y: pointer.y - 12), offset: CGPoint(x: 12, y: 12))
        } else {
            laser?.hide()
        }
    }

    var visibility: (character: Bool, yarn: Bool, dot: Bool) {
        (character.panel.isVisible, ball.panel.isVisible, laser?.isVisible == true)
    }

    var dotOpacity: Float? { laser?.sprite.opacity }
    var petOpacity: Float { character.panel.sprite.opacity }
    var characterID: Int { character.lastID }

    var dotCentre: CGPoint? {
        guard let laser, laser.isVisible, let view = laser.contentView else { return nil }
        return laser.convertPoint(toScreen: view.convert(laser.sprite.position, to: nil))
    }

    func hide() {
        laser?.hide()
        ball.panel.hide()
        character.panel.hide()
    }
}
