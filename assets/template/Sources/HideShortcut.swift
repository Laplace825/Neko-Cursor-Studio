import Carbon
import AppKit

// Store only the physical key and Carbon modifier mask. Never register a bare
// typing key globally, even when preferences are missing or malformed.
struct HideBinding: Equatable {
    let code: UInt32
    let modifiers: UInt32
    static let standard = HideBinding(code: UInt32(kVK_ANSI_H), modifiers: UInt32(controlKey | shiftKey | cmdKey))!
    private static let functions = [kVK_F1,kVK_F2,kVK_F3,kVK_F4,kVK_F5,kVK_F6,kVK_F7,kVK_F8,kVK_F9,kVK_F10,
                                    kVK_F11,kVK_F12,kVK_F13,kVK_F14,kVK_F15,kVK_F16,kVK_F17,kVK_F18,kVK_F19,kVK_F20]
    private static let names: [Int:String] = {
        let keys = [kVK_ANSI_A,kVK_ANSI_B,kVK_ANSI_C,kVK_ANSI_D,kVK_ANSI_E,kVK_ANSI_F,kVK_ANSI_G,
                    kVK_ANSI_H,kVK_ANSI_I,kVK_ANSI_J,kVK_ANSI_K,kVK_ANSI_L,kVK_ANSI_M,kVK_ANSI_N,
                    kVK_ANSI_O,kVK_ANSI_P,kVK_ANSI_Q,kVK_ANSI_R,kVK_ANSI_S,kVK_ANSI_T,kVK_ANSI_U,
                    kVK_ANSI_V,kVK_ANSI_W,kVK_ANSI_X,kVK_ANSI_Y,kVK_ANSI_Z,kVK_ANSI_0,kVK_ANSI_1,
                    kVK_ANSI_2,kVK_ANSI_3,kVK_ANSI_4,kVK_ANSI_5,kVK_ANSI_6,kVK_ANSI_7,kVK_ANSI_8,
                    kVK_ANSI_9,kVK_ANSI_Minus,kVK_ANSI_Equal,kVK_ANSI_LeftBracket,kVK_ANSI_RightBracket,
                    kVK_ANSI_Semicolon,kVK_ANSI_Quote,kVK_ANSI_Comma,kVK_ANSI_Period,kVK_ANSI_Slash,
                    kVK_ANSI_Backslash,kVK_ANSI_Grave]
        var result = Dictionary(uniqueKeysWithValues: zip(keys, "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-=[];',./\\\u{60}".map(String.init)))
        for (i, code) in functions.enumerated() { result[code] = "F\(i+1)" }
        result[kVK_Space] = "␣"
        result[kVK_LeftArrow] = "←"
        result[kVK_RightArrow] = "→"
        result[kVK_UpArrow] = "↑"
        result[kVK_DownArrow] = "↓"
        return result
    }()

    init?(code: UInt32, modifiers: UInt32) {
        let required = UInt32(controlKey | optionKey | cmdKey)
        guard Self.names[Int(code)] != nil, modifiers & ~(required | UInt32(shiftKey)) == 0,
              modifiers & required != 0 || Self.functions.contains(Int(code)) else { return nil }
        self.code = code
        self.modifiers = modifiers
    }

    init?(event: NSEvent) {
        let flags = event.modifierFlags
        var mask: UInt32 = 0
        if flags.contains(.control) { mask |= UInt32(controlKey) }
        if flags.contains(.option) { mask |= UInt32(optionKey) }
        if flags.contains(.shift) { mask |= UInt32(shiftKey) }
        if flags.contains(.command) { mask |= UInt32(cmdKey) }
        self.init(code: UInt32(event.keyCode), modifiers: mask)
    }

    var label: String {
        let symbols = [(controlKey,"⌃"), (optionKey,"⌥"), (shiftKey,"⇧"), (cmdKey,"⌘")]
        return symbols.compactMap { modifiers & UInt32($0.0) != 0 ? $0.1 : nil }.joined() + Self.names[Int(code)]!
    }

    var saved: [String:Int] { ["key":Int(code), "modifiers":Int(modifiers)] }
    static func read(_ value: [String:Int]?) -> HideBinding {
        guard let value, let code = UInt32(exactly: value["key"] ?? -1),
              let mask = UInt32(exactly: value["modifiers"] ?? -1) else { return .standard }
        return HideBinding(code: code, modifiers: mask) ?? .standard
    }
}

