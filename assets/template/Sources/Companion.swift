import Foundation

// Coordinates stay in AppKit screen points. The model's yaw is clockwise from
// the front of the character (facing the bottom of the display at yaw zero).
struct Scene {
    var character: Pose
    var foot: CGPoint
    var ball: CGPoint?
    var spin: Double
    var opacity: Double
    var dragging: Bool
    // nil uses display sync. A positive value schedules one timer. Zero stops playback.
    var delay: TimeInterval?
}

private func bounded(_ value: Double, _ low: Double, _ high: Double) -> Double {
    min(max(value, low), high)
}

private func cycle(_ value: Double) -> Double { value - floor(value) }

private struct StrokeDetector {
    var direction = 0.0
    var distance = 0.0
    var lastTurn = -Double.infinity
    var strokes = 0
    var fastStrokes = 0
    var cooldown = 0.0

    mutating func moved(_ dx: Double, at t: Double) -> Motion? {
        guard t >= cooldown, abs(dx) > 0.4 else { return nil }
        if t - lastTurn > 0.42 {
            strokes = 0
            fastStrokes = 0
            lastTurn = t
            direction = dx
            distance = 0
        }
        if direction * dx >= 0 {
            distance += abs(dx)
            return nil
        }
        let duration = t - lastTurn
        if distance >= 12 && duration < 0.42 {
            strokes += 1
            fastStrokes = distance > 50 && duration < 0.20 ? fastStrokes + 1 : 0
        } else if distance > 4 {
            strokes = 0
            fastStrokes = 0
        }
        direction = dx
        distance = abs(dx)
        lastTurn = t
        guard strokes >= 4 else { return nil }
        let motion: Motion = fastStrokes >= 3 ? .spinFall : .joy
        cooldown = t + 3
        return motion
    }
}

private struct RollingProp {
    var position: CGPoint
    var velocity = CGPoint.zero
    var spin = 0.0
    var released: Double?

    mutating func update(target: CGPoint, dt: Double, scale: Double, screen: CGRect) {
        let previous = position
        if released == nil {
            position = target
            let k = 1 - exp(-dt / 0.052)
            velocity.x += ((target.x - previous.x) / dt - velocity.x) * k
            velocity.y += ((target.y - previous.y) / dt - velocity.y) * k
            let factor = min(1, 1100 * scale / max(1, hypot(velocity.x, velocity.y)))
            velocity.x *= factor
            velocity.y *= factor
        } else {
            let decay = exp(-4.1 * dt)
            velocity.x *= decay
            velocity.y *= decay
            position.x += velocity.x * dt
            position.y += velocity.y * dt
            let box = screen.insetBy(dx: 19 * scale, dy: 19 * scale)
            if position.x < box.minX || position.x > box.maxX {
                position.x = bounded(position.x, box.minX, box.maxX)
                velocity.x *= -0.62
            }
            if position.y < box.minY || position.y > box.maxY {
                position.y = bounded(position.y, box.minY, box.maxY)
                velocity.y *= -0.62
            }
        }
        let dx = position.x - previous.x, dy = position.y - previous.y
        let sign = abs(dx) > abs(dy) ? dx : dy
        spin = cycle(spin + copysign(hypot(dx, dy), sign) / (34 * .pi * scale))
    }
}

struct Companion {
    let pet: Pet

    private var reading = ReadingSpace()
    private let bounds: CGRect?
    private var restoreClear: Bool
    var noRoom: Bool { reading.crowded }

    init(pet: Pet, bounds: CGRect? = nil, restoreClear: Bool = false) {
        self.pet = pet
        self.bounds = bounds
        self.restoreClear = restoreClear
    }

    private struct Action {
        let motion: Motion
        let start, duration: Double
        var customKey: String?
    }

    private var action: Action?
    private var strokes = StrokeDetector()
    private var rolling: RollingProp?
    // Reactions run on the display clock. Clicks and drags always take priority.
    private struct Reaction {
        let motion: Motion
        let start, duration, side: Double
        let origin: CGPoint
    }
    private var reaction: Reaction?
    private var readyAt = -Double.infinity
    private var travel = 0.0
    private var napAfter = 920.0

    private mutating func react(_ motion: Motion, at t: Double, side: Double) {
        let duration: Double
        switch motion {
        case .watch: duration = 0.78
        case .pounce: duration = 0.56
        case .glance: duration = 0.72
        case .nuzzle: duration = 1.12
        case .startle: duration = 0.82
        case .sleep: duration = 4
        default: return
        }
        reaction = Reaction(motion:motion,start:t,duration:duration,side:side,origin:foot)
        readyAt = t + duration + (motion == .watch ? 2.4 : 1)
        travel = 0
    }

