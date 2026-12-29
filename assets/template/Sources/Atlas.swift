import Foundation
import CoreGraphics
import ImageIO

enum Motion: String, CaseIterable {
    case walk, run, idle, stretch, pawLeft, pawRight, pawBoth
    case sit, lieDown, sleep, wake, roll, spinFall, joy, ball, push, carry, biteFish
    case watch, pounce, glance, nuzzle, startle, custom
    case barrier, barrierTop, barrierBottom, meow, meowRight, meowTop, meowBottom
    case meowEn, meowRightEn, meowTopEn, meowBottomEn
    case puzzled, puzzledRight, puzzledTop, puzzledBottom
    case turnAway, turnAwayTop, turnAwayBottom, walkAway, settleAway, sleepRight
}

struct Pose {
    var motion: Motion
    var progress: Double
    var yaw = 0.0
    var mirrored = false
    var customKey: String?
}

struct Project: Codable {
    let name, identifier: String
    var version: String?
    var build: Int?
}

struct Options: Codable, Equatable {
    enum Drag: String, Codable { case follow, pull, push, carry, yarn }
    enum Prop: String, Codable { case none, yarn, tennis, seed, fish, file }
    enum Personality: String, Codable, CaseIterable { case classic, lively, aloof, lazy, clingy, shy }
    struct Profile: Codable {
        let followDistance, speed, sleepAfter: Double
    }
    var personality: Personality?
    var customBehavior: Bool?
    var basicOnly: Bool?
    var followDistance, speed, sleepAfter: Double?
    var prop: Prop?

    var behavior: Drag { drag == .yarn ? .push : drag }
    var object: Prop {
        switch behavior {
        case .follow: return .none
        case .pull: return prop ?? .none
        case .carry: return prop ?? .tennis
        default: return prop ?? .yarn
        }
    }
    var reach: Double { gripX ?? (behavior == .push ? 49 : behavior == .carry ? 40 : 35) }
    var lift: Double { gripY ?? (behavior == .push ? 16 : 41) }

    mutating func resolve(_ profiles: [String: Profile], path: String) throws {
        guard let preset = profiles[(personality ?? .classic).rawValue] else {
            throw StudioError("Unknown personality / 缺少性格预设")
        }
        let distance = followDistance ?? preset.followDistance
        let rate = speed ?? preset.speed
        let sleep = sleepAfter ?? preset.sleepAfter
        guard (12...110).contains(distance), (0.4...2).contains(rate),
              (1...30).contains(sleep) else {
            throw StudioError("Check followDistance (12–110), speed (0.4–2), sleepAfter (1–30) · \(path)")
        }
        // Older settings lack the flag. Keep explicit overrides editable.
        customBehavior = customBehavior == true || distance != preset.followDistance ||
            rate != preset.speed || sleep != preset.sleepAfter
        followDistance = distance
        speed = rate
        sleepAfter = sleep
        if (behavior == .follow && (prop ?? .none) != .none)
            || ((behavior == .carry || behavior == .push) && object == .none)
            || (drag == .yarn && object != .yarn) {
            throw StudioError("Incompatible drag and prop / 拖动与道具不匹配 · \(path)")
        }
    }
    enum Facing: String, Codable { case left, right, fixed }
    let facing: Facing
    let drag: Drag
    let anchor, height: Double
    var gripX: Double?
    var gripY: Double?
    var furColor: String?
    var ballColor: String?
}

struct PetAnimation: Codable, Equatable {
    enum Trigger: String, Codable { case menu, click, doubleClick, rightClick }
    let id, title: String
    var english: String?
    let duration: Double
    let trigger: Trigger
    var key: String { "custom."+id }
}

struct Pet: Codable, Equatable {
    let title: String
    var options: Options
    var clips: [String:[Int]]
    var contacts: [String:[[Double]]]?
    var animations: [PetAnimation]?

    func has(_ names: String...) -> Bool { names.allSatisfy { clips[$0]?.isEmpty == false } }
    // A character may supply only its original, hand-drawn speech.
    func call(_ original: Motion, english: Bool) -> Motion {
        guard english else { return original }
        let variant: Motion
        switch original {
        case .meow: variant = .meowEn
        case .meowRight: variant = .meowRightEn
        case .meowTop: variant = .meowTopEn
        case .meowBottom: variant = .meowBottomEn
        default: return original
        }
        return clips[variant.rawValue]?.isEmpty == false ? variant : original
    }
    func supports(_ mood: Options.Personality) -> Bool {
        if options.basicOnly == true { return mood == .classic }
        switch mood {
        case .classic: return true
        case .lively: return has("pounce")
        case .aloof: return has("glance","walk")
        case .lazy: return has("walk","lieDown","sleep","wake")
        case .clingy: return has("nuzzle")
        case .shy: return has("startle")
        }
    }
    var boundaryReady: Bool { has("barrier","meow","walk","lieDown","sleep") }
    var directionalVisit: Bool {
        has("barrierTop","barrierBottom","meowRight","meowTop","meowBottom",
            "puzzled","puzzledRight","puzzledTop","puzzledBottom",
            "turnAway","turnAwayTop","turnAwayBottom","walkAway","settleAway")
    }
    var supportsDrag: Bool {
        if options.basicOnly == true && options.object != .none { return false }
        switch options.behavior {
        case .follow: return true
        case .push,.yarn: return has("push")
        case .carry: return has("carry")
        case .pull: return has("stretch")
        }
    }

