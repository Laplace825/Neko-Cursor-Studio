import Foundation
import ImageIO
import CoreGraphics
import UniformTypeIdentifiers

let fm = FileManager.default
let root = URL(fileURLWithPath:fm.currentDirectoryPath)
let stage = URL(fileURLWithPath:CommandLine.arguments[1], isDirectory:true)
let folder = stage.appendingPathComponent("Frames", isDirectory:true)
let space = CGColorSpace(name:CGColorSpace.sRGB)!
func canvas(_ w: Int, _ h: Int) -> CGContext {
    let ctx = CGContext(data:nil,width:w,height:h,bitsPerComponent:8,bytesPerRow:w*4,space:space,
                        bitmapInfo:CGImageAlphaInfo.premultipliedLast.rawValue)!
    ctx.interpolationQuality = .high
    return ctx
}
func png(_ img: CGImage, _ url: URL) throws {
    guard let dest = CGImageDestinationCreateWithURL(url as CFURL,UTType.png.identifier as CFString,1,nil)
    else { throw StudioError("写入失败 \(url.path)") }
    CGImageDestinationAddImage(dest,img,nil)
    if !CGImageDestinationFinalize(dest) {throw StudioError("PNG 写入失败")}
}
func contents(_ dir: URL) throws -> [URL] {
    try fm.contentsOfDirectory(at:dir,includingPropertiesForKeys:nil,options:.skipsHiddenFiles)
        .sorted { $0.lastPathComponent.compare($1.lastPathComponent,options:.numeric) == .orderedAscending }
}
func read<T: Decodable>(_ url: URL) throws -> T {
    do { return try JSONDecoder().decode(T.self,from:Data(contentsOf:url)) }
    catch { throw StudioError("检查 \(url.path) · \(error)") }
}
let strict = CommandLine.arguments.contains("--strict")
var warnings = Set<String>()
func warn(_ reason: String) {
    if warnings.insert(reason).inserted { fputs("⚠ \(reason)\n", stderr) }
}
struct Bounds {
    let cx, cy, bottom: Double
    let edge: Bool
    func distance(_ other: Bounds) -> Double { hypot(cx-other.cx, cy-other.cy) }
}
var bounds = [Int:Bounds]()
var sourceSizes = [Int:CGSize]()

// Inspect the actual two-pixel-per-point sprites used on the desktop. Ignore
// faint shadows for baseline and motion measurements. Keep alpha premultiplied.
func inspect(_ context: CGContext, color: String?, ball: Bool) -> Bounds? {
    let w = context.width, h = context.height
    let data = context.data!.assumingMemoryBound(to:UInt8.self)
    var clear = false, edge = false
    var sx=0, sy=0, count=0, bottom=0
    let tint = color.flatMap { UInt32($0.dropFirst(), radix:16) }
    for i in 0..<(w*h) {
        let j = i*4, a = Int(data[j+3])
        if a < 40 { clear = true }
        guard a > 64 else { continue }
        let x = i%w, y = i/w
        sx+=x; sy+=y; count+=1; bottom=max(bottom,y)
        if x==0 || x==w-1 || y==0 || y==h-1 { edge = true }
        if let tint {
            let r=Int(data[j]), g=Int(data[j+1]), b=Int(data[j+2])
            // Restrict the dye to warm ginger/yarn pixels. Preserve eyes,
            // outlines, white highlights and the luminosity of the shading.
            if r > b+10 && g > b+5 && r >= g && (ball || g*3 > r) {
                let light = Double(2*r+3*g+b)/Double(6*a)
                let shade = min(1,light/0.68), gloss=max(0,(light-0.68)/0.32)
                for c in 0..<3 {
                    let dye=Double((tint >> (16-8*c)) & 255)/255
                    data[j+c]=UInt8(clamping:Int(Double(a)*(dye*shade*(1-gloss)+gloss)))
                }
            }
        }
    }
    guard clear, count>0 else { return nil }
    return Bounds(cx:Double(sx)/Double(count*w),cy:Double(sy)/Double(count*h),
                  bottom:Double(bottom+1)/Double(h),edge:edge)
}

