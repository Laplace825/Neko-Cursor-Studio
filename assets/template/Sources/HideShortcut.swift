import Carbon

// Register one chord, never a keyboard monitor. Release the registration when
// paused or signed out so that other applications can claim it.
final class HideShortcut {
    private var handler: EventHandlerRef?
    private var key: EventHotKeyRef?
    private static let signature: OSType = 0x4E6B4373 // NkCs
    var receive: ((Bool) -> Void)?
    var registered: Bool { key != nil }

    @discardableResult func install() -> Bool {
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
        let mods = UInt32(controlKey | shiftKey | cmdKey)
        guard RegisterEventHotKey(UInt32(kVK_ANSI_H), mods, id, GetApplicationEventTarget(), 0, &key) == noErr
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
