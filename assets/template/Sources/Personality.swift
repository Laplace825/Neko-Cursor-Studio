import AppKit

// Keep the project settings intact. Runtime overrides belong to this pet
// and this app's preferences domain, never to the exported artwork.
struct PersonalityChoice: Codable {
    let mood: Options.Personality
    let custom: Options.Profile?

    func applying(to pet: Pet, profiles: [String:Options.Profile]) -> Pet {
        guard pet.supports(mood) else { return pet }
        var result=pet
        result.options.personality=mood
        result.options.customBehavior=custom != nil
        result.options.followDistance=custom?.followDistance
        result.options.speed=custom?.speed
        result.options.sleepAfter=custom?.sleepAfter
        do { try result.options.resolve(profiles,path:pet.title) }
        catch { return pet }
        return result
    }

    private static func key(_ title:String, draft:Options.Personality?) -> String {
        let prefix = draft.map { "studio.draft.\($0.rawValue)" } ?? "studio.personality"
        return prefix+"."+title
    }
    static func read(_ title:String, draft:Options.Personality? = nil) -> PersonalityChoice? {
        guard let data=UserDefaults.standard.data(forKey:key(title,draft:draft)) else { return nil }
        return try? JSONDecoder().decode(Self.self,from:data)
    }
    static func save(_ value:PersonalityChoice?, for title:String) {
        let prefs=UserDefaults.standard
        let active=key(title,draft:nil)
        if let value, let data=try? JSONEncoder().encode(value) {
            prefs.set(data,forKey:active)
            if value.custom != nil { prefs.set(data,forKey:key(title,draft:value.mood)) }
        } else {
            prefs.removeObject(forKey:active)
            for mood in Options.Personality.allCases { prefs.removeObject(forKey:key(title,draft:mood)) }
        }
    }
}

extension Options.Personality {
    func label(_ chinese:Bool) -> String {
        switch self {
        case .classic: return chinese ? "经典" : "Classic"
        case .lively: return chinese ? "活泼" : "Lively"
        case .aloof: return chinese ? "高冷" : "Aloof"
        case .lazy: return chinese ? "慵懒" : "Lazy"
        case .clingy: return chinese ? "黏人" : "Clingy"
        case .shy: return chinese ? "胆小" : "Shy"
        }
    }
}

final class PersonalityEditor: NSObject {
    private let alert=NSAlert()
    private var inputs=[NSSlider]()
    private var outputs=[NSTextField]()
    private let mood:Options.Personality
    // Store all three slider positions in integer steps.
    private let divisors=[1.0,20,10]
    private let units=[" pt","×"," s"]

    init(pet:Pet, chinese:Bool, draft:Options.Profile?) {
        let o=pet.options
        mood=o.personality ?? .classic
        super.init()
        alert.messageText=pet.title+" · "+(chinese ? "自定义性格" : "Custom personality")
        alert.informativeText=chinese ? "保留「\(mood.label(true))」的反应，调整这只宠物的跟随方式。"
                                      : "Keep \(mood.label(false)) reactions and adjust how this pet follows."
        alert.addButton(withTitle:chinese ? "完成" : "Done")
        alert.addButton(withTitle:chinese ? "取消" : "Cancel")
        let names=chinese ? ["跟随距离","移动速度","入睡时间"] : ["Distance","Speed","Sleep after"]
        let limits=[(12,110),(8,40),(10,300)]
        let values=[draft?.followDistance ?? o.followDistance ?? 43,
                    draft?.speed ?? o.speed ?? 1, draft?.sleepAfter ?? o.sleepAfter ?? 4.4]
        let view=NSView(frame:NSRect(x:0,y:0,width:320,height:108))
        for i in names.indices {
            let y=CGFloat(78-36*i)
            let label=NSTextField(labelWithString:names[i])
            label.frame=NSRect(x:0,y:y,width:80,height:20)
            let slider=NSSlider(value:(values[i]*divisors[i]).rounded(),minValue:Double(limits[i].0),
                                maxValue:Double(limits[i].1),target:self,action:#selector(update(_:)))
            slider.tag=i
            slider.isContinuous=true
            slider.setAccessibilityLabel(names[i])
            slider.frame=NSRect(x:84,y:y,width:167,height:22)
            let output=NSTextField(labelWithString:"")
            output.frame=NSRect(x:254,y:y,width:66,height:20)
            output.alignment = .right
            output.font = .monospacedDigitSystemFont(ofSize:12,weight:.medium)
            inputs.append(slider)
            outputs.append(output)
            view.addSubview(label)
            view.addSubview(slider)
            view.addSubview(output)
            update(slider)
        }
        alert.accessoryView=view
    }
    @objc private func update(_ sender:NSSlider) {
        let i=sender.tag
        sender.doubleValue=sender.doubleValue.rounded()
        outputs[i].stringValue=String(format:"%g",sender.doubleValue/divisors[i])+units[i]
    }
    var choice:PersonalityChoice {
        let values=inputs.indices.map { inputs[$0].doubleValue/divisors[$0] }
        return PersonalityChoice(mood:mood,custom:Options.Profile(followDistance:values[0],speed:values[1],sleepAfter:values[2]))
    }
    func run() -> PersonalityChoice? {
        NSApp.activate(ignoringOtherApps:true)
        return alert.runModal() == .alertFirstButtonReturn ? choice : nil
    }
}