func checkMotion(_ key:String, _ ids:[Int], _ files:[URL], pet:Pet) {
    let name = "\(pet.title)/\(key)"
    let frames=ids.compactMap { bounds[$0] }
    if let i=frames.firstIndex(where: { $0.edge }) {
        warn("\(name) · edge contact / 可能裁切 · \(files[i].lastPathComponent)")
    }
    if key=="idle" && frames.contains(where: { abs($0.bottom-pet.options.anchor)>0.16 }) {
        warn("\(name) · check foot anchor / 脚底基线偏移")
    }
    if ids.contains(where: { sourceSizes[$0] != sourceSizes[ids[0]] }) {
        warn("\(name) · inconsistent canvas / 序列画布大小不一")
    }
    let numbers=files.compactMap { Int($0.deletingPathExtension().lastPathComponent) }
    if numbers.count==files.count && numbers.count>1 {
        for (a,b) in zip(numbers,numbers.dropFirst()) where b <= a || b-a != 1 {
            warn("\(name) · numbering gap / 缺帧或重复编号 · \(a) → \(b)")
        }
    }
    var pairs=Array(zip(frames,frames.dropFirst()))
    if ["idle","walk","walkAway","run","stretch","push","carry","biteFish","sit","sleep"].contains(key) {
        pairs.append((frames.last!, frames.first!))
    }
    if let i=pairs.firstIndex(where: { $0.0.distance($0.1) > 0.22 }) {
        warn("\(name) · motion jump / 动作跳变 · \(files[i].lastPathComponent)")
    }
}

