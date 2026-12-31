import AppKit
import Carbon

@main struct WindowsTest {
    static func main() {
        let primary = HideBinding.standard
        precondition(primary.label == "⌃⇧⌘H" && HideBinding.read(nil) == primary)
        let custom = HideBinding(code: UInt32(kVK_ANSI_J), modifiers: UInt32(optionKey | controlKey))!
        precondition(custom.label == "⌃⌥J" && HideBinding.read(custom.saved) == custom)
        precondition(HideBinding(code:UInt32(kVK_F8), modifiers:0)?.label == "F8")
        precondition(HideBinding(code:UInt32(kVK_ANSI_J), modifiers:UInt32(shiftKey)) == nil)
        precondition(HideBinding.read(["key":kVK_ANSI_J,"modifiers":0]) == primary)
        precondition(HideBinding.read(["key":kVK_Escape,"modifiers":cmdKey]) == primary)
        precondition(HideBinding.read(["key":-1,"modifiers":-1]) == primary)
        precondition(HideBinding.read(["key":kVK_ANSI_J,"modifiers":Int.max]) == primary)
        print("PASS · shortcut labels, allowed keys, saved preferences and safe fallback")
        let screen=CGRect(x:-1200,y:0,width:1200,height:800)
        let p=CGPoint(x:-830,y:420)
        let frame=CGRect(x:-850,y:200,width:600,height:400)
        let block=DesktopWindow(id:1,frame:frame,excluded:true)
        let front=DesktopWindow(id:2,frame:frame,excluded:false)
        let full=DesktopWindow(id:3,frame:screen,excluded:false)
        func route(_ windows:[DesktopWindow]) -> WindowRoute {
            .choose(at:p,display:screen,windows:windows,hideFull:true)
        }
        precondition(DesktopWindow.appKitRect(CGRect(x:-850,y:400,width:600,height:400),primaryTop:1000)==frame)
        precondition(route([front,block]) == .normal && route([block,front]) == .outside(block))
        precondition(route([full]) == .hide && route([]) == .normal)
        precondition(WindowVisit(window:full,point:p,visible:screen,obstacles:[screen],scale:1,time:0,choice:0)==nil)
        let keys=Dictionary(uniqueKeysWithValues:Motion.allCases.map{($0.rawValue,[1])})
        let pet=Pet(title:"Cat",options:Options(facing:.left,drag:.follow,anchor:0.82,height:128),clips:keys)
        precondition(pet.directionalVisit)
        var originalOnly = pet
        originalOnly.clips = keys.filter { !$0.key.hasSuffix("En") }
        let samples:[(EntryEdge,CGPoint,CGPoint)]=[
            (.left,CGPoint(x:-940,y:400),CGPoint(x:-270,y:400)),
            (.right,CGPoint(x:-90,y:400),CGPoint(x:-830,y:400)),
            (.top,CGPoint(x:-550,y:700),CGPoint(x:-550,y:202)),
            (.bottom,CGPoint(x:-550,y:100),CGPoint(x:-550,y:596))
        ]
        for (edge,old,inside) in samples {
            for v in 0...10 {
                let visit=WindowVisit(window:block,point:inside,visible:screen,obstacles:[frame],scale:1,
                                      time:0,choice:Double(v)/10,previous:old)!
                precondition(visit.edge == edge && !visit.zone.intersects(frame) && screen.contains(visit.zone))
                func pose(_ t:Double) -> Pose { visit.scene(at:t,pet:pet).character }
                precondition(pose(0).motion == edge.probe && pose(1.83).motion == edge.call && pose(2.51).motion == edge.call)
                precondition(abs(pose(1.83).progress-pose(2.51).progress)<0.001 && !pose(1.83).mirrored)
                for t in [1.83,2.51] {
                    let english = visit.scene(at:t,pet:pet,englishCalls:true).character
                    precondition(english.motion.rawValue == edge.call.rawValue + "En")
                    precondition(!english.mirrored && english.progress == pose(t).progress)
                    precondition(visit.scene(at:t,pet:originalOnly,englishCalls:true).character.motion == edge.call)
                    precondition(visit.scene(at:t,pet:pet,englishCalls:false).character.motion == edge.call)
                }
                precondition(pose(3.5).motion == edge.puzzled && !pose(3.5).mirrored && pose(4.42).motion == edge.turn)
                let start=visit.scene(at:5,pet:pet), later=visit.scene(at:5.85,pet:pet)
                precondition(start.character.motion == .walkAway && start.character.mirrored == (later.foot.x>start.foot.x))
                precondition(pose(5+visit.walkTime).motion == .settleAway && pose(10).motion == (later.foot.x>start.foot.x ? .sleepRight : .sleep))
                precondition(!pose(10).mirrored)
                precondition(visit.scene(at:20,pet:pet).foot == visit.bed)
            }
        }
        let corner=EntryEdge.crossing(frame,from:CGPoint(x:-950,y:620),to:CGPoint(x:-800,y:300))
        precondition(corner.0 == .left && corner.1.x == frame.minX)
        let legacy=WindowVisit(window:block,point:p,visible:screen,obstacles:[frame],scale:1,
                               time:0,choice:0.5,directional:false)!
        precondition(legacy.scene(at:3.5,pet:pet).character.motion == .walk)
        print("PASS · occlusion, four entries, bilingual double meow, head tilt, turn, gait, sleep, legacy art")
    }
}