    private var previous: CGPoint?
    private var pressed: CGPoint?
    private var foot = CGPoint.zero
    private var lastStep = 0.0
    private var lastMove = 0.0
    private var yaw = -Double.pi / 4
    private var phase = 0.0
    private var restSide = 1.0
    private var pullStart = 0.0
    private(set) var dragging = false

    mutating func perform(_ animation: PetAnimation, at time: Double) {
        guard !dragging, pet.has(animation.key) else { return }
        reaction=nil
        travel=0
        action=Action(motion:.custom,start:time,duration:animation.duration,customKey:animation.key)
        lastMove=time
    }

    mutating func press(_ input: Motion, at point: CGPoint, time: Double, clicks: Int = 1) {
        // Preserve the down point even for a double click. Selecting text
        // and dragging should immediately take precedence over the laugh.
        if input == .pawLeft { pressed = point }
        guard !dragging else { return }
        reaction = nil
        travel = 0
        let motion: Motion = input == .pawLeft && clicks >= 2 ? .joy : input
        let trigger: PetAnimation.Trigger?
        switch motion {
        case .pawLeft: trigger = .click
        case .pawRight: trigger = .rightClick
        case .joy where input == .pawLeft: trigger = .doubleClick
        default: trigger = nil
        }
        if let trigger, let animation=pet.animations?.first(where:{ $0.trigger==trigger }) {
            perform(animation,at:time)
            return
        }
        if let current = action, time < current.start + current.duration {
            if motion == .roll || (motion == .joy && current.motion == .joy) { return }
        }
        let duration: Double
        switch motion {
        case .roll: duration = 0.64
        case .pawBoth: duration = 0.52
        case .spinFall: duration = 2.5
        case .joy: duration = 2.6
        case .wake: duration = pet.options.personality == .lazy ? 0.85 : 0.44
        default: duration = 0.42
        }
        action = Action(motion: motion, start: time, duration: duration)
        lastMove = time
    }

    mutating func release(at t: Double) {
        pressed = nil
        if dragging {
            dragging = false
            rolling?.released = t
            lastMove = t
        }
    }

