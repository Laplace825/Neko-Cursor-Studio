import Foundation

// Deterministic checks for the same state machine that drives the AppKit display link.
@main
struct BehaviorTest {
    static func main() throws {
        let url = URL(fileURLWithPath:"assets/template/Art/profiles.json")
        let profiles = try JSONDecoder().decode([String:Options.Profile].self,from:Data(contentsOf:url))
        func actor(_ mood:Options.Personality, _ mode:Options.Drag = .follow, _ prop:Options.Prop? = nil) throws -> Companion {
            var o = Options(personality:mood, prop:prop, facing:.left, drag:mode, anchor:0.82, height:128)
            try o.resolve(profiles, path:"test")
            let clips=Dictionary(uniqueKeysWithValues:Motion.allCases.map{ ($0.rawValue,[0]) })
            return Companion(pet:Pet(title:"Test",options:o,clips:clips))
        }
        let screen = CGRect(x:0,y:0,width:1200,height:900)
        func frame(_ c:inout Companion,_ t:Double,_ x:Double = 600,_ down:Bool = false) -> Scene {
            c.step(pointer:CGPoint(x:x,y:400),left:down,screen:screen,scale:1,time:t)
        }
        let original=try actor(.classic,.carry,.tennis).pet
        try checkAvoidance(actor(.classic).pet)
        var tracked=Pet(title:"Grip",options:original.options,clips:["idle":[0],"walk":[1],"stretch":[2]])
        precondition(tracked.sequence(.push) == [2] && tracked.sequence(.carry) == [1])
        precondition(!tracked.boundaryReady && !tracked.supports(.lively) && !tracked.supports(.lazy))
        precondition(!tracked.supports(.shy) && !tracked.supportsDrag && original.boundaryReady)
        let wave=PetAnimation(id:"wave",title:"Wave",duration:1.5,trigger:.doubleClick)
        tracked.animations=[wave]
        tracked.clips[wave.key]=[1,2]
        var guest=Companion(pet:tracked)
        _=frame(&guest,0)
        guest.press(.pawLeft,at:CGPoint(x:600,y:400),time:1,clicks:2)
        precondition(frame(&guest,1.2).character.customKey==wave.key)
        precondition(frame(&guest,3).character.customKey==nil)
        tracked.contacts=["carry":[[26,25],[18,40]]]
        let low=tracked.propOffset(0), high=tracked.propOffset(0.5)
        precondition(low.x-high.x > 7.9 && high.y-low.y > 14.9)
        var base=try actor(.classic), close=try actor(.clingy), lively=try actor(.lively)
        let home=frame(&base,1)
        precondition(frame(&close,1).foot.x < home.foot.x)
        _=frame(&lively,1)
        let jump=frame(&lively,1.02,400), chase=frame(&base,1.02,400)
        precondition(chase.character.motion == .run && jump.character.motion == .pounce)
        precondition(frame(&lively,1.17,400).foot.x < jump.foot.x)
        var aloof=try actor(.aloof)
        let start=frame(&aloof,1)
        precondition(frame(&aloof,2,300).foot == start.foot)
        precondition(frame(&aloof,2.4,300).character.motion == .glance)
        precondition(frame(&aloof,2.8,300).character.motion == .walk)
        var lazy=try actor(.lazy)
        _=frame(&lazy,1)
        precondition(frame(&lazy,3.1).character.motion == .sleep)
        precondition(frame(&lazy,11).delay == 0)
        precondition(frame(&lazy,12,200).character.motion == .wake)
        var shy=try actor(.shy)
        let before=frame(&shy,1)
        precondition(frame(&shy,1.02,639).character.motion == .startle)
        precondition(frame(&shy,1.36,639).foot.x > before.foot.x+40)
        shy.press(.pawLeft, at:CGPoint(x:639,y:400), time:1.37)
        precondition(frame(&shy,1.39,639,true).character.motion == .pawLeft)
        for (mood,motion) in [(Options.Personality.classic,Motion.watch),(.clingy,.nuzzle)] {
            var c=try actor(mood)
            _=frame(&c,1)
            var reactions=[Motion]()
            for i in 1...80 { reactions.append(frame(&c,1+Double(i)/60,350).character.motion) }
            precondition(reactions.contains(motion))
        }
        var tired=try actor(.lazy)
        var old=frame(&tired,0)
        var naps=0
        for i in 1...60 {
            let f=frame(&tired,Double(i)/60,100)
            if i<50 { precondition(hypot(f.foot.x-old.foot.x,f.foot.y-old.foot.y) <= 175.0/60+0.01) }
            old=f
        }
        let resting=frame(&tired,1.2,100)
        precondition(resting.character.motion == .lieDown)
        precondition(frame(&tired,3,100).foot == resting.foot)
        // Keep moving, with no idle interval. Travel, not event count, triggers a nap.
        tired=try actor(.lazy)
        _=frame(&tired,0)
        var napFoot=CGPoint.zero
        for i in 1...850 {
            let x=600+450*cos(Double(i)/67)
            let f=frame(&tired,Double(i)/60,x)
            if f.character.motion == .sleep {
                if naps==0 { napFoot=f.foot }
                precondition(f.foot == napFoot)
                naps+=1
            }
        }
        precondition(naps>100)
        precondition(frame(&tired,14.2,1100).character.motion != .sleep)
        for (mode,prop) in [(Options.Drag.carry,Options.Prop.tennis),(.carry,.fish),(.pull,.fish),(.pull,.file),
                            (.pull,.none),(.push,.seed),(.yarn,.yarn),(.follow,.none)] {
            var c=try actor(.classic,mode,prop)
            _=frame(&c,1)
            _=frame(&c,1.01,600,true)
            let f=frame(&c,1.04,670,true)
            precondition(f.dragging && (f.ball != nil) == (prop != .none))
            if mode == .pull { precondition(f.foot.x > 670) }
            if mode == .carry {
                precondition(f.foot.x > 670 && f.character.motion == .carry && !f.character.mirrored)
                if prop == .fish { precondition(f.ball == f.foot) }
                let reversed=frame(&c,1.06,650,true)
                precondition(reversed.foot.x < 650 && reversed.character.mirrored)
                precondition(frame(&c,1.07,3,true).foot.x > 3)
            }
            if mode == .push || mode == .yarn {
                precondition(f.foot.x < 670 && f.character.motion == .push && f.character.mirrored)
            }
            if mode == .follow {
                precondition([Motion.walk,.run].contains(f.character.motion))
                for i in 1...90 {
                    let held=frame(&c,1.04+Double(i)/15,670,true)
                    precondition([Motion.walk,.run,.idle].contains(held.character.motion) && held.ball == nil)
                }
                precondition(frame(&c,7.1,670,true).character.motion == .idle)
                _=frame(&c,7.2,670)
                continue
            }
            _=frame(&c,1.08,710,true)
            let released=frame(&c,1.12,710)
            precondition((released.ball != nil) == (mode == .push || mode == .yarn))
            if let centre=released.ball {precondition(centre.x > 710)}
            precondition(frame(&c,2.1,710).ball == nil)
            precondition(frame(&c,19,710).delay == 0)
        }
        print("PASS · six personality reactions, nap and recovery, grip, drag modes, momentum, wake and deep sleep")
    }

