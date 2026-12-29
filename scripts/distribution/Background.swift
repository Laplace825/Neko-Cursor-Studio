// Render Finder's 680 × 468 installation window in standard and Retina sizes.
import AppKit

let root = URL(fileURLWithPath: CommandLine.arguments[1])
let output = URL(fileURLWithPath: CommandLine.arguments[2])
let version = try String(contentsOf: root.appendingPathComponent("VERSION"), encoding: .utf8)
    .trimmingCharacters(in: .whitespacesAndNewlines)

func rect(_ x: CGFloat, _ y: CGFloat, _ w: CGFloat, _ h: CGFloat) -> NSRect {
    NSRect(x: x, y: 468-y-h, width: w, height: h)
}
func color(_ rgb: Int) -> NSColor {
    let channel: (Int) -> CGFloat = { CGFloat(($0 & 255))/255 }
    return NSColor(srgbRed: channel(rgb >> 16), green: channel(rgb >> 8), blue: channel(rgb), alpha: 1)
}
func panel(_ box: NSRect, _ radius: CGFloat, _ rgb: Int) {
    color(rgb).setFill()
    NSBezierPath(roundedRect: box, xRadius: radius, yRadius: radius).fill()
}
func label(_ s: String, _ x: CGFloat, _ top: CGFloat, _ size: CGFloat, _ weight: NSFont.Weight,
           _ rgb: Int, center: Bool = false) {
    let style: [NSAttributedString.Key:Any] = [.font:NSFont.systemFont(ofSize:size,weight:weight),
                                              .foregroundColor:color(rgb)]
    let dim = s.size(withAttributes:style)
    s.draw(at: NSPoint(x: center ? x-dim.width/2 : x,y: 468-top-dim.height), withAttributes:style)
}
func draw(scale: Int) throws {
    let rep = NSBitmapImageRep(bitmapDataPlanes:nil,pixelsWide:680*scale,pixelsHigh:468*scale,
                               bitsPerSample:8,samplesPerPixel:4,hasAlpha:true,isPlanar:false,
                               colorSpaceName:.deviceRGB,bytesPerRow:0,bitsPerPixel:0)!
    NSGraphicsContext.saveGraphicsState()
    let ctx = NSGraphicsContext(bitmapImageRep:rep)!
    NSGraphicsContext.current=ctx
    ctx.cgContext.scaleBy(x:CGFloat(scale),y:CGFloat(scale))
    ctx.imageInterpolation = .high
    NSGradient(starting:color(0xf0edff),ending:color(0xe1ebff))!
        .draw(in:rect(0,0,680,468),angle:-70)
    label("Neko Cursor",40,32,28,.bold,0x292448)
    panel(rect(225,39,68,23),11.5,0xe0dafa)
    label("v"+version,259,43,12,.semibold,0x5d47bf,center:true)
    label("拖到「应用程序」  ·  Drag to Applications",41,75,14,.medium,0x534d78)
    for (i, pet) in ["black","orange","calico","maine","ragdoll"].enumerated() {
        let png=root.appendingPathComponent("assets/samples/\(pet)/sit/001.png")
        guard let img=NSImage(contentsOf:png) else { throw CocoaError(.fileReadCorruptFile) }
        img.draw(in:rect(311+CGFloat(i)*59,26,130,94.55),from:.zero,operation:.sourceOver,fraction:1)
    }
    panel(rect(36,113,608,180),24,0xdcdcf7)
    panel(rect(36,110,608,180),24,0xffffff)
    let path=NSBezierPath()
    path.lineWidth=5
    path.lineCapStyle = .round
    path.lineJoinStyle = .round
    path.move(to:NSPoint(x:309,y:286))
    path.line(to:NSPoint(x:371,y:286))
    path.move(to:NSPoint(x:354,y:303))
    path.line(to:NSPoint(x:371,y:286))
    path.line(to:NSPoint(x:354,y:269))
    color(0x7053e7).setStroke()
    path.stroke()
    label("首次打开",165,340,17,.semibold,0x423e6b,center:true)
    label("遇到安全提示时",165,368,13,.regular,0x605a85,center:true)
    label("请先阅读安装说明",165,389,13,.regular,0x605a85,center:true)
    label("First launch",515,340,17,.semibold,0x423e6b,center:true)
    label("Security alert?",515,368,14,.regular,0x605a85,center:true)
    label("Read the guide first.",515,389,14,.regular,0x605a85,center:true)
    NSGraphicsContext.restoreGraphicsState()
    rep.size=NSSize(width:680,height:468)
    let name=scale==1 ? "Install.png" : "Install@2x.png"
    try rep.representation(using:.png,properties:[:])!.write(to: output.appendingPathComponent(name))
}
try draw(scale:1)
try draw(scale:2)