    mutating func step(pointer p: CGPoint, left: Bool, screen: CGRect,
                       scale s: Double, time t: Double, visible: CGRect? = nil) -> Scene {
        let o = pet.options
        let temperament = o.personality ?? .classic
        let speed = o.speed ?? 1, space = o.followDistance ?? 43, sleep = o.sleepAfter ?? 4.4
        let dt = bounded(t - lastStep, 0.001, 0.08)
        lastStep = t
        if previous == nil {
            lastMove = t
            restSide = p.x > screen.maxX - 100 * s ? -1 : 1
            yaw = -restSide * .pi / 4
            foot = CGPoint(x: bounded(p.x + restSide * space*s, screen.minX + 39*s, screen.maxX - 39*s),
                           y: bounded(p.y + 6*s, screen.minY + 21*s, screen.maxY - 90*s))
        }
        if !left {
            release(at: t)
        } else if let start = pressed {
            if !dragging && hypot(p.x - start.x, p.y - start.y) >= 3 {
                dragging = true
                action = nil
                pullStart = t
                if o.behavior != .follow && abs(p.x - start.x) >= 2 {
                    restSide = (p.x > start.x ? 1 : -1) * (o.behavior == .push ? -1 : 1)
                }
                rolling = o.behavior == .push ? RollingProp(position: p) : nil
                reaction = nil
                travel = 0
            }
        } else {
            pressed = p
        }
        if let a = action, t - a.start >= a.duration {
            action = nil
            lastMove = max(lastMove, a.start + a.duration)
        }
        let dx = p.x - (previous ?? p).x
        let dy = p.y - (previous ?? p).y
        previous = p
        let movement = hypot(dx,dy)/s
        if let r = reaction, left || t >= r.start+r.duration ||
            (movement > 3 && (r.motion == .watch || r.motion == .nuzzle)) {
            if r.motion == .sleep { lastMove = max(lastMove, min(t, r.start+r.duration)) }
            reaction = nil
        }
        if movement > 0 {
            let quietBeforeMove = t-lastMove
            if !left && action == nil && reaction == nil {
                if quietBeforeMove >= sleep && (temperament == .lazy || movement < 25) {
                    travel = 0
                    press(.wake, at:p, time:t)
                } else if t >= readyAt {
                    let side = foot.x > p.x ? 1.0 : -1.0
                    let distance = hypot(foot.x-p.x,foot.y+24*s-p.y)
                    let approaching = distance < hypot(foot.x-p.x+dx,foot.y+24*s-p.y+dy)
                    switch temperament {
                    case .lively where movement > 16 && hypot(foot.x-p.x,foot.y-p.y) > 48*s:
                        react(.pounce, at:t, side:side)
                    case .aloof where quietBeforeMove > 0.7:
                        react(.glance, at:t, side:side)
                    case .shy where distance < 56*s && movement > 9 && approaching:
                        react(.startle, at:t, side:side)
                    default: break
                    }
                }
            }
            if !left && action == nil && reaction == nil, let gesture = strokes.moved(dx, at:t) {
                press(gesture, at:p, time:t)
            }
            lastMove = t
        }
        let quiet = t - lastMove
        if dragging { reading = ReadingSpace() }
        if dragging && o.behavior != .follow {
            // Push from behind. For a pull or a bite, back up in front of the object.
            let motion = pet.dragMotion
            let interval = motion == .carry ? 1.27 : motion == .push ? 0.78 : 1.2
            let progress = cycle((t-pullStart)*speed/interval)
            let offset = pet.propOffset(progress)
            // Keep the pivot steady as the muzzle rises, so paws stay on the floor.
            let reach = motion == .push ? offset.x : o.reach
            let lift = motion == .push ? offset.y : o.lift
            let margin = (reach+52)*s
            if p.x > screen.maxX - margin { restSide = -1 }
            else if p.x < screen.minX + margin { restSide = 1 }
            else if abs(dx) > 2*s {
                restSide = (dx > 0 ? 1 : -1) * (o.behavior == .push ? -1 : 1)
            }
            foot.x = p.x + restSide * reach*s
            foot.y = bounded(p.y - lift*s, screen.minY+5*s, screen.maxY-85*s)
            yaw = -restSide * 1.18
            let pose = Pose(motion:motion, progress:progress, mirrored:pet.flip(restSide > 0))
            let centre = CGPoint(x:foot.x-restSide*offset.x*s, y:foot.y+offset.y*s)
            rolling?.update(target:centre, dt:dt, scale:s, screen:screen)
            return Scene(character:pose, foot:foot, ball:o.object == .none ? nil : centre,
                         spin:rolling?.spin ?? 0, opacity:1, dragging:true, delay:quiet > 0.5 ? 0.10 : nil)
        }
        let ax = p.x - foot.x, ay = p.y - foot.y
        let distance = hypot(ax,ay)
        if p.x > screen.maxX - 104 * s { restSide = -1 }
        else if p.x < screen.minX + 104 * s { restSide = 1 }
        else if quiet < 0.32 && abs(ax) > 7 * s { restSide = ax > 0 ? -1 : 1 }

        let turningHome = quiet > 0.36 && action == nil
        let homeYaw = -restSide * .pi / 4
        let targetYaw = turningHome ? homeYaw : (distance > 4 * s ? atan2(ax, -ay / 0.48) : yaw)
        let delta = (targetYaw - yaw).remainder(dividingBy: 2 * .pi)
        yaw = (yaw + bounded(delta, -15 * dt, 15 * dt)).remainder(dividingBy: 2 * .pi)

        // Leave space for the pointer when the character turns around to settle.
        let gap = (space * 38/43) * s
        let tx = turningHome ? p.x + restSide * space * s : p.x - sin(yaw) * gap
        let ty = turningHome ? p.y + 5 * s : p.y + cos(yaw) * gap * 0.48
        let inset = 54.0 * s
        var target = CGPoint(x: bounded(tx, screen.minX + inset, screen.maxX - inset),
                             y: bounded(ty, screen.minY + 21*s, screen.maxY - 90*s))
        var parked = false
        if let bounds, !dragging {
            let body = bounds.applying(CGAffineTransform(scaleX: s, y: s))
            let home = CGPoint(x: bounded(p.x + restSide * space * s, screen.minX + inset, screen.maxX - inset),
                               y: bounded(p.y + 5 * s, screen.minY + 21*s, screen.maxY - 90*s))
            if let safe = reading.destination(at: p, time: t, home: home, area: visible ?? screen,
                                              body: body, immediate: restoreClear) {
                target = safe
                parked = true
                if restoreClear { foot = safe }
            }
        }
        restoreClear = false
        let remaining = hypot(target.x - foot.x, target.y - foot.y) / s
        let before = foot
        if let r = reaction, r.motion != .pounce {
            if r.motion == .startle {
                let u = bounded(((t-r.start)/r.duration-0.08)/0.48,0,1)
                foot.x = bounded(r.origin.x + r.side*65*s*u*(2-u),screen.minX+inset,screen.maxX-inset)
            }
        } else {
            var follow = remaining < 0.25 ? 1 : 1-exp(-dt*15*speed)
            if temperament == .lazy && !left {
                // Bound actual velocity, even after a very large cursor jump.
                follow = min(follow, 350*speed*dt/max(remaining,0.001))
                if (!parked && quiet >= sleep*23/44) || action?.motion == .wake { follow = 0 }
            }
            if let r = reaction, r.motion == .pounce {
                follow = 1-exp(-dt*((t-r.start < 0.09) ? 2 : 12))
            }
            foot.x += (target.x-foot.x)*follow
            foot.y += (target.y-foot.y)*follow
        }
        if action == nil && !left && reaction == nil && rolling == nil {
            if !parked && quiet < 0.35 { travel += hypot(foot.x-before.x,foot.y-before.y)/s }
            if quiet >= sleep { travel = 0 }
            if t >= readyAt {
                if temperament == .lazy && travel >= napAfter && quiet < 0.25 {
                    react(.sleep, at:t, side:restSide)
                    napAfter = napAfter == 920 ? 1380 : 920
                } else if remaining < 5 && travel > 40 && quiet >= 0.35 && quiet < min(0.78,sleep/2) {
                    if temperament == .classic && o.basicOnly != true && pet.has("watch") { react(.watch, at:t, side:restSide) }
                    if temperament == .clingy { react(.nuzzle, at:t, side:restSide) }
                }
            }
        }

        var pose = Pose(motion: .idle, progress: cycle(t / 4), yaw: yaw)
        var delay: Double?
        if let a = action {
            let directional = [.pawLeft, .pawRight, .pawBoth].contains(a.motion)
            pose = Pose(motion: a.motion, progress: (t - a.start) / a.duration,
                        yaw: yaw, mirrored: !directional && restSide < 0, customKey:a.customKey)
        } else if let r = reaction {
            let age = t-r.start
            if r.motion != .sleep {
                pose = Pose(motion:r.motion,progress:age/r.duration)
            } else if age < 0.55 {
                pose = Pose(motion:.lieDown,progress:age/0.55)
            } else if age < 3.15 {
                pose = Pose(motion:.sleep,progress:(age-0.55)/3.6)
                delay = 0.1
            } else {
                pose = Pose(motion:.wake,progress:(age-3.15)/0.85)
            }
        } else if parked && remaining > 1.25 && quiet < sleep {
            phase = cycle(phase + dt * speed / 0.72)
            pose = Pose(motion: .walk, progress: phase, yaw: yaw)
        } else if !dragging && quiet >= sleep {
            let elapsed = quiet - sleep
            let asleep = elapsed >= 7.2
            pose = Pose(motion: .sleep, progress: asleep ? 0 : cycle(elapsed / 3.6), mirrored: restSide < 0)
            delay = asleep ? 0 : 0.1
        } else if !dragging && quiet >= sleep*23/44 {
            pose = Pose(motion: .lieDown, progress: (quiet/sleep*44 - 23)/21, mirrored: restSide < 0)
            delay = 0.05
        } else if !dragging && quiet >= sleep/4 && (temperament != .lazy || remaining <= 1.25) {
            pose = Pose(motion: .sit, progress: cycle((quiet - sleep/4) / 4), mirrored: restSide < 0)
            delay = 0.125
        } else if remaining > 1.25 {
            let running = remaining > 17 && temperament != .aloof && (temperament != .lazy || remaining > 160)
            phase = cycle(phase + dt * speed / (running ? 0.44 : 0.72))
            pose = Pose(motion: running ? .run : .walk, progress: phase, yaw: yaw)
        } else if quiet > 0.8 {
            delay = 0.08
        }

        let releasedFor = rolling?.released.map { t - $0 } ?? 0
        if releasedFor >= 0.9 { rolling = nil }
        rolling?.update(target: p, dt: dt, scale: s, screen: screen)
        if rolling != nil && !dragging { delay = nil }
        let directional = [.walk,.run,.idle,.stretch,.pawLeft,.pawRight,.pawBoth].contains(pose.motion)
        pose.mirrored = pet.flip(directional ? sin(yaw) < 0 : (reaction?.side ?? restSide) > 0)
        var rendered = foot
        // Missing clips use the intact silhouette on a ballistic path. Never
        // move the real follow anchor to animate a jump.
        if pet.clips[pose.motion.rawValue] == nil {
            let u = pose.progress
            switch pose.motion {
            case .pounce, .startle:
                rendered.y += 18*s*4*u*(1-u)
            case .walk, .run, .pawLeft, .pawRight, .pawBoth, .wake:
                rendered.y += s * (pose.motion == .run ? 12 : 7) * 4*u*(1-u)
            case .joy, .spinFall, .roll:
                let phase = cycle(u * (pose.motion == .roll ? 1 : 4))
                rendered.y += s * 19 * (1-u) * 4*phase*(1-phase)
            case .sleep: rendered.y += s * (1 - cos(2 * .pi * u))
            default: break
            }
        }
        return Scene(character: pose, foot: rendered, ball: rolling?.position, spin: rolling?.spin ?? 0,
                     opacity: min(1, (0.9 - releasedFor) * 2), dragging: dragging, delay: delay)
    }
}
