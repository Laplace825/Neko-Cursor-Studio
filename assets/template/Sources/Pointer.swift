import AppKit

enum PointerMode: Int {
    // Keep the saved values from 1.0. The previous combined mode (0) and
    // missing preferences both fall back to the system pointer.
    case system = 1, laser = 2, petOnly = 3

    init(savedValue: Int) {
        self = PointerMode(rawValue: savedValue) ?? .system
    }

    func requested(dragging: Bool, optionDown: Bool) -> PointerMode {
        switch self {
        case .system: return .system
        case .laser: return dragging ? .system : .laser
        case .petOnly: return optionDown ? .system : .petOnly
        }
    }
}

// Both replacement modes require a local movement before hiding the arrow.
// Unknown input sources (including remote desktop software) keep it visible.
final class Pointer {
    private lazy var supported = enableBackgroundHiding()
    private var lastPID: pid_t = -1
    private var localSource = false
    private var allowed = false
    private(set) var optionDown = false
    private(set) var hidden = false

    private func enableBackgroundHiding() -> Bool {
        let handle = dlopen(nil, 0)
        guard let get = dlsym(handle, "CGSMainConnectionID"),
              let set = dlsym(handle, "CGSSetConnectionProperty") else { return false }
        let id = unsafeBitCast(get, to: (@convention(c) () -> Int32).self)()
        typealias Setter = @convention(c) (Int32, Int32, CFString, CFTypeRef) -> Int32
        let property = unsafeBitCast(set, to: Setter.self)
        return property(id, id, "SetsCursorInBackground" as CFString, kCFBooleanTrue) == 0
    }

    func observe(_ event: NSEvent) {
        guard let cg = event.cgEvent else { restore(); return }
        let pid = pid_t(truncatingIfNeeded: cg.getIntegerValueField(.eventSourceUnixProcessID))
        if pid != lastPID {
            lastPID = pid
            var buffer = [CChar](repeating: 0, count: 256)
            localSource = pid == 0 || (pid > 0 && proc_name(pid, &buffer, UInt32(buffer.count)) > 0
                                      && String(cString: buffer) == "WindowServer")
        }
        guard localSource else { restore(); return }
        optionDown = event.modifierFlags.contains(.option)
        if (event.type == .mouseMoved || event.type == .leftMouseDragged)
            && (event.deltaX != 0 || event.deltaY != 0) { allowed = true }
    }

    func apply(_ mode: PointerMode) -> PointerMode {
        guard allowed, mode != .system else { show(); return .system }
        if !hidden && supported { hidden = CGDisplayHideCursor(CGMainDisplayID()) == .success }
        return hidden ? mode : .system
    }

    private func show() {
        if hidden {
            CGDisplayShowCursor(CGMainDisplayID())
            hidden = false
        }
    }

    func restore() {
        allowed = false
        optionDown = false
        show()
    }
}
