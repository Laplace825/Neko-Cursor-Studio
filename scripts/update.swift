// Deploy a tested build to an existing installation only. Never create a second App.
import AppKit
import Darwin

struct Failure: LocalizedError {
    let errorDescription: String?
    init(_ message: String) { errorDescription = message }
}

let fm = FileManager.default


func run(_ path: String, _ args: [String]) throws {
    let process = Process()
    process.executableURL = URL(fileURLWithPath: path)
    process.arguments = args
    try process.run()
    process.waitUntilExit()
    if process.terminationStatus != 0 { throw Failure("\(path) 失败，退出码 \(process.terminationStatus)") }
}

func info(_ file: URL) throws -> (id: String, executable: String) {
    let plist = try PropertyListSerialization.propertyList(from: Data(contentsOf: file), format: nil)
    guard let dict = plist as? [String: Any], let id = dict["CFBundleIdentifier"] as? String,
          let exe = dict["CFBundleExecutable"] as? String, dict["CFBundlePackageType"] as? String == "APPL"
    else { throw Failure("无效的应用信息 \(file.path)") }
    return (id, exe)
}

struct Project: Decodable { let name, identifier: String }
struct Library: Decodable {
    struct Pet: Decodable { let title: String }
    let project: Project
    let pets: [Pet]
}
func roster(in app: URL, id: String) throws -> Set<String> {
    let identity = try info(app.appendingPathComponent("Contents/Info.plist"))
    guard identity.id == id, identity.executable == "Companion"
    else { throw Failure("应用标识或可执行文件不匹配，保留原应用 \(app.path)") }
    try run("/usr/bin/codesign", ["--verify", "--strict", app.path])
    let resources = app.appendingPathComponent("Contents/Resources")
    let book = try JSONDecoder().decode(Library.self, from: Data(contentsOf: resources.appendingPathComponent("Frames/index.json")))
    guard book.project.identifier == id else { throw Failure("角色库与工程标识不一致") }
    return Set(book.pets.map(\.title))
}

func waitFor(_ test: () -> Bool) throws {
    let deadline = Date().addingTimeInterval(10)
    while !test() {
        if Date() >= deadline { throw Failure("等待应用启动或退出超时") }
        RunLoop.current.run(until: Date().addingTimeInterval(0.1))
    }
}

func swap(_ app: URL, _ staged: URL) throws {
    guard renamex_np(app.path, staged.path, UInt32(RENAME_SWAP)) == 0 else {
        throw Failure("无法交换应用文件，\(String(cString: strerror(errno)))")
    }
}

func update() throws {
    var args = Array(CommandLine.arguments.dropFirst())
    let check = args.first == "--check"
    if check { args.removeFirst() }
    guard args.count == 3 else { throw Failure("需要工程、已安装的 App 和角色标识") }
    let root = URL(fileURLWithPath: args[0], isDirectory: true).resolvingSymlinksInPath()
    let target = URL(fileURLWithPath: args[1], isDirectory: true).standardizedFileURL
    let role = args[2]
    let json = root.appendingPathComponent("studio.json")
    let project = try JSONDecoder().decode(Project.self, from: Data(contentsOf: json))
    let name = project.name, id = project.identifier, key = "pet"
    guard id.range(of: "^local[.]cursorstudio[.][A-Za-z0-9-]+$", options: .regularExpression) != nil,
          !name.isEmpty, !name.hasPrefix("."), !name.contains("/"), !name.contains(":")
    else { throw Failure("Invalid Studio project / 请核对工程标识和名称") }
    let built = root.appendingPathComponent("dist/\(name).app", isDirectory: true)
    guard target.pathExtension == "app", target.lastPathComponent == built.lastPathComponent,
          target.resolvingSymlinksInPath().path != built.resolvingSymlinksInPath().path,
          try [built,target].allSatisfy({ try $0.resourceValues(forKeys: [.isSymbolicLinkKey]).isSymbolicLink == false })
    else { throw Failure("请指定现有的同名安装包，构建产物和安装目标须分开") }
    let old = try roster(in: target, id: id), new = try roster(in: built, id: id)
    guard !old.isEmpty, old.isSubset(of: new) else {
        throw Failure("无法确认旧角色全部保留，缺少 \(old.subtracting(new).sorted())")
    }
    let select = role != "--keep-current"
    guard !select || new.contains(role) else { throw Failure("新版里没有角色 \(role)，可选项 \(new.sorted())") }
    func instances() -> [NSRunningApplication] {
        NSRunningApplication.runningApplications(withBundleIdentifier: id)
    }
    let active = instances()
    let matches: (NSRunningApplication) -> Bool = {
        $0.bundleURL?.resolvingSymlinksInPath().path == target.resolvingSymlinksInPath().path
    }
    guard active.count <= 1, active.allSatisfy(matches) else { throw Failure("该标识有其他运行路径或多个实例，未更新") }
    print("\(target.path) · \(id) · \(old.count) → \(new.count) 个角色 · \(select ? key + "=" + role : "保留选择")")
    if check { print("仅检查，未替换应用或修改设置"); return }

    let domain = id as CFString, pref = key as CFString
    let previous = CFPreferencesCopyAppValue(pref, domain)
    func setRole(_ value: CFPropertyList?) throws {
        CFPreferencesSetAppValue(pref, value, domain)
        guard CFPreferencesAppSynchronize(domain) else { throw Failure("无法写入角色偏好") }
    }
    func reopen() throws {
        try run("/usr/bin/open", ["-g",target.path])
        try waitFor {
            let apps = instances()
            return apps.count == 1 && matches(apps[0]) && apps[0].isFinishedLaunching
        }
    }
    // Stage on the same volume for RENAME_SWAP. The old bundle is only needed
    // until the selection is saved and a previously running app has restarted.
    let stage = target.deletingLastPathComponent()
        .appendingPathComponent(".\(name)-Update-\(UUID().uuidString)", isDirectory: true)
    try fm.createDirectory(at: stage, withIntermediateDirectories: false, attributes: [.posixPermissions: 0o700])
    let staged = stage.appendingPathComponent("\(name).app.staged", isDirectory: true)
    var needsRollback = false
    defer {
        if needsRollback {
            // The reverse swap itself failed. Never discard the original in this case.
            fputs("自动恢复失败，原应用仍在 \(staged.path)\n", stderr)
        } else {
            do { try fm.removeItem(at: stage) }
            catch { fputs("无法清理本次更新的临时目录 \(stage.path) · \(error.localizedDescription)\n", stderr) }
        }
    }
    try fm.copyItem(at: built, to: staged)
    guard try roster(in: staged, id: id) == new else { throw Failure("待安装副本校验失败") }
    do {
        if let running = active.first {
            guard running.terminate() else { throw Failure("无法正常退出目标应用") }
            try waitFor { instances().isEmpty }
        }
        try swap(target, staged)
        needsRollback = true
        if select { try setRole(role as CFString) }
        if !active.isEmpty { try reopen() }
        needsRollback = false
        print(active.isEmpty ? "更新完成，保留未运行状态" : "更新完成，已从原位置重新启动")
    } catch {
        if needsRollback {
            try swap(target, staged)
            needsRollback = false
            if select { try setRole(previous) }
        }
        if !active.isEmpty && instances().isEmpty { try reopen() }
        throw error
    }
}

do { try update() }
catch {
    fputs("更新未完成 · \(error.localizedDescription)\n", stderr)
    exit(1)
}