final class ShortcutEditor: NSObject {
    private let alert = NSAlert()
    private let field = NSTextField(labelWithString: "")
    private let chinese: Bool
    private var draft: HideBinding

    init(current: HideBinding, chinese: Bool) {
        self.chinese = chinese
        draft = current
        super.init()
        alert.messageText = chinese ? "更改隐藏快捷键" : "Change hide shortcut"
        alert.informativeText = chinese
            ? "按下包含 ⌃、⌥ 或 ⌘ 的组合键，或按 F1–F20。此快捷键在所有应用中生效。"
            : "Press a shortcut with ⌃, ⌥ or ⌘, or a key from F1 to F20. This shortcut applies across apps."
        alert.addButton(withTitle: chinese ? "保存" : "Save")
        alert.addButton(withTitle: chinese ? "取消" : "Cancel")
        let view = NSView(frame: NSRect(x:0, y:0, width:310, height:40))
        field.frame = NSRect(x:0, y:8, width:181, height:26)
        field.alignment = .center
        field.font = .systemFont(ofSize:18, weight:.medium)
        field.stringValue = current.label
        view.addSubview(field)
        let reset = NSButton(title: chinese ? "还原默认" : "Reset to default", target:self, action:#selector(resetKey))
        reset.frame = NSRect(x:182, y:4, width:128, height:32)
        view.addSubview(reset)
        alert.accessoryView = view
    }

    @objc private func resetKey() { display(.standard) }
    private func display(_ binding: HideBinding?) {
        if let binding { draft = binding }
        field.stringValue = binding?.label ?? (chinese ? "请换一个组合键" : "Try another key")
        field.textColor = binding == nil ? .systemRed : .labelColor
        alert.buttons[0].isEnabled = binding != nil
    }

    func run() -> HideBinding? {
        NSApp.activate(ignoringOtherApps: true)
        // Only intercept this app's key-downs while its recorder is frontmost.
        let monitor = NSEvent.addLocalMonitorForEvents(matching: .keyDown) { [weak self] event in
            guard let self, event.window === self.alert.window,
                  ![kVK_Escape,kVK_Return,kVK_Tab,kVK_ANSI_KeypadEnter].contains(Int(event.keyCode))
            else { return event }
            if !event.isARepeat { self.display(HideBinding(event:event)) }
            return nil
        }
        defer { if let monitor { NSEvent.removeMonitor(monitor) } }
        return alert.runModal() == .alertFirstButtonReturn ? draft : nil
    }
}

// Register one chord, never a keyboard monitor. Release the registration when
// paused or signed out so that other applications can claim it.
final class HideShortcut {
    private var handler: EventHandlerRef?
    private var key: EventHotKeyRef?
    private static let signature: OSType = 0x4E6B4373 // NkCs
    var receive: ((Bool) -> Void)?
    var registered: Bool { key != nil }

    @discardableResult func install(_ binding: HideBinding) -> Bool {
        guard !registered else { return true }
        var types = [kEventHotKeyPressed, kEventHotKeyReleased].map {
            EventTypeSpec(eventClass: OSType(kEventClassKeyboard), eventKind: UInt32($0))
        }
        let result = InstallEventHandler(GetApplicationEventTarget(), { _, event, pointer in
            guard let event, let pointer else { return OSStatus(eventNotHandledErr) }
            var id = EventHotKeyID()
            guard GetEventParameter(event, EventParamName(kEventParamDirectObject),
                    EventParamType(typeEventHotKeyID), nil, MemoryLayout<EventHotKeyID>.size,
                    nil, &id) == noErr, id.signature == HideShortcut.signature, id.id == 1
            else { return OSStatus(eventNotHandledErr) }
            let shortcut = Unmanaged<HideShortcut>.fromOpaque(pointer).takeUnretainedValue()
            shortcut.receive?(GetEventKind(event) == UInt32(kEventHotKeyPressed))
            return noErr
        }, types.count, &types, Unmanaged.passUnretained(self).toOpaque(), &handler)
        guard result == noErr else { return false }
        let id = EventHotKeyID(signature: Self.signature, id: 1)
        guard RegisterEventHotKey(binding.code, binding.modifiers, id, GetApplicationEventTarget(), 0, &key) == noErr
        else { remove(); return false }
        return true
    }

    func remove() {
        if let key { UnregisterEventHotKey(key) }
        if let handler { RemoveEventHandler(handler) }
        key = nil
        handler = nil
    }
    deinit { remove() }
}