    static func checkAvoidance(_ pet: Pet) {
        let screen = CGRect(x: -1280, y: 60, width: 1280, height: 800)
        let body = CGRect(x: -54, y: -14, width: 108, height: 96)
        let point = CGPoint(x: -580, y: 450)
        for scale in [0.55, 0.78, 1.16] {
            for p in [point, CGPoint(x: -1280, y: 60), CGPoint(x: -1, y: 859),
                      CGPoint(x: -1279, y: 859), CGPoint(x: -1, y: 61)] {
                var c = Companion(pet: pet, bounds: body)
                func sample(_ t: Double, _ at: CGPoint, _ left: Bool = false) -> Scene {
                    c.step(pointer: at, left: left, screen: screen, scale: scale, time: t)
                }
                let box = body.applying(CGAffineTransform(scaleX: scale, y: scale))
                for i in 0...120 { _ = sample(Double(i)/60, p) }
                let rest = sample(2.1,p)
                let bounds = box.offsetBy(dx: rest.foot.x, dy: rest.foot.y)
                precondition(screen.contains(bounds) && !ReadingSpace.line(at:p).intersects(bounds))
                let nudge = CGPoint(x:p.x + (p.x < -640 ? 3 : -3), y:p.y)
                precondition(sample(2.2,nudge).foot == rest.foot)
                precondition(sample(20,nudge).delay == 0)
                _ = sample(21,p,true)
                precondition(sample(21.1,nudge,true).dragging)
            }
        }
        var reading=ReadingSpace()
        func aim(_ t:Double, _ p:CGPoint, _ area:CGRect) -> CGPoint? {
            reading.destination(at:p,time:t,home:p,area:area,body:body)
        }
        precondition(aim(0,point,screen) == nil && aim(0.29,point,screen) == nil)
        precondition(aim(0.31,point,screen) != nil)
        let far = CGPoint(x:point.x+110,y:point.y)
        precondition(aim(0.4,far,screen) == nil)
        precondition(aim(0.8,far,CGRect(origin:far,size:CGSize(width:80,height:80))) == nil && reading.crowded)
        var hide = HideGesture()
        hide.press(at:0); hide.press(at:0.05); hide.release(at:0.1)
        precondition(hide.deadline == 10.1)
        hide.expire(at:10); precondition(hide.hidden)
        hide.expire(at:10.1); precondition(!hide.hidden)
        hide.press(at:11); hide.release(at:12); precondition(!hide.hidden)
        hide.toggle(at:13); hide.press(at:14); hide.release(at:14.1); precondition(!hide.hidden)
        hide.press(at:15); hide.expire(at:76); precondition(!hide.hidden)
        print("PASS · clearance, corners, jitter, sleep, drag, timed hide, hold and missed release")
    }
}