    var dragMotion: Motion {
        switch options.behavior {
        case .follow: return .walk
        case .carry: return .carry
        case .push, .yarn: return .push
        case .pull: return .stretch
        }
    }

    var fishLayer: Bool {
        options.behavior == .carry && options.object == .fish && clips["biteFish"] != nil
    }

    // Distances from the foot pivot towards the prop and up from the floor.
    // The fish layer follows the cat pivot itself. Other props follow the
    // projected forehead or mouth with the settings applied as adjustments.
    func propOffset(_ progress: Double) -> CGPoint {
        let o = options
        if fishLayer { return CGPoint(x:o.reach-40, y:o.lift-41) }
        guard let points = contacts?[dragMotion.rawValue], !points.isEmpty else {
            return CGPoint(x:o.reach, y:o.lift)
        }
        let point = points[min(points.count-1, max(0,Int(progress*Double(points.count))))]
        guard point.count == 2 else { return CGPoint(x:o.reach, y:o.lift) }
        let radius: Double
        switch o.object {
        case .yarn: radius = 17
        case .seed: radius = 10
        case .fish: radius = 19
        case .file: radius = 12
        default: radius = 14
        }
        let push = dragMotion == .push
        let h = min(o.height, 184*128/176)
        let x = point[0]*h/128 + radius*(push ? 1 : 0.68)
        let y = point[1]*h/128 + (o.anchor-0.8203125)*h - (push ? 0 : radius*0.58)
        return CGPoint(x:x + o.reach - (push ? 49 : 40), y:y + o.lift - (push ? 16 : 41))
    }

    func flip(_ left: Bool) -> Bool {
        switch options.facing {
        case .fixed: return false
        case .left: return !left
        case .right: return left
        }
    }

    func sequence(_ motion: Motion) -> [Int] {
        if let own = clips[motion.rawValue] { return own }
        let alternate: String
        switch motion {
        case .run, .carry: alternate = "walk"
        case .push: alternate = "stretch"
        case .pounce: alternate = clips["run"] == nil ? "walk" : "run"
        case .glance: alternate = "sit"
        case .startle: alternate = "wake"
        case .sleep, .lieDown: alternate = "sit"
        case .pawRight, .pawBoth, .joy: alternate = "pawLeft"
        default: alternate = "idle"
        }
        return clips[alternate] ?? clips["idle"]!
    }
}

struct Frame: Codable {
    let x, y, width, height: Int
}

struct Book: Codable {
    var project: Project
    var profiles: [String:Options.Profile]?
    var pets = [Pet]()
    var frames = [Frame]()
}

struct StudioError: LocalizedError {
    var errorDescription: String?
    init(_ reason: String) { errorDescription = reason }
}

final class Atlas {
    let folder: URL
    let book: Book
    var pets: [Pet] { book.pets }
    var frames: [Frame] { book.frames }
    let scale = 2.0
    private let cache = NSCache<NSNumber,CGImage>()
    init(folder: URL) throws {
        self.folder = folder
        book = try JSONDecoder().decode(Book.self, from: Data(contentsOf: folder.appendingPathComponent("index.json")))
        guard !book.pets.isEmpty, book.pets.allSatisfy({ pet in
            pet.clips["idle"] != nil && (pet.options.object == .none || pet.clips["ball"] != nil)
            && pet.clips.values.allSatisfy { !$0.isEmpty && $0.allSatisfy(book.frames.indices.contains) }
        }) else { throw StudioError("动画索引不完整，请重新构建。") }
        cache.totalCostLimit = 8 * 1024 * 1024
        cache.countLimit = 80
    }
    func id(for pose: Pose, pet: Pet) -> Int {
        let ids = pose.customKey.flatMap { pet.clips[$0] } ?? pet.sequence(pose.motion)
        return ids[min(ids.count - 1, max(0, Int(pose.progress * Double(ids.count))))]
    }
    func image(_ id: Int) throws -> CGImage {
        let key = NSNumber(value:id)
        if let hit = cache.object(forKey:key) { return hit }
        let url = folder.appendingPathComponent("\(id).png")
        let options = [kCGImageSourceShouldCacheImmediately:true] as CFDictionary
        guard let source = CGImageSourceCreateWithURL(url as CFURL,nil),
              let image = CGImageSourceCreateImageAtIndex(source,0,options),
              image.width == frames[id].width, image.height == frames[id].height
        else { throw StudioError("无法读取第 \(id) 帧。") }
        cache.setObject(image, forKey:key, cost:image.width * image.height * 4)
        return image
    }
    func purge() { cache.removeAllObjects() }
}
