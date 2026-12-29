import AppKit

// All rectangles below are in AppKit screen points. Retain geometry and
// ownership only, never window names or images.
struct DesktopWindow: Equatable {
    let id: CGWindowID
    let frame: CGRect
    let excluded: Bool

    static func appKitRect(_ raw:CGRect, primaryTop:Double) -> CGRect {
        CGRect(x:raw.minX,y:primaryTop-raw.maxY,width:raw.width,height:raw.height)
    }
}

enum WindowRoute: Equatable {
    case normal, hide, outside(DesktopWindow)

    static func choose(at point:CGPoint, display:CGRect, windows:[DesktopWindow], hideFull:Bool) -> Self {
        guard let front=windows.first(where: { $0.frame.contains(point) }) else { return .normal }
        // Do not treat a zoomed window that leaves room for the menu bar as full screen.
        if hideFull && front.frame.contains(display.insetBy(dx:1,dy:1)) { return .hide }
        return front.excluded ? .outside(front) : .normal
    }
}

struct WindowRules {
    private(set) var windows=[DesktopWindow]()
    private var expires = 0.0
    mutating func invalidate() { expires=0 }

    mutating func route(at point:CGPoint, display:CGRect, settings:Settings, time:Double) -> WindowRoute {
        guard settings.hideFullScreen || !settings.excluded.isEmpty else { return .normal }
        if time >= expires {
            expires=time+(settings.excluded.isEmpty ? 0.45 : 0.18)
            let list=CGWindowListCopyWindowInfo([.optionOnScreenOnly,.excludeDesktopElements],
                                                 kCGNullWindowID) as? [[String:Any]] ?? []
            let top=NSScreen.screens.first?.frame.maxY ?? display.maxY
            var excludedPIDs=Set<pid_t>()
            if !settings.excluded.isEmpty {
                for app in NSWorkspace.shared.runningApplications {
                    if let id=app.bundleIdentifier, settings.excluded[id] != nil {
                        excludedPIDs.insert(app.processIdentifier)
                    }
                }
            }
            windows=list.compactMap { item in
                guard item[kCGWindowLayer as String] as? Int == 0,
                      (item[kCGWindowAlpha as String] as? Double ?? 1)>0.01,
                      let pid=item[kCGWindowOwnerPID as String] as? pid_t,
                      pid != ProcessInfo.processInfo.processIdentifier,
                      let number=item[kCGWindowNumber as String] as? CGWindowID,
                      let bounds=item[kCGWindowBounds as String] as? [String:Any],
                      let rect=CGRect(dictionaryRepresentation:bounds as CFDictionary),
                      rect.width>1, rect.height>1 else { return nil }
                return DesktopWindow(id:number,frame:DesktopWindow.appKitRect(rect,primaryTop:top),
                                     excluded:excludedPIDs.contains(pid))
            }
        }
        return .choose(at:point,display:display,windows:windows,hideFull:settings.hideFullScreen)
    }
}

// AppKit y increases upward. At high pointer speed the first sample inside
// the window can be much closer to the opposite edge than the entry edge.
enum EntryEdge: CaseIterable {
    case left, right, top, bottom

    static func crossing(_ r:CGRect, from old:CGPoint?, to p:CGPoint) -> (EntryEdge, CGPoint) {
        func distances(_ q:CGPoint) -> [(EntryEdge,Double)] {
            [(.left,q.x-r.minX),(.right,r.maxX-q.x),(.top,r.maxY-q.y),(.bottom,q.y-r.minY)]
        }
        let here=distances(p)
        if let old {
            var fraction = -1.0, edge=EntryEdge.left
            // On a diagonal both axes can start outside. Take the last crossing.
            for ((side,a),(_,b)) in zip(distances(old),here) where a<0 && b>=0 {
                let u = -a/(b-a)
                if u>fraction { fraction=u; edge=side }
            }
            if fraction>=0 {
                return (edge,CGPoint(x:old.x+(p.x-old.x)*fraction,y:old.y+(p.y-old.y)*fraction))
            }
        }
        return (here.min { $0.1 < $1.1 }!.0,p)
    }

    var horizontal: Bool { self == .top || self == .bottom }
    var probe: Motion { self == .top ? .barrierTop : self == .bottom ? .barrierBottom : .barrier }
    var call: Motion {
        switch self {
        case .top: return .meowTop
        case .bottom: return .meowBottom
        case .left: return .meowRight
        case .right: return .meow
        }
    }
    var puzzled: Motion {
        switch self {
        case .top: return .puzzledTop
        case .bottom: return .puzzledBottom
        case .left: return .puzzledRight
        case .right: return .puzzled
        }
    }
    var turn: Motion { self == .top ? .turnAwayTop : self == .bottom ? .turnAwayBottom : .turnAway }
}

struct WindowVisit {
    let window: DesktopWindow
    let edge: EntryEdge
    let start: Double
    let origin, bed: CGPoint
    let scale: Double
    let zone: CGRect
    let walkTime: Double
    private let goesLeft: Bool
    private let directional: Bool
    private static let probeTime=1.54, callTime=0.68, walkStart=4.89

