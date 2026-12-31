import Foundation

// AppKit points relative to the feet, positive Y up. Use the union of the
// trimmed resting frames so breathing or mirroring cannot move the target.
extension Atlas {
    func restingBounds(for pet: Pet) -> CGRect {
        var bounds = CGRect.null
        for motion in [Motion.idle, .sit, .lieDown, .sleep] {
            for id in pet.sequence(motion) {
                let f = frames[id]
                let radius = Double(max(abs(f.x), abs(f.x + f.width))) / scale
                let rect = CGRect(x: -radius, y: -Double(f.y + f.height) / scale,
                                  width: 2 * radius, height: Double(f.height) / scale)
                bounds = bounds.union(rect)
            }
        }
        return bounds
    }
}

struct ReadingSpace {
    static let dwell = 0.30
    private var anchor: CGPoint?
    private var since = 0.0
    private(set) var spot: CGPoint?
    private(set) var crowded = false

    static func line(at p: CGPoint) -> CGRect {
        CGRect(x: p.x - 84, y: p.y - 18, width: 168, height: 36)
    }

    mutating func destination(at point: CGPoint, time: Double, home: CGPoint,
                              area: CGRect, body: CGRect, immediate: Bool = false) -> CGPoint? {
        let moved = anchor.map { hypot(point.x - $0.x, point.y - $0.y) } ?? .infinity
        let line = Self.line(at: point)
        if let spot, moved < 78,
           !line.intersects(body.offsetBy(dx: spot.x, dy: spot.y)) { return spot }
        if spot != nil || moved > 7 {
            spot = nil
            crowded = false
            since = time
            anchor = point
        }
        guard immediate || time - since >= Self.dwell else { return nil }
        guard line.intersects(body.offsetBy(dx: home.x, dy: home.y)) else {
            crowded = false
            return nil
        }
        let candidates = [
            CGPoint(x: home.x, y: line.maxY - body.minY + 12),
            CGPoint(x: home.x, y: line.minY - body.maxY - 12),
            CGPoint(x: line.maxX - body.minX + 12, y: home.y),
            CGPoint(x: line.minX - body.maxX - 12, y: home.y)
        ]
        var shortest = Double.infinity
        for var p in candidates {
            p.x = min(max(p.x, area.minX - body.minX), area.maxX - body.maxX)
            p.y = min(max(p.y, area.minY - body.minY), area.maxY - body.maxY)
            let box = body.offsetBy(dx: p.x, dy: p.y)
            let distance = hypot(p.x - home.x, p.y - home.y)
            if distance < shortest && area.contains(box) && !line.intersects(box) {
                shortest = distance
                spot = p
            }
        }
        crowded = spot == nil
        if spot != nil { anchor = point }
        return spot
    }
}

// Never persisted. A second tap cancels the timer. Repeated key-downs are
// ignored. A lost key-up cannot leave the desktop permanently empty.
struct HideGesture {
    static let duration = 10.0
    private var down: Double?
    private(set) var deadline: Double?
    var hidden: Bool { deadline != nil }

    mutating func press(at now: Double) {
        guard down == nil else { return }
        down = now
        deadline = hidden ? nil : now + 60
    }
    mutating func release(at now: Double) {
        guard let start = down else { return }
        down = nil
        if hidden { deadline = now - start < 0.35 ? now + Self.duration : nil }
    }
    mutating func toggle(at now: Double) {
        down = nil
        deadline = hidden ? nil : now + Self.duration
    }
    mutating func expire(at now: Double) {
        if let deadline, now >= deadline { self = HideGesture() }
    }
}