func checkSet(_ pet:Pet) {
    let standard:[Motion]=[.walk,.run,.idle,.stretch,.pawLeft,.pawRight,.pawBoth,.sit,
                           .lieDown,.sleep,.wake,.roll,.spinFall,.joy]
    let missing=standard.filter { pet.clips[$0.rawValue]==nil }
    if !missing.isEmpty {
        warn("\(pet.title) · fallbacks / 使用替代动作 · \(missing.map(\.rawValue).joined(separator:", "))")
    }
    let base=sourceSizes[pet.clips["idle"]![0]]
    for (key,ids) in pet.clips where key != "ball" && sourceSizes[ids[0]] != base {
        warn("\(pet.title)/\(key) · canvas differs from idle / 与待机画布尺寸不同")
    }
    for (a,b) in [("sit","lieDown"),("lieDown","sleep"),("sleep","wake"),("wake","idle")] {
        if let i=pet.clips[a]?.last, let j=pet.clips[b]?.first,
           let from=bounds[i], let to=bounds[j], from.distance(to)>0.24 {
            warn("\(pet.title) · transition jump / 衔接跳变 · \(a) → \(b)")
        }
    }
}
func add(_ url: URL, to book: inout Book, options: Options, ball: Bool) throws -> Int {
    let fail = StudioError("Expected a visible transparent PNG up to 8192 px / 需要非空、带透明背景的 PNG，单边不超过 8192 像素 · \(url.path)")
    guard let source=CGImageSourceCreateWithURL(url as CFURL,nil),
          (CGImageSourceGetType(source) as String?) == UTType.png.identifier,
          CGImageSourceGetCount(source)==1,
          let props=CGImageSourceCopyPropertiesAtIndex(source,0,nil) as? [CFString:Any],
          let width=props[kCGImagePropertyPixelWidth] as? Int,
          let height=props[kCGImagePropertyPixelHeight] as? Int,
          (1...8192).contains(width),(1...8192).contains(height) else { throw fail }
    let h = ball ? 116 : min(2*options.height, 368*Double(height)/Double(width))
    let w = h * Double(width)/Double(height)
    let x = max(1,Int(w.rounded())), y = max(1,Int(h.rounded()))
    let thumb = [kCGImageSourceCreateThumbnailFromImageAlways:true,
                 kCGImageSourceThumbnailMaxPixelSize:max(x,y)] as CFDictionary
    guard let image=CGImageSourceCreateThumbnailAtIndex(source,0,thumb) else { throw fail }
    let ctx=canvas(x,y)
    ctx.draw(image,in:CGRect(x:0,y:0,width:x,height:y))
    guard let shape=inspect(ctx,color:ball ? (options.object == .yarn ? options.ballColor : nil) : options.furColor,ball:ball) else { throw fail }
    let id=book.frames.count
    bounds[id]=shape
    sourceSizes[id]=CGSize(width:width,height:height)
    try png(ctx.makeImage()!,folder.appendingPathComponent("\(id).png"))
    // Store prop centres in the same coordinates across renderers.
    let left = options.object == .yarn ? -47 : -x/2
    let top = options.object == .yarn ? -53 : -y/2
    book.frames.append(Frame(x:ball ? left : -x/2, y:ball ? top : -Int((Double(y)*options.anchor).rounded()),
                             width:x,height:y))
    return id
}
func assemble() throws -> Book {
    let project: Project=try read(root.appendingPathComponent("studio.json"))
    guard !project.name.isEmpty, !project.name.hasPrefix("."), !project.name.hasPrefix("-"),
          !project.name.contains("/"), !project.name.contains(":"),
          project.name.rangeOfCharacter(from:.controlCharacters)==nil,
          project.identifier.range(of:"^local[.]cursorstudio[.][A-Za-z0-9-]+$",options:.regularExpression) != nil
    else { throw StudioError("请检查应用名和独立的 Bundle ID。") }
    if let version = project.version {
        guard version.range(of:"^(0|[1-9][0-9]*)[.](0|[1-9][0-9]*)[.](0|[1-9][0-9]*)$", options:.regularExpression) != nil
        else { throw StudioError("Expected version X.Y.Z in studio.json") }
    }
    guard (project.build ?? 1) > 0 else { throw StudioError("Expected positive build in studio.json") }
    var book=Book(project:project)
    let profiles: [String:Options.Profile] = try read(root.appendingPathComponent("Art/profiles.json"))
    book.profiles=profiles
    var props=[String:[Int]]()
    try fm.createDirectory(at:folder,withIntermediateDirectories:true)
    for dir in try contents(root.appendingPathComponent("Pets")) where dir.hasDirectoryPath {
        var options: Options=try read(dir.appendingPathComponent("settings.json"))
        if options.behavior == .carry && options.prop == nil &&
           (fm.fileExists(atPath:dir.appendingPathComponent("biteFish").path) ||
            fm.fileExists(atPath:dir.appendingPathComponent("biteFish.png").path)) {
            options.prop = .fish
        }
        try options.resolve(profiles, path:dir.path)
        guard (0.75...1).contains(options.anchor), (32...128).contains(options.height),
              (0...85).contains(options.gripX ?? 35), (0...99).contains(options.gripY ?? 41)
        else {throw StudioError("角色锚点、握点或尺寸超出范围 · \(dir.path)")}
        for color in [options.furColor,options.ballColor].compactMap({ $0 }) {
            guard color.range(of:"^#[0-9a-fA-F]{6}$",options:.regularExpression) != nil else {
                throw StudioError("Use #RRGGBB / 请检查颜色 · \(dir.path)")
            }
        }
        var pet=Pet(title:dir.lastPathComponent,options:options,clips:[:])
        for action in Motion.allCases where action != .ball && action != .custom {
            let key=action.rawValue, single=dir.appendingPathComponent(key+".png")
            let sequence=dir.appendingPathComponent(key)
            var urls=[URL]()
            if fm.fileExists(atPath:sequence.path) {
                urls=try contents(sequence).filter{$0.pathExtension.lowercased()=="png"}
                guard !urls.isEmpty, !fm.fileExists(atPath:single.path)
                else {throw StudioError("同一动作请选择独立 PNG 或非空序列目录 · \(sequence.path)")}
            } else if fm.fileExists(atPath:single.path) {urls=[single]}
            if urls.isEmpty {continue}
            var ids=[Int]()
            var palette=options
            if action == .biteFish { palette.furColor=nil }
            for url in urls {
                let id=try autoreleasepool {try add(url,to:&book,options:palette,ball:false)}
                ids.append(id)
            }
            checkMotion(key,ids,urls,pet:pet)
            pet.clips[key]=ids
        }
        guard pet.clips["idle"] != nil else {throw StudioError("缺少 idle.png 或 idle/ · \(dir.path)")}
        guard pet.supports(options.personality ?? .classic), pet.supportsDrag else {
            throw StudioError("Missing art for personality or drag / 角色缺少所选性格或拖动动作 · \(pet.title)")
        }
        let animations=dir.appendingPathComponent("Animations")
        if fm.fileExists(atPath:animations.path) {
            guard try animations.resourceValues(forKeys:[.isSymbolicLinkKey]).isSymbolicLink != true
            else { throw StudioError("Invalid animation path") }
            var entries=[PetAnimation]()
            for sub in try contents(animations) {
                let meta=sub.appendingPathComponent("animation.json")
                guard sub.hasDirectoryPath,
                      try sub.resourceValues(forKeys:[.isSymbolicLinkKey]).isSymbolicLink != true,
                      try meta.resourceValues(forKeys:[.isSymbolicLinkKey]).isSymbolicLink != true
                else { throw StudioError("Check animation folder · \(sub.path)") }
                let anim:PetAnimation=try read(meta)
                guard anim.id == sub.lastPathComponent,
                      anim.id.range(of:"^[a-z][a-z0-9_-]{0,39}$",options:.regularExpression) != nil,
                      !anim.title.trimmingCharacters(in:.whitespacesAndNewlines).isEmpty,
                      anim.title.count <= 48, anim.title.rangeOfCharacter(from:.controlCharacters) == nil,
                      (0.1...15).contains(anim.duration),
                      !entries.contains(where:{ $0.id == anim.id || ($0.trigger == anim.trigger && anim.trigger != .menu) })
                else { throw StudioError("Invalid animation or duplicate trigger / 动作信息或触发条件重复 · \(meta.path)") }
                let files=try contents(sub).filter { $0.pathExtension.lowercased()=="png" }
                guard (2...240).contains(files.count) else { throw StudioError("Expected 2–240 frames · \(sub.path)") }
                var ids=[Int]()
                for (i,url) in files.enumerated() {
                    guard url.lastPathComponent.lowercased()==String(format:"%03d.png",i+1),
                          try url.resourceValues(forKeys:[.isSymbolicLinkKey]).isSymbolicLink != true
                    else { throw StudioError("Check animation sequence · \(url.path)") }
                    let id=try autoreleasepool {try add(url,to:&book,options:options,ball:false)}
                    guard sourceSizes[id] == sourceSizes[pet.clips["idle"]![0]] else {
                        throw StudioError("Match the idle canvas / 请保持与待机帧相同的画布 · \(url.path)")
                    }
                    ids.append(id)
                }
                checkMotion(anim.key,ids,files,pet:pet)
                pet.clips[anim.key]=ids
                entries.append(anim)
            }
            pet.animations=entries
        }
        let contacts=dir.appendingPathComponent("contacts.json")
        if fm.fileExists(atPath:contacts.path) {
            let table:[String:[[Double]]] = try read(contacts)
            for (key,points) in table {
                guard ["push","carry"].contains(key), points.count == pet.clips[key]?.count,
                      points.allSatisfy({ $0.count == 2 && $0.allSatisfy { abs($0) <= 128 } })
                else { throw StudioError("Check contact points / 接触点与动作不匹配 · \(contacts.path) · \(key)") }
            }
            pet.contacts=table
        }
        if let fish=pet.clips["biteFish"], fish.count != pet.clips["carry"]?.count {
            throw StudioError("biteFish and carry must have the same frame count / 鱼和叼取帧数需一致 · \(dir.path)")
        }
        checkSet(pet)
        if options.object != .none {
            let name = options.object.rawValue
            let key = options.object == .yarn ? name + (options.ballColor ?? "") : name
            if props[key] == nil {
                let path = options.object == .yarn ? "Art/Yarn" : "Art/Props/" + name
                let files = try contents(root.appendingPathComponent(path)).filter { $0.pathExtension == "png" }
                guard !files.isEmpty else { throw StudioError("Missing prop / 缺少道具 · " + name) }
                props[key] = try files.map { try add($0, to:&book, options:options, ball:true) }
            }
            pet.clips["ball"] = props[key]
        }
        book.pets.append(pet)
        print("\(pet.title) · \(pet.clips.count) 组素材 · \(options.drag.rawValue)")
    }
    guard !book.pets.isEmpty else {throw StudioError("Pets/ 中没有角色。")}
    if strict && !warnings.isEmpty { throw StudioError("Strict validation failed / 严格校验未通过 · \(warnings.count)") }
    try JSONEncoder().encode(book).write(to:folder.appendingPathComponent("index.json"))
    return book
}
func exportIcon(_ image: CGImage) throws {
    // Write the PNG representations directly so even sandboxed builds
    // work without the system icon conversion service.
    func length(_ value: Int) -> Data {
        withUnsafeBytes(of:UInt32(value).bigEndian) {Data($0)}
    }
    var parts=Data()
    for (kind,side) in [("icp4",16),("icp5",32),("icp6",64),("ic07",128),
                        ("ic08",256),("ic09",512),("ic10",1024)] {
        let c=canvas(side,side)
        let a=Double(side), r=a*0.88/Double(max(image.width,image.height))
        c.setFillColor(red:0.38,green:0.29,blue:0.94,alpha:1)
        c.addPath(CGPath(roundedRect:CGRect(x:a*0.05,y:a*0.05,width:a*0.9,height:a*0.9),
                         cornerWidth:0.2*a,cornerHeight:0.2*a,transform:nil))
        c.fillPath()
        let w=Double(image.width)*r, h=Double(image.height)*r
        c.draw(image,in:CGRect(x:(a-w)/2,y:(a-h)/2,width:w,height:h))
        let url=stage.appendingPathComponent("icon.png")
        try png(c.makeImage()!,url)
        let bytes=try Data(contentsOf:url)
        parts += Data(kind.utf8) + length(bytes.count+8) + bytes
    }
    let file=Data("icns".utf8) + length(parts.count+8) + parts
    try file.write(to:stage.appendingPathComponent("Pet.icns"))
}
func preview(_ atlas: Atlas) throws {
    let samples: [(Motion,Double)] = [(.idle,0),(.run,0.31),(.pawBoth,0.38),(.stretch,0.35),
                                      (.joy,0.33),(.sleep,0.26)]
    let sheet=canvas(6*416,atlas.pets.count*336)
    for (row,pet) in atlas.pets.enumerated() {
        let y=(atlas.pets.count-1-row)*336
        for (column,sample) in samples.enumerated() {
            let x=column*416
            let pale=(row+column)%2==0
            sheet.setFillColor(red:pale ? 0.85:0.17,green:pale ? 0.93:0.17,blue:pale ? 0.98:0.28,alpha:1)
            sheet.fill(CGRect(x:x,y:y,width:416,height:336))
            func draw(_ motion: Motion, _ progress: Double, _ dx: Int, _ dy: Int) throws {
                let id=atlas.id(for:Pose(motion:motion,progress:progress),pet:pet)
                let f=atlas.frames[id]
                sheet.draw(try atlas.image(id),in:CGRect(
                    x:Double(x+208)+Double(dx+f.x-208)*0.87, y:Double(y+72)+Double(dy-f.y-f.height-72)*0.87,
                    width:Double(f.width)*0.87,height:Double(f.height)*0.87))
            }
            let o = pet.options
            let toy = sample.0 == .stretch && o.object != .none
            let sign = o.facing == .right ? -1 : 1
            let offset = pet.propOffset(sample.1)
            let dx = toy ? (pet.fishLayer ? 30 : Int(offset.x)) * sign : 0
            try draw(sample.0 == .stretch ? pet.dragMotion : sample.0,sample.1,208+dx,72)
            if toy {
                try draw(pet.fishLayer ? .biteFish : .ball,pet.fishLayer ? sample.1 : 0,
                         208+dx-sign*Int(offset.x*2),72+Int(offset.y*2))
            }
        }
    }
    try png(sheet.makeImage()!,stage.appendingPathComponent("Preview.png"))
}
do {
    let book=try assemble(), atlas=try Atlas(folder:folder)
    for i in book.frames.indices { _ = try autoreleasepool {try atlas.image(i)} }
    if !CommandLine.arguments.contains("--validate") { try exportIcon(atlas.image(book.pets[0].sequence(.idle)[0])) }
    try preview(atlas)
    print("Validated \(book.frames.count) frames")
} catch { fputs(error.localizedDescription+"\n",stderr);exit(1) }