    init?(window:DesktopWindow, point:CGPoint, visible:CGRect, obstacles:[CGRect],
          scale s:Double, time:Double, choice:Double, previous:CGPoint?=nil, directional:Bool=true) {
        let r=window.frame.intersection(visible)
        // The lower speech bubble reaches 81 pt to the side on the stock cats.
        let left=visible.minX+82*s, right=visible.maxX-82*s
        let bottom=visible.minY+24*s, top=visible.maxY-105*s
        guard left<right, bottom<top, !r.isNull else { return nil }
        let (entry,hit)=EntryEdge.crossing(window.frame,from:previous,to:point)
        let y=min(top,max(bottom,hit.y-34*s))
        let x=min(right,max(left,hit.x))
        // Favour the actual entry edge. If that edge is flush with a screen
        // boundary, use the nearest strip where the entire pet fits.
        let candidates:[(EntryEdge,CGPoint,Double)] = [
            (.left,CGPoint(x:r.minX-68*s,y:y),abs(hit.x-r.minX)),
            (.right,CGPoint(x:r.maxX+68*s,y:y),abs(hit.x-r.maxX)),
            (.top,CGPoint(x:x,y:r.maxY+21*s),abs(hit.y-r.maxY)),
            (.bottom,CGPoint(x:x,y:r.minY-95*s),abs(hit.y-r.minY))
        ]
        for (side,from,_) in candidates.sorted(by:{ ($0.0==entry ? -1:$0.2) < ($1.0==entry ? -1:$1.2) }) {
            guard from.x>=left, from.x<=right, from.y>=bottom, from.y<=top else { continue }
            var headsLeft=side == .left || side == .top
            let distance=(96+40*choice)*s
            if side.horizontal && (headsLeft ? from.x-left : right-from.x)<distance {
                headsLeft=from.x-left > right-from.x
            }
            let slope:Double=side == .top ? 0.27 : side == .bottom ? -0.27 : (choice-0.5)*0.8
            for factor in [1.0,0.65,0.35,0.0] {
                let dx=(headsLeft ? -1.0:1.0)*distance*factor
                let destX=min(right,max(left,from.x+dx))
                let travel=abs(destX-from.x)
                if factor>0 && travel<24*s { continue }
                let dest=CGPoint(x:destX,y:min(top,max(bottom,from.y+travel*slope)))
                let box=CGRect(x:min(from.x,dest.x)-67*s,y:min(from.y,dest.y)-20*s,
                               width:travel+134*s,height:abs(dest.y-from.y)+114*s)
                guard !obstacles.contains(where: { $0.intersects(box) }) else { continue }
                self.window=window; self.directional=directional
                start=time; origin=from; bed=dest; edge=side; goesLeft=headsLeft
                scale=s; zone=box; walkTime=travel/(45*s)
                return
            }
        }
        return nil
    }

    func scene(at time:Double, pet:Pet, englishCalls:Bool = false) -> Scene {
        let t=max(0,time-start)
        let callsEnd=Self.probeTime+2*Self.callTime
        let walk=t-(directional ? Self.walkStart : callsEnd), settle=walk-walkTime
        var foot=origin
        let motion:Motion, progress:Double, mirror:Bool
        var delay:Double?
        if t<Self.probeTime {
            motion=directional ? edge.probe : .barrier
            progress=t/Self.probeTime
            mirror=edge.horizontal && directional ? false : pet.flip(edge != .left)
            if directional {
                // Reach to the border, then step back so the speech bubble fits.
                let lean=min(1,max(0,min(t/0.22,(1.29-t)/0.24)))
                let u=lean*lean*(3-2*lean)
                if edge == .bottom { foot.y += 11*scale*u }
                if edge == .left { foot.x += 10*scale*u }
                if edge == .right { foot.x -= 10*scale*u }
            }
        } else if t<callsEnd {
            let original = directional ? edge.call : (edge == .left && pet.has("meowRight") ? .meowRight : .meow)
            motion = pet.call(original, english:englishCalls)
            progress=((t-Self.probeTime)/Self.callTime).truncatingRemainder(dividingBy:1)
            mirror=false
        } else if directional && t<4.03 {
            motion=edge.puzzled; progress=(t-callsEnd)/(4.03-callsEnd); mirror=false
        } else if walk<0 {
            motion=edge.turn; progress=(t-4.03)/(Self.walkStart-4.03)
            mirror=goesLeft != (edge == .top)
        } else if settle<0 {
            let phase=walk/walkTime, ramp=0.115
            let distance:Double
            if phase<ramp { distance=phase*phase/(2*ramp) }
            else if phase>1-ramp { distance=1-ramp-(1-phase)*(1-phase)/(2*ramp) }
            else { distance=phase-ramp/2 }
            let u=distance/(1-ramp)
            foot=CGPoint(x:origin.x+(bed.x-origin.x)*u,y:origin.y+(bed.y-origin.y)*u)
            motion=directional ? .walkAway : .walk
            progress=(0.23+abs(foot.x-origin.x)/(35*scale)).truncatingRemainder(dividingBy:1)
            mirror=pet.flip(goesLeft)
        } else {
            foot=bed
            if settle<1.38 {
                mirror=pet.flip(goesLeft)
                motion=directional ? .settleAway : .lieDown; progress=settle/1.38; delay=0.05
            } else {
                let right=directional && !goesLeft && pet.has("sleepRight")
                motion=right ? .sleepRight : .sleep
                mirror = !right && pet.flip(goesLeft)
                progress=settle<8.58 ? ((settle-1.38)/3.6).truncatingRemainder(dividingBy:1) : 0
                delay=settle<8.58 ? 0.1 : 0.55
            }
        }
        return Scene(character:Pose(motion:motion,progress:progress,mirrored:mirror),
                     foot:foot,ball:nil,spin:0,opacity:1,dragging:false,delay:delay)
    }
}
